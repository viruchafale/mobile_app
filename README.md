# GridLock — Spatio-Temporal Traffic Mobility Predictor

**Delhi NCR intelligent traffic forecasting: React Native · Node.js · XGBoost · PostGIS**

---

## Project Overview

GridLock predicts future traffic congestion across Delhi NCR by combining historical/synthetic corridor baselines, XGBoost machine learning, OpenStreetMap/OSRM routing, and community incident reports into a polished Android-first mobile application.

> **Data transparency guarantee:** All traffic observations in the initial dataset are explicitly tagged `synthetic_simulation`. All forecasts carry `isSimulated: true` and display a provenance banner in the UI. No data is ever presented as live sensor telemetry unless a real feed is ingested via the ML ingestion pipeline.

---

## Repository Structure

```
gridlock/
├── apps/
│   ├── mobile/          # React Native + Expo (Android / iOS / Web)
│   │   └── src/
│   │       ├── components/     CongestionBadge, LocationPickerModal, Charts, ProvenanceBanner
│   │       ├── constants/      theme.ts, config.ts, corridors.ts
│   │       ├── hooks/          useUserLocation.ts
│   │       ├── navigation/     AppNavigator.tsx, types.ts
│   │       ├── screens/        TrafficMapScreen, PredictScreen, RouteCompareScreen,
│   │       │                   IncidentsScreen, AnalyticsScreen, SettingsScreen, SplashScreen
│   │       ├── services/       api.ts (Axios client + AsyncStorage history)
│   │       └── types/          index.ts
│   │
│   └── server/          # Node.js + Express + TypeScript REST API
│       └── src/
│           ├── config/         env.ts (dotenv + typed environment)
│           ├── db/             PostgresPostgisAdapter + SqliteFallbackAdapter + seedData
│           ├── controllers/    apiController.ts
│           ├── middleware/     errorHandler.ts (Zod-aware)
│           ├── models/         trafficTypes.ts
│           ├── routes/         index.ts
│           ├── services/       trafficService, predictionService (Python ML worker),
│           │                   routeService (OSRM + fallback), incidentService, analyticsService
│           ├── utils/          geo.ts (Haversine)
│           └── validators/     schemas.ts (Zod)
│
├── ml/
│   ├── data/            CSV datasets (synthetic by default; real data can be ingested here)
│   ├── models/          Trained model artifacts (joblib + JSON metadata)
│   └── src/
│       ├── generate_dataset.py   Synthetic Delhi NCR 36 k-row spatio-temporal dataset
│       ├── ingest.py             CSV ingestion pipeline for real external data
│       ├── train.py              XGBoost training + honest chronological evaluation
│       └── predict.py            Inference engine (CLI + persistent NDJSON stdio worker)
│
├── database/
│   ├── migrations/      001_init_postgis.sql  (PostGIS schema)
│   └── seeds/           001_delhi_ncr_seed.sql
│
├── docker-compose.yml   PostgreSQL + PostGIS 16 (optional — SQLite auto-fallback works without Docker)
├── .env.example         All required environment variables
└── README.md            This file
```

---

## Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | ≥ 22 (uses `node:sqlite`) | `node -v` |
| Python | ≥ 3.10 | `python3 --version` |
| pip packages | pandas numpy scikit-learn xgboost joblib scipy | `pip3 install -r ml/requirements.txt` |
| Expo CLI | bundled via npx | `npm --prefix apps/mobile install` |
| Docker (optional) | ≥ 24 | Only needed for PostgreSQL + PostGIS; SQLite fallback works without it |
| Android device/emulator | API 21+ | Physical device or Android Studio emulator |

---

## Quick Start (5 steps)

### 1. Clone & install dependencies

```bash
git clone <repo-url> gridlock && cd gridlock
npm --prefix apps/server install
npm --prefix apps/mobile install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env if you want to change PORT, database credentials, or add GEMINI_API_KEY
```

Default `.env` enables the **SQLite fallback** (`USE_LOCAL_DB_FALLBACK=true`) so the server works immediately without Docker.

### 3. Generate synthetic dataset & train XGBoost

```bash
python3 ml/src/generate_dataset.py   # → ml/data/delhi_ncr_traffic_synthetic.csv (36 000 rows)
python3 ml/src/train.py              # → ml/models/{*.joblib, metadata.json, preprocessing_artifacts.json}
```

