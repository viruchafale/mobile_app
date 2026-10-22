"""
GridLock Spatio-Temporal Traffic Prediction Inference Engine.

Supports:
1. One-shot CLI invocation:
   python3 ml/src/predict.py --json '{"latitude": 28.6289, "longitude": 77.2414, ...}'
2. Persistent NDJSON stdio worker mode (`--serve`) used by the Node.js backend
   for low-latency predictions without separate microservice overhead.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta
import json
import math
from pathlib import Path
import sys
import joblib
import numpy as np
import pandas as pd


CP_LAT = 28.6315
CP_LNG = 77.2167
INT_TO_CATEGORY = {0: "low", 1: "moderate", 2: "heavy", 3: "severe"}
ROAD_TYPE_MAP = {
    "expressway": 4,
    "ring_road": 3,
    "arterial": 2,
    "sub_arterial": 1,
    "local": 0,
}


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    lat1_r, lng1_r = math.radians(lat1), math.radians(lng1)
    lat2_r, lng2_r = math.radians(lat2), math.radians(lng2)
    dlat = lat2_r - lat1_r
    dlng = lng2_r - lng1_r
    a = math.sin(dlat / 2.0) ** 2 + math.cos(lat1_r) * math.cos(lat2_r) * math.sin(dlng / 2.0) ** 2
    return 2.0 * r * math.asin(math.sqrt(min(1.0, max(0.0, a))))


class TrafficPredictor:
    def __init__(self, models_dir: Path) -> None:
        self.models_dir = models_dir
        self.score_model = joblib.load(models_dir / "congestion_regressor.joblib")
        self.speed_model = joblib.load(models_dir / "speed_regressor.joblib")
        self.cat_model = joblib.load(models_dir / "category_classifier.joblib")
        with open(models_dir / "preprocessing_artifacts.json", "r", encoding="utf-8") as f:
            self.artifacts = json.load(f)
        with open(models_dir / "metadata.json", "r", encoding="utf-8") as f:
            self.metadata = json.load(f)
        self.feature_columns = self.artifacts["feature_columns"]
        self.imputation = self.artifacts["imputation_stats"]
        self.lookup = self.artifacts["historical_lookup"]

    def _nearest_segment(self, lat: float, lng: float) -> tuple[str | None, float]:
        best_code = None
        best_dist = float("inf")
        for code, info in self.lookup["by_segment"].items():
            d = haversine_km(lat, lng, info["lat"], info["lng"])
            if d < best_dist:
                best_dist = d
                best_code = code
        return best_code, best_dist

    def _build_row(self, lat: float, lng: float, dt: datetime, payload: dict) -> tuple[pd.DataFrame, dict]:
        hour = dt.hour
        dow = dt.weekday()
        is_weekend = 1 if dow >= 5 else 0
        month = dt.month

        seg_code = payload.get("segment_code")
        nearest_code, nearest_dist_km = self._nearest_segment(lat, lng)
        lookup_code = seg_code if seg_code in self.lookup["by_segment"] else (nearest_code if nearest_dist_km <= 8.0 else None)

        seg_info = self.lookup["by_segment"].get(lookup_code or "", {})
        key = f"{lookup_code}|{hour}|{is_weekend}" if lookup_code else None
        key_stats = self.lookup["by_segment_hour_weekend"].get(key or "")

        hist_speed = (
            payload.get("historical_avg_speed")
            or (key_stats["avg_speed"] if key_stats else None)
            or (seg_info.get("avg_speed"))
            or self.lookup["global_avg_speed"]
        )
        hist_score = (
            payload.get("historical_congestion_score")
            or (key_stats["avg_score"] if key_stats else None)
            or (seg_info.get("avg_score"))
            or self.lookup["global_avg_score"]
        )

        road_type = str(payload.get("road_type") or seg_info.get("road_type") or self.imputation["road_type_mode"])
        lanes = float(payload.get("lanes") or seg_info.get("lanes") or self.imputation["lanes_median"])
        speed_limit = float(payload.get("speed_limit_kmh") or seg_info.get("speed_limit_kmh") or self.imputation["speed_limit_median"])
        weather = float(payload.get("weather_severity") if payload.get("weather_severity") is not None else self.imputation["weather_median"])
        has_incident = int(bool(payload.get("has_incident", False)))

        is_peak = 1 if (
            (is_weekend == 0 and hour in (8, 9, 10, 11, 17, 18, 19, 20))
            or (is_weekend == 1 and hour in (13, 14, 18, 19, 20, 21))
        ) else 0

        row = {
            "latitude": float(lat),
            "longitude": float(lng),
            "hour": hour,
            "day_of_week": dow,
            "is_weekend": is_weekend,
            "month": month,
            "hour_sin": math.sin(2 * math.pi * hour / 24.0),
            "hour_cos": math.cos(2 * math.pi * hour / 24.0),
            "dow_sin": math.sin(2 * math.pi * dow / 7.0),
            "dow_cos": math.cos(2 * math.pi * dow / 7.0),
            "is_peak_hour": is_peak,
            "road_type_encoded": ROAD_TYPE_MAP.get(road_type, 2),
            "lanes": lanes,
            "speed_limit_kmh": speed_limit,
            "weather_severity": weather,
            "has_incident": has_incident,
            "dist_from_cp_km": haversine_km(lat, lng, CP_LAT, CP_LNG),
            "historical_avg_speed": float(hist_speed),
            "historical_congestion_score": float(hist_score),
        }
        ctx = {
            "matched_segment_code": lookup_code,
            "nearest_corridor_distance_km": round(nearest_dist_km, 2),
            "road_type": road_type,
            "speed_limit_kmh": speed_limit,
            "is_peak_hour": bool(is_peak),
            "historical_congestion_score": round(float(hist_score), 1),
            "historical_avg_speed": round(float(hist_speed), 1),
            "weather_severity": round(weather, 2),
            "has_incident": bool(has_incident),
        }
        df = pd.DataFrame([row])[self.feature_columns]
        return df, ctx

    def _predict_point(self, lat: float, lng: float, dt: datetime, payload: dict) -> dict:
        X, ctx = self._build_row(lat, lng, dt, payload)
        pred_score = float(np.clip(self.score_model.predict(X)[0], 0.0, 100.0))
        pred_speed = float(np.clip(self.speed_model.predict(X)[0], 5.0, ctx["speed_limit_kmh"] * 1.05))
        probs = self.cat_model.predict_proba(X)[0]
        pred_cat_idx = int(np.argmax(probs))
        pred_category = INT_TO_CATEGORY[pred_cat_idx]

        # Confidence combines classifier probability margin and spatial proximity to known corridors
        top_prob = float(np.max(probs))
        spatial_penalty = min(0.22, ctx["nearest_corridor_distance_km"] * 0.015)
        confidence = float(np.clip(top_prob - spatial_penalty, 0.35, 0.96))

        return {
            "predicted_congestion_score": round(pred_score, 1),
            "predicted_speed_kmh": round(pred_speed, 1),
            "predicted_category": pred_category,
            "category_probabilities": {
                INT_TO_CATEGORY[i]: round(float(p), 3) for i, p in enumerate(probs)
            },
            "confidence_score": round(confidence, 3),
            "context": ctx,
        }

    def predict(self, payload: dict) -> dict:
        origin_lat = float(payload["origin_lat"])
        origin_lng = float(payload["origin_lng"])
        dest_lat = float(payload.get("destination_lat", origin_lat))
        dest_lng = float(payload.get("destination_lng", origin_lng))

        dep_str = payload.get("departure_time")
        dt = datetime.fromisoformat(dep_str.replace("Z", "+00:00")) if dep_str else datetime.now()

        horizons = payload.get("horizons", [0, 30, 60, 90])
        distance_km = float(payload.get("route_distance_km") or max(1.2, haversine_km(origin_lat, origin_lng, dest_lat, dest_lng) * 1.28))

        mid_lat = (origin_lat + dest_lat) / 2.0
        mid_lng = (origin_lng + dest_lng) / 2.0

        horizon_results = []
        for h_min in horizons:
            h_dt = dt + timedelta(minutes=int(h_min))
            p_origin = self._predict_point(origin_lat, origin_lng, h_dt, payload)
            p_mid = self._predict_point(mid_lat, mid_lng, h_dt, payload)
            p_dest = self._predict_point(dest_lat, dest_lng, h_dt, payload)

            avg_score = round((p_origin["predicted_congestion_score"] + p_mid["predicted_congestion_score"] + p_dest["predicted_congestion_score"]) / 3.0, 1)
            avg_speed = round((p_origin["predicted_speed_kmh"] + p_mid["predicted_speed_kmh"] + p_dest["predicted_speed_kmh"]) / 3.0, 1)
            avg_conf = round((p_origin["confidence_score"] + p_mid["confidence_score"] + p_dest["confidence_score"]) / 3.0, 3)

            if avg_score < 30:
                category = "low"
            elif avg_score < 55:
                category = "moderate"
            elif avg_score < 78:
                category = "heavy"
            else:
                category = "severe"

            free_flow_speed = max(40.0, p_mid["context"]["speed_limit_kmh"] * 0.85)
            free_flow_min = (distance_km / free_flow_speed) * 60.0
            est_duration_min = round((distance_km / max(avg_speed, 6.0)) * 60.0, 1)
            expected_delay_min = round(max(0.0, est_duration_min - free_flow_min), 1)

            horizon_results.append({
                "horizon_minutes": int(h_min),
                "target_time": h_dt.isoformat(),
                "predicted_congestion_score": avg_score,
                "predicted_speed_kmh": avg_speed,
                "predicted_category": category,
                "estimated_duration_min": est_duration_min,
                "expected_delay_min": expected_delay_min,
                "confidence_score": avg_conf,
            })

        primary = horizon_results[0]
        _, mid_ctx = self._build_row(mid_lat, mid_lng, dt, payload)
        influencing_factors = [
            {
                "factor": "Time-of-day demand profile",
                "detail": f"{'Peak commute window' if mid_ctx['is_peak_hour'] else 'Off-peak window'} at {dt.strftime('%H:%M')} ({'Weekend' if dt.weekday() >= 5 else 'Weekday'})",
                "impact": "high" if mid_ctx["is_peak_hour"] else "moderate",
            },
            {
                "factor": "Historical corridor baseline",
                "detail": f"Baseline score {mid_ctx['historical_congestion_score']}/100 (~{mid_ctx['historical_avg_speed']} km/h)",
                "impact": "high" if mid_ctx["historical_congestion_score"] >= 55 else "moderate",
            },
            {
                "factor": "Road geometry & class",
                "detail": f"{mid_ctx['road_type'].replace('_', ' ').title()} (limit {int(mid_ctx['speed_limit_kmh'])} km/h)",
                "impact": "moderate",
            },
        ]
        if mid_ctx["has_incident"]:
            influencing_factors.append({
                "factor": "Active incident flag",
                "detail": "Reported obstruction near corridor increases delay variance",
                "impact": "high",
            })
        if mid_ctx["weather_severity"] >= 0.25:
            influencing_factors.append({
                "factor": "Weather / visibility factor",
                "detail": f"Elevated weather severity index ({mid_ctx['weather_severity']})",
                "impact": "moderate",
            })

        return {
            "model_name": self.metadata["model_name"],
            "model_version": self.metadata["version"],
            "is_simulated": self.metadata["is_synthetic_training"],
            "training_data_source": self.metadata["training_data_source"],
            "prediction_timestamp": datetime.utcnow().isoformat() + "Z",
            "distance_km": round(distance_km, 2),
            "primary_prediction": primary,
            "horizons": horizon_results,
            "influencing_factors": influencing_factors,
            "model_metrics": self.metadata["evaluation_metrics"],
        }


def main() -> None:
    parser = argparse.ArgumentParser(description="GridLock XGBoost inference")
    parser.add_argument(
        "--models-dir",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "models",
    )
    parser.add_argument("--json", type=str, help="Single JSON payload to predict")
    parser.add_argument("--serve", action="store_true", help="Run persistent NDJSON stdio loop")
    args = parser.parse_args()

    predictor = TrafficPredictor(args.models_dir)

    if args.serve:
        sys.stdout.write(json.dumps({"status": "ready", "model": predictor.metadata["model_name"]}) + "\n")
        sys.stdout.flush()
        for line in sys.stdin:
            line = line.strip()
            if not line:
                continue
            try:
                req = json.loads(line)
                req_id = req.get("request_id")
                res = predictor.predict(req["payload"] if "payload" in req else req)
                out = {"request_id": req_id, "ok": True, "result": res}
            except Exception as exc:
                out = {"request_id": req.get("request_id") if isinstance(locals().get("req"), dict) else None, "ok": False, "error": str(exc)}
            sys.stdout.write(json.dumps(out) + "\n")
            sys.stdout.flush()
    else:
        payload = json.loads(args.json) if args.json else {
            "origin_lat": 28.6315,
            "origin_lng": 77.2167,
            "destination_lat": 28.4950,
            "destination_lng": 77.0895,
            "departure_time": "2026-11-25T09:30:00",
        }
        print(json.dumps(predictor.predict(payload), indent=2))


if __name__ == "__main__":
    main()
