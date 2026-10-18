"""
GridLock Traffic Data Ingestion & Validation Utility.

Provides a clean interface to ingest external real-world CSV traffic datasets
into GridLock's canonical schema so genuine observations can replace or augment
the synthetic baseline without changing training or inference code.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import pandas as pd


REQUIRED_COLUMNS = {
    "timestamp",
    "latitude",
    "longitude",
    "avg_speed_kmh",
}

ROAD_TYPES = {"expressway", "ring_road", "arterial", "sub_arterial", "local"}


def score_to_category(score: float) -> str:
    if score < 30:
        return "low"
    if score < 55:
        return "moderate"
    if score < 78:
        return "heavy"
    return "severe"


def ingest_csv(
    input_path: Path,
    output_path: Path,
    data_source: str = "historical_dataset",
    is_simulated: bool = False,
) -> dict:
    df = pd.read_csv(input_path)
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Missing required columns in {input_path}: {sorted(missing)}")

    df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce", utc=False)
    df = df.dropna(subset=["timestamp", "latitude", "longitude", "avg_speed_kmh"]).copy()

    # Bounding box check for Delhi NCR
    df = df[(df["latitude"].between(28.0, 29.2)) & (df["longitude"].between(76.5, 77.8))].copy()
    df["avg_speed_kmh"] = pd.to_numeric(df["avg_speed_kmh"], errors="coerce").clip(1.0, 140.0)
    df = df.dropna(subset=["avg_speed_kmh"])

    df["hour"] = df["timestamp"].dt.hour
    df["day_of_week"] = df["timestamp"].dt.dayofweek
    df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
    df["month"] = df["timestamp"].dt.month

    if "speed_limit_kmh" not in df.columns:
        df["speed_limit_kmh"] = 60
    df["speed_limit_kmh"] = pd.to_numeric(df["speed_limit_kmh"], errors="coerce").fillna(60).clip(20, 120)

    if "lanes" not in df.columns:
        df["lanes"] = 4
    if "road_type" not in df.columns:
        df["road_type"] = "arterial"
    df["road_type"] = df["road_type"].where(df["road_type"].isin(ROAD_TYPES), "arterial")

    if "congestion_score" not in df.columns:
        df["congestion_score"] = (100.0 * (1.0 - df["avg_speed_kmh"] / df["speed_limit_kmh"])).clip(0.0, 100.0)
    else:
        df["congestion_score"] = pd.to_numeric(df["congestion_score"], errors="coerce").clip(0.0, 100.0)

    if "congestion_category" not in df.columns:
        df["congestion_category"] = df["congestion_score"].apply(score_to_category)

    if "weather_severity" not in df.columns:
        df["weather_severity"] = pd.NA
    if "has_incident" not in df.columns:
        df["has_incident"] = 0
    if "segment_code" not in df.columns:
        df["segment_code"] = (
            df["latitude"].round(3).astype(str) + "_" + df["longitude"].round(3).astype(str)
        )
    if "location_name" not in df.columns:
        df["location_name"] = "Delhi NCR Corridor"

    df["data_source"] = data_source
    df["is_simulated"] = bool(is_simulated)
    df["timestamp"] = df["timestamp"].dt.strftime("%Y-%m-%dT%H:%M:%S")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)

    return {
        "rows_ingested": int(len(df)),
        "data_source": data_source,
        "is_simulated": bool(is_simulated),
        "output_path": str(output_path),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest external traffic CSV into GridLock canonical format")
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "ingested_traffic.csv",
    )
    parser.add_argument("--source", type=str, default="historical_dataset")
    parser.add_argument("--simulated", action="store_true")
    args = parser.parse_args()

    result = ingest_csv(args.input, args.output, data_source=args.source, is_simulated=args.simulated)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