Expected training output (synthetic baselines):
- Congestion score regression: MAE ≈ 4.1, R² ≈ 0.95
- Category classification: Accuracy ≈ 89%, F1-weighted ≈ 0.89
- Split: Chronological 80/20 (zero leakage)

### 4. Start the backend

```bash
npm --prefix apps/server run dev
# → [GridLock API] Listening on http://0.0.0.0:4000 (db: sqlite_local_fallback)
```

Verify with:
```bash
curl http://localhost:4000/api/health
```

### 5. Start the mobile app

```bash
npm --prefix apps/mobile run start
# Then press 'a' for Android emulator, or scan QR with Expo Go on a physical device
```

---

## Android Networking Configuration

The mobile app reads `EXPO_PUBLIC_LAN_HOST` (or the `defaultLanHost` in `app.config.ts`) to know the Mac's LAN IP.

| Scenario | API Base URL |
|----------|-------------|
| **Physical Android device** | `http://<Mac-LAN-IP>:4000` (e.g. `http://10.7.9.120:4000`) |
| **Android emulator** | `http://10.0.2.2:4000` |
| **iOS simulator / web** | `http://localhost:4000` |

The Settings (Profile) tab lets you change and test the URL at runtime — no rebuild required.

To hard-code for a physical device before first launch:
```bash
export EXPO_PUBLIC_LAN_HOST=$(ipconfig getifaddr en0)
npm --prefix apps/mobile run android
```

---

## Optional: PostgreSQL + PostGIS (production-grade spatial queries)

```bash
docker compose up -d          # Starts postgis/postgis:16-3.4-alpine on port 5432
# Edit .env → USE_LOCAL_DB_FALLBACK=false
# Restart the server → it auto-runs migrations and seeds on first boot
```

---

## REST API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Server, DB mode, ML model metadata |
| `GET` | `/api/traffic` | All 20 Delhi NCR corridors with current baseline |
| `GET` | `/api/traffic/nearby` | Corridors within `radiusKm` of lat/lng |
| `GET` | `/api/traffic/:id` | Single corridor by UUID or segment code |
| `POST` | `/api/predictions` | Run XGBoost forecast; returns multi-horizon results |
| `GET` | `/api/predictions/:id` | Retrieve persisted prediction |
| `POST` | `/api/routes/compare` | 3-route comparison (OSRM if reachable, else demo fallback) |
| `GET` | `/api/incidents` | Community + sample incidents (filterable) |
| `POST` | `/api/incidents` | Submit validated community report |
| `GET` | `/api/incidents/:id` | Single incident |
| `GET` | `/api/analytics/overview` | KPIs: segments, observations, predictions, incidents |
| `GET` | `/api/analytics/congestion` | Hourly & weekday congestion trends |
| `GET` | `/api/analytics/hotspots` | Top N most congested corridors |

All responses follow `{ ok: boolean, data: {...} }` or `{ ok: false, error: { code, message } }`.

---

## Machine Learning Pipeline

### Model: `gridlock_delhi_ncr_xgb v1.0.0`

Three XGBoost models are trained together:

| Model | Target | Type |
|-------|--------|------|
| `congestion_regressor.joblib` | Congestion score (0–100) | XGBRegressor |
| `speed_regressor.joblib` | Average speed (km/h) | XGBRegressor |
| `category_classifier.joblib` | low / moderate / heavy / severe | XGBClassifier |

### Feature Set (19 features)

| Feature | Source |
|---------|--------|
| `latitude`, `longitude` | Corridor coordinates |
| `hour`, `hour_sin`, `hour_cos` | Time-of-day (cyclical) |
| `day_of_week`, `dow_sin`, `dow_cos` | Day-of-week (cyclical) |
| `is_weekend`, `is_peak_hour` | Derived temporal flags |
| `month` | Seasonal variation |
| `road_type_encoded`, `lanes`, `speed_limit_kmh` | Road characteristics |
| `weather_severity` | Weather index (0–1; optional/imputed) |
| `has_incident` | Incident flag (from active incident table) |
| `dist_from_cp_km` | Haversine distance from Connaught Place |
| `historical_avg_speed`, `historical_congestion_score` | Leak-free train-only lookup |

### Integrating Real Delhi Traffic Data

```bash
python3 ml/src/ingest.py \
  --input your_delhi_traffic.csv \
  --source historical_dataset \
  --output ml/data/ingested_traffic.csv

python3 ml/src/train.py --data ml/data/ingested_traffic.csv
# Restart the server to pick up the new model artifacts
```

