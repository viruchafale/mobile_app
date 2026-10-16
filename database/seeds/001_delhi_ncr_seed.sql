-- GridLock Delhi NCR Seed Data
-- Note: Traffic observations seeded here are explicitly tagged data_source = 'synthetic_sample'
-- and is_simulated = TRUE so they are never confused with live sensor observations.

INSERT INTO users (id, email, display_name, role)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'commuter@gridlock.local', 'Delhi Commuter', 'commuter'),
  ('22222222-2222-2222-2222-222222222222', 'analyst@gridlock.local', 'Mobility Analyst', 'analyst')
ON CONFLICT (email) DO NOTHING;

INSERT INTO road_segments (
  segment_code, name, corridor, city_zone, road_type, lanes, speed_limit_kmh,
  latitude, longitude, location, data_source
) VALUES
  ('DEL-CP-01', 'Connaught Place Outer Circle', 'Central Delhi', 'New Delhi', 'arterial', 4, 50, 28.6315, 77.2167, ST_SetSRID(ST_MakePoint(77.2167, 28.6315), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-ITO-02', 'ITO Crossing (Vikas Marg)', 'Central-East Link', 'Central Delhi', 'arterial', 6, 50, 28.6289, 77.2414, ST_SetSRID(ST_MakePoint(77.2414, 28.6289), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-DK-03', 'Dhaula Kuan Interchange', 'NH-48 / Ring Road', 'South West Delhi', 'ring_road', 8, 70, 28.5919, 77.1617, ST_SetSRID(ST_MakePoint(77.1617, 28.5919), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-AIIMS-04', 'AIIMS Flyover Loop', 'Aurobindo Marg / Ring Road', 'South Delhi', 'ring_road', 6, 60, 28.5672, 77.2100, ST_SetSRID(ST_MakePoint(77.2100, 28.5672), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-ASH-05', 'Ashram Chowk Junction', 'Ring Road / Mathura Rd', 'South East Delhi', 'ring_road', 6, 60, 28.5718, 77.2591, ST_SetSRID(ST_MakePoint(77.2591, 28.5718), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-KG-06', 'Kashmere Gate ISBT', 'Outer Ring Road', 'North Delhi', 'ring_road', 6, 60, 28.6675, 77.2282, ST_SetSRID(ST_MakePoint(77.2282, 28.6675), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-AV-07', 'Anand Vihar ISBT Crossing', 'Road No 56 / NH-24 Link', 'East Delhi', 'arterial', 6, 50, 28.6469, 77.3160, ST_SetSRID(ST_MakePoint(77.3160, 28.6469), 4326)::geography, 'osm_derived_metadata'),
  ('GGN-CC-08', 'Cyber City DLF Phase II (NH-48)', 'Delhi-Gurugram Expressway', 'Gurugram', 'expressway', 8, 80, 28.4950, 77.0895, ST_SetSRID(ST_MakePoint(77.0895, 28.4950), 4326)::geography, 'osm_derived_metadata'),
  ('GGN-RC-09', 'Rajiv Chowk Gurugram', 'NH-48 Expressway', 'Gurugram', 'expressway', 8, 80, 28.4472, 77.0326, ST_SetSRID(ST_MakePoint(77.0326, 28.4472), 4326)::geography, 'osm_derived_metadata'),
  ('NOI-DND-10', 'DND Flyway Toll Plaza', 'Noida Link Expressway', 'Noida', 'expressway', 8, 80, 28.5735, 77.3025, ST_SetSRID(ST_MakePoint(77.3025, 28.5735), 4326)::geography, 'osm_derived_metadata'),
  ('NOI-S18-11', 'Noida Sector 18 / Film City', 'Dadri Main Road', 'Noida', 'arterial', 6, 60, 28.5708, 77.3261, ST_SetSRID(ST_MakePoint(77.3261, 28.5708), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-AK-12', 'Akshardham Flyover', 'NH-9 / Noida Link', 'East Delhi', 'expressway', 8, 70, 28.6127, 77.2773, ST_SetSRID(ST_MakePoint(77.2773, 28.6127), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-MAH-13', 'Mahipalpur Chowk (IGI Airport)', 'NH-48', 'South West Delhi', 'expressway', 8, 70, 28.5476, 77.1190, ST_SetSRID(ST_MakePoint(77.1190, 28.5476), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-MOO-14', 'Moolchand Underpass', 'Lala Lajpat Rai Marg / Ring Rd', 'South Delhi', 'ring_road', 6, 60, 28.5641, 77.2342, ST_SetSRID(ST_MakePoint(77.2342, 28.5641), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-KB-15', 'Karol Bagh Pusa Road', 'Pusa Road', 'Central Delhi', 'sub_arterial', 4, 45, 28.6442, 77.1886, ST_SetSRID(ST_MakePoint(77.1886, 28.6442), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-PB-16', 'Punjabi Bagh Crossing', 'Ring Road / Rohtak Rd', 'West Delhi', 'ring_road', 6, 60, 28.6686, 77.1292, ST_SetSRID(ST_MakePoint(77.1292, 28.6686), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-DWK-17', 'Dwarka Mor Metro Junction', 'Najafgarh Road', 'South West Delhi', 'arterial', 4, 50, 28.6193, 77.0332, ST_SetSRID(ST_MakePoint(77.0332, 28.6193), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-ROH-18', 'Rohini Sector 18 Outer Ring', 'Outer Ring Road', 'North West Delhi', 'ring_road', 6, 60, 28.7383, 77.1394, ST_SetSRID(ST_MakePoint(77.1394, 28.7383), 4326)::geography, 'osm_derived_metadata'),
  ('FBD-BAD-19', 'Badarpur Border Tollway', 'Mathura Road / NH-19', 'Faridabad', 'expressway', 6, 70, 28.4931, 77.3029, ST_SetSRID(ST_MakePoint(77.3029, 28.4931), 4326)::geography, 'osm_derived_metadata'),
  ('DEL-GHZ-20', 'Ghazipur Border (NH-9)', 'Delhi-Meerut Expressway', 'East Delhi', 'expressway', 10, 80, 28.6275, 77.3340, ST_SetSRID(ST_MakePoint(77.3340, 28.6275), 4326)::geography, 'osm_derived_metadata')
ON CONFLICT (segment_code) DO NOTHING;

-- Sample Community Incidents (explicitly marked is_sample = TRUE)
INSERT INTO incidents (
  reporter_id, category, title, description, location_name,
  latitude, longitude, location, severity, status, is_sample, reported_at
) VALUES
  ('11111111-1111-1111-1111-111111111111', 'heavy_congestion', 'Peak bottleneck near ITO Crossing', 'Sample report: slow-moving southbound traffic approaching Vikas Marg signal.', 'ITO Crossing', 28.6289, 77.2414, ST_SetSRID(ST_MakePoint(77.2414, 28.6289), 4326)::geography, 'high', 'verified', TRUE, NOW() - INTERVAL '45 minutes'),
  ('11111111-1111-1111-1111-111111111111', 'construction', 'Metro pillar utility diversion', 'Sample report: single lane barricaded near Ashram Mathura Road merge.', 'Ashram Chowk', 28.5718, 77.2591, ST_SetSRID(ST_MakePoint(77.2591, 28.5718), 4326)::geography, 'moderate', 'active', TRUE, NOW() - INTERVAL '2 hours'),
  ('22222222-2222-2222-2222-222222222222', 'waterlogging', 'Drainage pooling on service lane', 'Sample report: water accumulation slowing left-turn traffic near Dhaula Kuan.', 'Dhaula Kuan', 28.5919, 77.1617, ST_SetSRID(ST_MakePoint(77.1617, 28.5919), 4326)::geography, 'high', 'active', TRUE, NOW() - INTERVAL '3 hours'),
  ('11111111-1111-1111-1111-111111111111', 'vehicle_breakdown', 'Stalled truck on NH-48 ramp', 'Sample report: heavy vehicle stalled on Cyber City exit ramp.', 'Cyber City NH-48', 28.4950, 77.0895, ST_SetSRID(ST_MakePoint(77.0895, 28.4950), 4326)::geography, 'moderate', 'active', TRUE, NOW() - INTERVAL '90 minutes');
