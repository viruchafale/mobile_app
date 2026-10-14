-- GridLock PostgreSQL + PostGIS Schema Initialization
-- Enables PostGIS extension and defines core spatio-temporal mobility tables.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users (optional auth / community reporters)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'commuter' CHECK (role IN ('commuter', 'analyst', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Road Segments (Delhi NCR arterial, expressway, ring road, and local corridors)
CREATE TABLE IF NOT EXISTS road_segments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    segment_code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    corridor TEXT NOT NULL,
    city_zone TEXT NOT NULL,
    road_type TEXT NOT NULL CHECK (road_type IN ('expressway', 'ring_road', 'arterial', 'sub_arterial', 'local')),
    lanes INTEGER NOT NULL CHECK (lanes > 0 AND lanes <= 16),
    speed_limit_kmh INTEGER NOT NULL CHECK (speed_limit_kmh > 0 AND speed_limit_kmh <= 140),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN 28.0 AND 29.2),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN 76.5 AND 77.8),
    location GEOGRAPHY(Point, 4326) NOT NULL,
    geometry GEOGRAPHY(LineString, 4326),
    osm_way_id BIGINT,
    data_source TEXT NOT NULL DEFAULT 'osm_derived_metadata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_road_segments_location ON road_segments USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_road_segments_geometry ON road_segments USING GIST (geometry);
CREATE INDEX IF NOT EXISTS idx_road_segments_road_type ON road_segments (road_type);

-- 3. Traffic Observations (observed or clearly labeled synthetic/historical records)
CREATE TABLE IF NOT EXISTS traffic_observations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    road_segment_id UUID REFERENCES road_segments(id) ON DELETE CASCADE,
    location_name TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN 28.0 AND 29.2),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN 76.5 AND 77.8),
    location GEOGRAPHY(Point, 4326) NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    avg_speed_kmh DOUBLE PRECISION NOT NULL CHECK (avg_speed_kmh >= 0 AND avg_speed_kmh <= 150),
    congestion_score DOUBLE PRECISION NOT NULL CHECK (congestion_score >= 0 AND congestion_score <= 100),
    congestion_category TEXT NOT NULL CHECK (congestion_category IN ('low', 'moderate', 'heavy', 'severe')),
    vehicle_density DOUBLE PRECISION CHECK (vehicle_density >= 0),
    data_source TEXT NOT NULL CHECK (data_source IN ('observed_sensor', 'historical_dataset', 'synthetic_sample')),
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_traffic_obs_location ON traffic_observations USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_traffic_obs_observed_at ON traffic_observations (observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_traffic_obs_segment_time ON traffic_observations (road_segment_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_traffic_obs_category ON traffic_observations (congestion_category);

-- 4. Prediction Models Registry (tracks trained ML models and honest held-out metrics)
CREATE TABLE IF NOT EXISTS prediction_models (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_name TEXT NOT NULL,
    version TEXT NOT NULL,
    algorithm TEXT NOT NULL,
    training_data_source TEXT NOT NULL,
    is_synthetic_training BOOLEAN NOT NULL DEFAULT TRUE,
    feature_names JSONB NOT NULL,
    metrics JSONB NOT NULL,
    trained_at TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (model_name, version)
);

-- 5. Traffic Predictions (logged model predictions with provenance and uncertainty)
CREATE TABLE IF NOT EXISTS traffic_predictions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    model_id UUID REFERENCES prediction_models(id) ON DELETE SET NULL,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    origin_name TEXT NOT NULL,
    origin_lat DOUBLE PRECISION NOT NULL,
    origin_lng DOUBLE PRECISION NOT NULL,
    destination_name TEXT NOT NULL,
    destination_lat DOUBLE PRECISION NOT NULL,
    destination_lng DOUBLE PRECISION NOT NULL,
    origin_point GEOGRAPHY(Point, 4326) NOT NULL,
    destination_point GEOGRAPHY(Point, 4326) NOT NULL,
    departure_time TIMESTAMPTZ NOT NULL,
    horizon_minutes INTEGER NOT NULL DEFAULT 0,
    predicted_speed_kmh DOUBLE PRECISION NOT NULL CHECK (predicted_speed_kmh >= 0),
    predicted_congestion_score DOUBLE PRECISION NOT NULL CHECK (predicted_congestion_score >= 0 AND predicted_congestion_score <= 100),
    predicted_category TEXT NOT NULL CHECK (predicted_category IN ('low', 'moderate', 'heavy', 'severe')),
    estimated_duration_min DOUBLE PRECISION NOT NULL CHECK (estimated_duration_min >= 0),
    expected_delay_min DOUBLE PRECISION NOT NULL CHECK (expected_delay_min >= 0),
    confidence_score DOUBLE PRECISION NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),
    influencing_factors JSONB NOT NULL,
    explanation TEXT,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_predictions_departure ON traffic_predictions (departure_time);
CREATE INDEX IF NOT EXISTS idx_predictions_origin ON traffic_predictions USING GIST (origin_point);

-- 6. Community Incidents
CREATE TABLE IF NOT EXISTS incidents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reporter_id UUID REFERENCES users(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN (
        'accident',
        'road_closure',
        'construction',
        'waterlogging',
        'vehicle_breakdown',
        'heavy_congestion',
        'other_obstruction'
    )),
    title TEXT NOT NULL,
    description TEXT NOT NULL CHECK (char_length(trim(description)) >= 5),
    location_name TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN 28.0 AND 29.2),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN 76.5 AND 77.8),
    location GEOGRAPHY(Point, 4326) NOT NULL,
    severity TEXT NOT NULL DEFAULT 'moderate' CHECK (severity IN ('low', 'moderate', 'high', 'critical')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'verified', 'resolved')),
    is_sample BOOLEAN NOT NULL DEFAULT FALSE,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_location ON incidents USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_incidents_status_time ON incidents (status, reported_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_category ON incidents (category);
