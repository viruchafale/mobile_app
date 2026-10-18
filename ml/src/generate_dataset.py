"""
GridLock Delhi NCR Synthetic Spatio-Temporal Traffic Dataset Generator.

Generates a clearly labeled synthetic traffic dataset across 20 major Delhi NCR
corridors and junctions for demonstrating and evaluating the XGBoost prediction
pipeline when live citywide loop-detector feeds are unavailable.

Every record is tagged `data_source = "synthetic_simulation"` and
`is_simulated = True` so it is never represented as real-world sensor telemetry.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta
import json
from pathlib import Path
import numpy as np
import pandas as pd


DELHI_CORRIDORS = [
    {"segment_code": "DEL-CP-01", "name": "Connaught Place Outer Circle", "lat": 28.6315, "lng": 77.2167, "road_type": "arterial", "lanes": 4, "speed_limit_kmh": 50, "base_demand": 0.72},
    {"segment_code": "DEL-ITO-02", "name": "ITO Crossing (Vikas Marg)", "lat": 28.6289, "lng": 77.2414, "road_type": "arterial", "lanes": 6, "speed_limit_kmh": 50, "base_demand": 0.86},
    {"segment_code": "DEL-DK-03", "name": "Dhaula Kuan Interchange", "lat": 28.5919, "lng": 77.1617, "road_type": "ring_road", "lanes": 8, "speed_limit_kmh": 70, "base_demand": 0.80},
    {"segment_code": "DEL-AIIMS-04", "name": "AIIMS Flyover Loop", "lat": 28.5672, "lng": 77.2100, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.78},
    {"segment_code": "DEL-ASH-05", "name": "Ashram Chowk Junction", "lat": 28.5718, "lng": 77.2591, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.88},
    {"segment_code": "DEL-KG-06", "name": "Kashmere Gate ISBT", "lat": 28.6675, "lng": 77.2282, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.76},
    {"segment_code": "DEL-AV-07", "name": "Anand Vihar ISBT Crossing", "lat": 28.6469, "lng": 77.3160, "road_type": "arterial", "lanes": 6, "speed_limit_kmh": 50, "base_demand": 0.82},
    {"segment_code": "GGN-CC-08", "name": "Cyber City DLF Phase II (NH-48)", "lat": 28.4950, "lng": 77.0895, "road_type": "expressway", "lanes": 8, "speed_limit_kmh": 80, "base_demand": 0.79},
    {"segment_code": "GGN-RC-09", "name": "Rajiv Chowk Gurugram", "lat": 28.4472, "lng": 77.0326, "road_type": "expressway", "lanes": 8, "speed_limit_kmh": 80, "base_demand": 0.71},
    {"segment_code": "NOI-DND-10", "name": "DND Flyway Toll Plaza", "lat": 28.5735, "lng": 77.3025, "road_type": "expressway", "lanes": 8, "speed_limit_kmh": 80, "base_demand": 0.74},
    {"segment_code": "NOI-S18-11", "name": "Noida Sector 18 / Film City", "lat": 28.5708, "lng": 77.3261, "road_type": "arterial", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.73},
    {"segment_code": "DEL-AK-12", "name": "Akshardham Flyover", "lat": 28.6127, "lng": 77.2773, "road_type": "expressway", "lanes": 8, "speed_limit_kmh": 70, "base_demand": 0.70},
    {"segment_code": "DEL-MAH-13", "name": "Mahipalpur Chowk (IGI Airport)", "lat": 28.5476, "lng": 77.1190, "road_type": "expressway", "lanes": 8, "speed_limit_kmh": 70, "base_demand": 0.81},
    {"segment_code": "DEL-MOO-14", "name": "Moolchand Underpass", "lat": 28.5641, "lng": 77.2342, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.77},
    {"segment_code": "DEL-KB-15", "name": "Karol Bagh Pusa Road", "lat": 28.6442, "lng": 77.1886, "road_type": "sub_arterial", "lanes": 4, "speed_limit_kmh": 45, "base_demand": 0.75},
    {"segment_code": "DEL-PB-16", "name": "Punjabi Bagh Crossing", "lat": 28.6686, "lng": 77.1292, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.79},
    {"segment_code": "DEL-DWK-17", "name": "Dwarka Mor Metro Junction", "lat": 28.6193, "lng": 77.0332, "road_type": "arterial", "lanes": 4, "speed_limit_kmh": 50, "base_demand": 0.69},
    {"segment_code": "DEL-ROH-18", "name": "Rohini Sector 18 Outer Ring", "lat": 28.7383, "lng": 77.1394, "road_type": "ring_road", "lanes": 6, "speed_limit_kmh": 60, "base_demand": 0.62},
    {"segment_code": "FBD-BAD-19", "name": "Badarpur Border Tollway", "lat": 28.4931, "lng": 77.3029, "road_type": "expressway", "lanes": 6, "speed_limit_kmh": 70, "base_demand": 0.76},
    {"segment_code": "DEL-GHZ-20", "name": "Ghazipur Border (NH-9)", "lat": 28.6275, "lng": 77.3340, "road_type": "expressway", "lanes": 10, "speed_limit_kmh": 80, "base_demand": 0.73},
]


def score_to_category(score: float) -> str:
    if score < 30:
        return "low"
    if score < 55:
        return "moderate"
    if score < 78:
        return "heavy"
    return "severe"


def hourly_demand_curve(hour: int, is_weekend: bool, is_commercial: bool) -> float:
    if not is_weekend:
        # Weekday bimodal Delhi NCR rush curve (morning 8-11, evening 17-21)
        morning = 0.90 * np.exp(-0.5 * ((hour - 9.5) / 1.45) ** 2)
        evening = 1.00 * np.exp(-0.5 * ((hour - 18.7) / 1.75) ** 2)
        midday = 0.42 * np.exp(-0.5 * ((hour - 13.5) / 2.5) ** 2)
        base = 0.12 + max(morning, evening, midday)
    else:
        # Weekend: slower morning, heavier afternoon/evening shopping & leisure peaks
        afternoon = 0.68 * np.exp(-0.5 * ((hour - 14.0) / 2.6) ** 2)
        evening = 0.85 * np.exp(-0.5 * ((hour - 19.2) / 2.0) ** 2)
        base = 0.10 + max(afternoon, evening)
        if is_commercial:
            base *= 1.12
    return float(np.clip(base, 0.08, 1.15))


def generate_dataset(days: int = 75, seed: int = 42, output_path: Path | None = None) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    end_dt = datetime(2026, 11, 24, 23, 0, 0)
    start_dt = end_dt - timedelta(days=days - 1, hours=23)

    timestamps = [start_dt + timedelta(hours=h) for h in range(days * 24)]
    rows = []

    commercial_codes = {"DEL-CP-01", "NOI-S18-11", "DEL-KB-15", "GGN-CC-08"}

    for ts in timestamps:
        hour = ts.hour
        dow = ts.weekday()
        is_weekend = 1 if dow >= 5 else 0
        month = ts.month

        # Synoptic weather intensity across the NCR window (e.g., haze/rain spells)
        day_weather_base = 0.15 if rng.random() > 0.82 else 0.02
        if month in (7, 8, 9):
            day_weather_base += 0.12
        weather_severity = float(np.clip(day_weather_base + rng.normal(0.05, 0.06), 0.0, 1.0))

        for seg in DELHI_CORRIDORS:
            is_commercial = seg["segment_code"] in commercial_codes
            curve = hourly_demand_curve(hour, bool(is_weekend), is_commercial)

            # Corridor directional nuances (Cyber City / ITO heavier weekday mornings/evenings)
            if seg["segment_code"] in ("GGN-CC-08", "NOI-DND-10", "DEL-ITO-02") and not is_weekend and hour in (9, 10, 18, 19, 20):
                curve *= 1.10

            has_incident = 1 if rng.random() < (0.025 + 0.03 * curve + 0.04 * weather_severity) else 0
            incident_penalty = rng.uniform(12.0, 26.0) if has_incident else 0.0

            # Lane capacity mitigates baseline congestion slightly
            capacity_factor = 1.0 - min(0.18, (seg["lanes"] - 4) * 0.025)
            raw_score = (
                100.0 * seg["base_demand"] * curve * capacity_factor
                + 16.0 * weather_severity
                + incident_penalty
                + rng.normal(0.0, 5.2)
            )
            congestion_score = float(np.clip(raw_score, 4.0, 99.0))

            # Speed derived nonlinearly from free-flow speed limit and congestion score
            free_flow = seg["speed_limit_kmh"] * 0.94
            speed_ratio = np.clip(1.0 - 0.78 * (congestion_score / 100.0) ** 1.15, 0.14, 1.02)
            avg_speed = float(np.clip(free_flow * speed_ratio + rng.normal(0.0, 2.0), 6.0, seg["speed_limit_kmh"] * 1.05))

            # Introduce ~2% realistic missing values in optional fields to exercise cleaning
            weather_val = np.nan if rng.random() < 0.02 else round(weather_severity, 3)
            lanes_val = np.nan if rng.random() < 0.01 else int(seg["lanes"])

            rows.append({
                "timestamp": ts.isoformat(),
                "segment_code": seg["segment_code"],
                "location_name": seg["name"],
                "latitude": seg["lat"],
                "longitude": seg["lng"],
                "hour": hour,
                "day_of_week": dow,
                "is_weekend": is_weekend,
                "month": month,
                "road_type": seg["road_type"],
                "lanes": lanes_val,
                "speed_limit_kmh": seg["speed_limit_kmh"],
                "weather_severity": weather_val,
                "has_incident": has_incident,
                "avg_speed_kmh": round(avg_speed, 2),
                "congestion_score": round(congestion_score, 2),
                "congestion_category": score_to_category(congestion_score),
                "data_source": "synthetic_simulation",
                "is_simulated": True,
            })

    df = pd.DataFrame(rows)
    if output_path is not None:
        output_path.parent.mkdir(parents=True, exist_ok=True)
        df.to_csv(output_path, index=False)
    return df


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate synthetic Delhi NCR traffic dataset")
    parser.add_argument("--days", type=int, default=75, help="Number of historical days to simulate")
    parser.add_argument("--seed", type=int, default=42, help="Random seed")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "data" / "delhi_ncr_traffic_synthetic.csv",
    )
    args = parser.parse_args()

    df = generate_dataset(days=args.days, seed=args.seed, output_path=args.output)
    summary = {
        "rows": len(df),
        "segments": int(df["segment_code"].nunique()),
        "start_timestamp": str(df["timestamp"].min()),
        "end_timestamp": str(df["timestamp"].max()),
        "category_distribution": df["congestion_category"].value_counts().to_dict(),
        "data_source": "synthetic_simulation",
        "output_path": str(args.output),
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
