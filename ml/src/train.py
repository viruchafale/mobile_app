"""
GridLock Spatio-Temporal Traffic Prediction Training Pipeline (XGBoost).

Pipeline stages:
1. Dataset loading
2. Data cleaning & bounds validation
3. Chronological train/test split (strictly sorted by timestamp — zero leakage)
4. Missing-value imputation & leak-free historical baseline computation (fit on train only)
5. Feature engineering (cyclical time, geospatial distance from Connaught Place, road class)
6. Model training:
   - XGBRegressor for congestion_score (0-100)
   - XGBRegressor for avg_speed_kmh
   - XGBClassifier for congestion_category (low, moderate, heavy, severe)
7. Honest held-out evaluation (MAE, RMSE, R2; Accuracy, Precision, Recall, F1)
8. Serialization of models, preprocessing metadata, and historical baselines
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    root_mean_squared_error,
)
from xgboost import XGBClassifier, XGBRegressor


CATEGORY_TO_INT = {"low": 0, "moderate": 1, "heavy": 2, "severe": 3}
INT_TO_CATEGORY = {v: k for k, v in CATEGORY_TO_INT.items()}
ROAD_TYPE_MAP = {
    "expressway": 4,
    "ring_road": 3,
    "arterial": 2,
    "sub_arterial": 1,
    "local": 0,
}

# Connaught Place reference coordinates for central Delhi spatial gradient feature
CP_LAT = 28.6315
CP_LNG = 77.2167


def haversine_km(lat1: np.ndarray | float, lng1: np.ndarray | float, lat2: float, lng2: float) -> np.ndarray:
    r = 6371.0
    lat1_r = np.radians(lat1)
    lng1_r = np.radians(lng1)
    lat2_r = math.radians(lat2)
    lng2_r = math.radians(lng2)
    dlat = lat2_r - lat1_r
    dlng = lng2_r - lng1_r
    a = np.sin(dlat / 2.0) ** 2 + np.cos(lat1_r) * math.cos(lat2_r) * np.sin(dlng / 2.0) ** 2
    return 2.0 * r * np.arcsin(np.sqrt(np.clip(a, 0.0, 1.0)))


def clean_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce")
    df = df.dropna(subset=["timestamp", "latitude", "longitude", "congestion_score", "avg_speed_kmh"])
    df = df[df["latitude"].between(28.0, 29.2) & df["longitude"].between(76.5, 77.8)]
    df["congestion_score"] = df["congestion_score"].clip(0.0, 100.0)
    df["avg_speed_kmh"] = df["avg_speed_kmh"].clip(1.0, 140.0)
    df["congestion_category"] = df["congestion_category"].astype(str).str.lower()
    df = df[df["congestion_category"].isin(CATEGORY_TO_INT.keys())]
    df = df.sort_values("timestamp").reset_index(drop=True)
    return df


def build_feature_matrix(
    df: pd.DataFrame,
    imputation_stats: dict,
    historical_lookup: dict,
) -> pd.DataFrame:
    feat = pd.DataFrame(index=df.index)

    feat["latitude"] = df["latitude"].astype(float)
    feat["longitude"] = df["longitude"].astype(float)
    feat["hour"] = df["hour"].fillna(imputation_stats["hour_median"]).astype(int)
    feat["day_of_week"] = df["day_of_week"].fillna(imputation_stats["dow_median"]).astype(int)
    feat["is_weekend"] = df["is_weekend"].fillna(0).astype(int)
    feat["month"] = df["month"].fillna(imputation_stats["month_median"]).astype(int)

    # Cyclical time encodings
    feat["hour_sin"] = np.sin(2 * np.pi * feat["hour"] / 24.0)
    feat["hour_cos"] = np.cos(2 * np.pi * feat["hour"] / 24.0)
    feat["dow_sin"] = np.sin(2 * np.pi * feat["day_of_week"] / 7.0)
    feat["dow_cos"] = np.cos(2 * np.pi * feat["day_of_week"] / 7.0)
    feat["is_peak_hour"] = (
        ((feat["is_weekend"] == 0) & (feat["hour"].isin([8, 9, 10, 11, 17, 18, 19, 20])))
        | ((feat["is_weekend"] == 1) & (feat["hour"].isin([13, 14, 18, 19, 20, 21])))
    ).astype(int)

    # Road characteristics
    road_mode = imputation_stats["road_type_mode"]
    road_series = df["road_type"].fillna(road_mode).astype(str)
    feat["road_type_encoded"] = road_series.map(ROAD_TYPE_MAP).fillna(ROAD_TYPE_MAP.get(road_mode, 2)).astype(int)
    feat["lanes"] = df["lanes"].fillna(imputation_stats["lanes_median"]).astype(float)
    feat["speed_limit_kmh"] = df["speed_limit_kmh"].fillna(imputation_stats["speed_limit_median"]).astype(float)

    # Optional weather / incident inputs
    feat["weather_severity"] = df["weather_severity"].fillna(imputation_stats["weather_median"]).astype(float)
    feat["has_incident"] = df["has_incident"].fillna(0).astype(int)

    # Spatial feature: distance from Connaught Place
    feat["dist_from_cp_km"] = haversine_km(feat["latitude"], feat["longitude"], CP_LAT, CP_LNG)

    # Leak-free historical baseline lookup computed strictly from training split
    seg_codes = df["segment_code"].fillna("UNKNOWN").astype(str)
    hist_speeds = []
    hist_scores = []
    global_speed = historical_lookup["global_avg_speed"]
    global_score = historical_lookup["global_avg_score"]
    by_key = historical_lookup["by_segment_hour_weekend"]
    by_seg = historical_lookup["by_segment"]

    for seg, hr, wk in zip(seg_codes, feat["hour"], feat["is_weekend"]):
        key = f"{seg}|{int(hr)}|{int(wk)}"
        if key in by_key:
            hist_speeds.append(by_key[key]["avg_speed"])
            hist_scores.append(by_key[key]["avg_score"])
        elif seg in by_seg:
            hist_speeds.append(by_seg[seg]["avg_speed"])
            hist_scores.append(by_seg[seg]["avg_score"])
        else:
            hist_speeds.append(global_speed)
            hist_scores.append(global_score)

    feat["historical_avg_speed"] = hist_speeds
    feat["historical_congestion_score"] = hist_scores
    return feat


def train_pipeline(data_path: Path, models_dir: Path, train_ratio: float = 0.8) -> dict:
    raw_df = pd.read_csv(data_path)
    df = clean_dataframe(raw_df)

    if len(df) < 100:
        raise ValueError(f"Insufficient rows ({len(df)}) for chronological train/test split.")

    # Chronological split: no shuffling, zero future-to-past leakage
    split_idx = int(len(df) * train_ratio)
    train_df = df.iloc[:split_idx].copy()
    test_df = df.iloc[split_idx:].copy()

    imputation_stats = {
        "hour_median": float(train_df["hour"].median()),
        "dow_median": float(train_df["day_of_week"].median()),
        "month_median": float(train_df["month"].median()),
        "lanes_median": float(train_df["lanes"].median()),
        "speed_limit_median": float(train_df["speed_limit_kmh"].median()),
        "weather_median": float(train_df["weather_severity"].median()),
        "road_type_mode": str(train_df["road_type"].mode().iloc[0]),
    }

    # Compute historical speed & congestion baseline strictly on train_df
    grouped_key = (
        train_df.groupby(["segment_code", "hour", "is_weekend"], dropna=False)
        .agg(avg_speed=("avg_speed_kmh", "mean"), avg_score=("congestion_score", "mean"))
        .reset_index()
    )
    by_segment_hour_weekend = {
        f"{row.segment_code}|{int(row.hour)}|{int(row.is_weekend)}": {
            "avg_speed": round(float(row.avg_speed), 2),
            "avg_score": round(float(row.avg_score), 2),
        }
        for row in grouped_key.itertuples(index=False)
    }

    grouped_seg = (
        train_df.groupby("segment_code", dropna=False)
        .agg(
            avg_speed=("avg_speed_kmh", "mean"),
            avg_score=("congestion_score", "mean"),
            std_score=("congestion_score", "std"),
            lat=("latitude", "first"),
            lng=("longitude", "first"),
            road_type=("road_type", "first"),
            lanes=("lanes", "median"),
            speed_limit_kmh=("speed_limit_kmh", "first"),
        )
        .reset_index()
    )
    by_segment = {
        str(row.segment_code): {
            "avg_speed": round(float(row.avg_speed), 2),
            "avg_score": round(float(row.avg_score), 2),
            "std_score": round(float(row.std_score if pd.notna(row.std_score) else 6.5), 2),
            "lat": float(row.lat),
            "lng": float(row.lng),
            "road_type": str(row.road_type),
            "lanes": float(row.lanes if pd.notna(row.lanes) else 4.0),
            "speed_limit_kmh": float(row.speed_limit_kmh),
        }
        for row in grouped_seg.itertuples(index=False)
    }

    historical_lookup = {
        "global_avg_speed": round(float(train_df["avg_speed_kmh"].mean()), 2),
        "global_avg_score": round(float(train_df["congestion_score"].mean()), 2),
        "by_segment_hour_weekend": by_segment_hour_weekend,
        "by_segment": by_segment,
    }

    X_train = build_feature_matrix(train_df, imputation_stats, historical_lookup)
    X_test = build_feature_matrix(test_df, imputation_stats, historical_lookup)

    y_train_score = train_df["congestion_score"].values
    y_test_score = test_df["congestion_score"].values

    y_train_speed = train_df["avg_speed_kmh"].values
    y_test_speed = test_df["avg_speed_kmh"].values

    y_train_cat = train_df["congestion_category"].map(CATEGORY_TO_INT).values
    y_test_cat = test_df["congestion_category"].map(CATEGORY_TO_INT).values

    # 1. Congestion Score Regressor
    score_model = XGBRegressor(
        n_estimators=220,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=2,
    )
    score_model.fit(X_train, y_train_score)
    pred_score = np.clip(score_model.predict(X_test), 0.0, 100.0)

    # 2. Speed Regressor
    speed_model = XGBRegressor(
        n_estimators=220,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=2,
    )
    speed_model.fit(X_train, y_train_speed)
    pred_speed = np.clip(speed_model.predict(X_test), 1.0, 140.0)

    # 3. Category Classifier
    cat_model = XGBClassifier(
        n_estimators=220,
        max_depth=5,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        random_state=42,
        n_jobs=2,
        eval_metric="mlogloss",
    )
    cat_model.fit(X_train, y_train_cat)
    pred_cat = cat_model.predict(X_test)

    # Honest Evaluation Metrics on held-out chronological test set
    score_metrics = {
        "mae": round(float(mean_absolute_error(y_test_score, pred_score)), 4),
        "rmse": round(float(root_mean_squared_error(y_test_score, pred_score)), 4),
        "r2": round(float(r2_score(y_test_score, pred_score)), 4),
    }
    speed_metrics = {
        "mae": round(float(mean_absolute_error(y_test_speed, pred_speed)), 4),
        "rmse": round(float(root_mean_squared_error(y_test_speed, pred_speed)), 4),
        "r2": round(float(r2_score(y_test_speed, pred_speed)), 4),
    }
    classification_metrics = {
        "accuracy": round(float(accuracy_score(y_test_cat, pred_cat)), 4),
        "precision_weighted": round(float(precision_score(y_test_cat, pred_cat, average="weighted", zero_division=0)), 4),
        "recall_weighted": round(float(recall_score(y_test_cat, pred_cat, average="weighted", zero_division=0)), 4),
        "f1_weighted": round(float(f1_score(y_test_cat, pred_cat, average="weighted", zero_division=0)), 4),
        "f1_macro": round(float(f1_score(y_test_cat, pred_cat, average="macro", zero_division=0)), 4),
    }

    importances = {
        col: round(float(imp), 4)
        for col, imp in sorted(
            zip(X_train.columns, score_model.feature_importances_),
            key=lambda x: x[1],
            reverse=True,
        )
    }

    is_synthetic = bool(df["is_simulated"].any()) if "is_simulated" in df.columns else True
    data_source = str(df["data_source"].mode().iloc[0]) if "data_source" in df.columns else "synthetic_simulation"

    models_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(score_model, models_dir / "congestion_regressor.joblib")
    joblib.dump(speed_model, models_dir / "speed_regressor.joblib")
    joblib.dump(cat_model, models_dir / "category_classifier.joblib")

    artifacts_bundle = {
        "imputation_stats": imputation_stats,
        "historical_lookup": historical_lookup,
        "feature_columns": list(X_train.columns),
    }
    with open(models_dir / "preprocessing_artifacts.json", "w", encoding="utf-8") as f:
        json.dump(artifacts_bundle, f, indent=2)

    metadata = {
        "model_name": "gridlock_delhi_ncr_xgb",
        "version": "1.0.0",
        "algorithm": "XGBoost (XGBRegressor + XGBClassifier)",
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "training_data_source": data_source,
        "is_synthetic_training": is_synthetic,
        "split_strategy": f"Chronological {int(train_ratio * 100)}/{int((1 - train_ratio) * 100)} split (no future leakage)",
        "dataset_rows_total": int(len(df)),
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "train_window": [str(train_df["timestamp"].min()), str(train_df["timestamp"].max())],
        "test_window": [str(test_df["timestamp"].min()), str(test_df["timestamp"].max())],
        "feature_names": list(X_train.columns),
        "feature_importances": importances,
        "evaluation_metrics": {
            "congestion_score_regression": score_metrics,
            "speed_regression": speed_metrics,
            "category_classification": classification_metrics,
        },
        "note": (
            "Evaluated on held-out chronological split of synthetic Delhi NCR simulation data. "
            "Do not treat synthetic metrics as real-world field accuracy until trained on observed Delhi traffic feeds."
            if is_synthetic
            else "Evaluated on held-out chronological split of ingested historical traffic data."
        ),
    }
    with open(models_dir / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Train GridLock XGBoost traffic models")
    parser.add_argument(
        "--data",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "delhi_ncr_traffic_synthetic.csv",
    )
    parser.add_argument(
        "--models-dir",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "models",
    )
    args = parser.parse_args()

    metadata = train_pipeline(args.data, args.models_dir)
    print(json.dumps(metadata, indent=2))


if __name__ == "__main__":
    main()