Required CSV columns: `timestamp`, `latitude`, `longitude`, `avg_speed_kmh`. Optional: `segment_code`, `speed_limit_kmh`, `lanes`, `road_type`, `congestion_score`, `weather_severity`, `has_incident`.

---

## Mobile Application Screens

| Screen | Tab | Key Features |
|--------|-----|-------------|
| **Splash** | — | Bootstrap, API init, ML check |
| **Traffic Map** | Home | Interactive CARTO Dark map, 20 corridor markers, incident pins, search, category filter, legend, segment detail card, deep-link to Predict / Report |
| **Traffic Prediction** | Predict | Origin & destination picker (14 Delhi NCR presets), date/time, peak presets, weather toggle, incident toggle, XGBoost multi-horizon forecast (0/30/60/90 min), influencing factors, Gemini AI explanation (if key set) |
| **Route Comparison** | Predict → Routes | OSRM real routing (3 alternatives) or labelled demo corridors, XGBoost congestion overlay, fastest / least congested / shortest ranking, polyline map |
| **Community Reports** | Reports | Live incident feed, category filter, pull-to-refresh, report modal with GPS or preset location, 7 categories, severity selector, full Zod validation |
| **Analytics Dashboard** | Analytics | KPI cards, hourly/weekday bar charts (SVG), top congested corridors, incident breakdown, XGBoost held-out test metrics |
| **Settings** | Profile | Server URL config, preset buttons (LAN / emulator / localhost), live health check, prediction history, data transparency statement |

---

## Development Commands

```bash
# Backend
npm --prefix apps/server run dev          # tsx watch dev server
npm --prefix apps/server run build        # tsc compile
npm --prefix apps/server run test         # Node.js built-in test runner (6 integration tests)

# Mobile
npm --prefix apps/mobile run start        # Expo Metro bundler
npm --prefix apps/mobile run android      # Open on Android
npm --prefix apps/mobile run typecheck    # tsc --noEmit

# ML
python3 ml/src/generate_dataset.py        # Generate 75-day synthetic dataset
python3 ml/src/train.py                   # Train + evaluate XGBoost
python3 ml/src/predict.py --json '{...}'  # One-shot CLI prediction

# Database (optional PostGIS)
docker compose up -d                       # Start PostgreSQL + PostGIS
docker compose down                        # Stop
```

---

## Assumptions & Known Limitations

1. **Synthetic baselines only** — The initial training uses a physically plausible but computationally generated dataset. Model metrics (R² ≈ 0.95) reflect fit on this simulation and must not be treated as field accuracy.
2. **No live traffic feed** — Real-time loop detector, GPS probe, or HERE/TomTom data has not been integrated. The ingestion pipeline (`ml/src/ingest.py`) is production-ready for real data.
3. **OSRM public server** — Route geometry uses `router.project-osrm.org`. The app falls back to clearly labelled demonstration corridors if unreachable or rate-limited. For production, deploy a private OSRM instance with Delhi NCR OSM data.
4. **SQLite fallback** — Runs without PostGIS for local development. Nearby-traffic uses in-process Haversine instead of PostGIS `ST_DWithin`. All features work identically except spatial indexing performance on large datasets.
5. **Google Maps API key** — The map uses CARTO Dark Matter tiles via `UrlTile` (OpenStreetMap-based, no key required). Set `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` for Google Maps satellite layer on Android if desired.
6. **Gemini API** — Set `GEMINI_API_KEY` in `.env` for AI-generated commuter advisories. Without a key, deterministic Python-templated explanations are used.

---

## Data Sources & Attribution

- **Road network data** — OpenStreetMap contributors ([openstreetmap.org](https://www.openstreetmap.org/copyright)), CC BY-SA 2.0
- **Routing** — OSRM ([project-osrm.org](http://project-osrm.org/)), ODbL
- **Map tiles** — CARTO Dark Matter, based on OpenStreetMap data ([carto.com/attribution](https://carto.com/attribution))
- **Traffic observations** — Synthetic simulation (`data_source: synthetic_simulation`), no real sensor telemetry
- **ML framework** — XGBoost ([xgboost.readthedocs.io](https://xgboost.readthedocs.io/))

---

*GridLock — Built for Delhi NCR smart mobility research and demonstration purposes.*
