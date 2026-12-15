-- Pitch-ready seed data for Quezon City & Baguio City

INSERT OR IGNORE INTO lgus (id, name, short_code, center_lat, center_lng, default_zoom, video_retention_days, sla_hours_default) VALUES
  ('qc', 'Quezon City', 'QC', 14.6760, 121.0437, 13, 14, 48),
  ('baguio', 'Baguio City', 'BAG', 16.4023, 120.5960, 14, 14, 48);

INSERT OR IGNORE INTO departments (id, lgu_id, code, name) VALUES
  ('qc-dps', 'qc', 'DPS', 'Department of Sanitation & Cleanup Works'),
  ('qc-eng', 'qc', 'ENG', 'City Engineering Department'),
  ('qc-ttmd', 'qc', 'TTMD', 'Traffic & Transport Management Department'),
  ('bag-gso', 'baguio', 'GSO', 'General Services Office'),
  ('bag-ceo', 'baguio', 'CEO', 'City Engineering Office'),
  ('bag-posd', 'baguio', 'POSD', 'Public Order & Safety Division');

INSERT OR IGNORE INTO barangays (id, lgu_id, name, district, lat, lng) VALUES
  ('qc-up', 'qc', 'UP Campus', 'District 4', 14.6538, 121.0685),
  ('qc-kamuning', 'qc', 'Kamuning', 'District 4', 14.6305, 121.0417),
  ('qc-batasan', 'qc', 'Batasan Hills', 'District 2', 14.6808, 121.0968),
  ('qc-socorro', 'qc', 'Socorro (Cubao)', 'District 3', 14.6186, 121.0558),
  ('qc-commonwealth', 'qc', 'Commonwealth', 'District 2', 14.6967, 121.0842),
  ('qc-proj6', 'qc', 'Project 6', 'District 1', 14.6579, 121.0365),
  ('bag-session', 'baguio', 'Session Road - Malcolm Square', 'Central', 16.4125, 120.5973),
  ('bag-burnham', 'baguio', 'Burnham - Legarda', 'Central', 16.4095, 120.5924),
  ('bag-irisan', 'baguio', 'Irisan', 'West', 16.4252, 120.5567),
  ('bag-camp7', 'baguio', 'Camp 7', 'South', 16.3822, 120.5968),
  ('bag-bakakeng', 'baguio', 'Bakakeng Central', 'South', 16.3886, 120.5831),
  ('bag-minesview', 'baguio', 'Mines View', 'East', 16.4193, 120.6275);

INSERT OR IGNORE INTO lgu_officers (id, clerk_user_id, email, name, lgu_id, department_id, role) VALUES
  ('off-qc-mayor', NULL, 'mayor.office@quezoncity.gov.ph', 'QC Mayor''s Action Center', 'qc', NULL, 'mayor'),
  ('off-qc-dps-1', NULL, 'marco.santos@quezoncity.gov.ph', 'Engr. Marco Santos', 'qc', 'qc-dps', 'dept_head'),
  ('off-qc-dps-2', NULL, 'elena.reyes@quezoncity.gov.ph', 'Elena Reyes (Sanitation Team A)', 'qc', 'qc-dps', 'officer'),
  ('off-qc-eng-1', NULL, 'carlo.mendoza@quezoncity.gov.ph', 'Engr. Carlo Mendoza', 'qc', 'qc-eng', 'officer'),
  ('off-qc-ttmd-1', NULL, 'paolo.cruz@quezoncity.gov.ph', 'Paolo Cruz (Traffic Ops)', 'qc', 'qc-ttmd', 'officer'),
  ('off-bag-mayor', NULL, 'mayor.office@baguio.gov.ph', 'Baguio City Mayor''s Office', 'baguio', NULL, 'mayor'),
  ('off-bag-gso-1', NULL, 'liza.bautista@baguio.gov.ph', 'Liza Bautista (GSO Head)', 'baguio', 'bag-gso', 'dept_head'),
  ('off-bag-ceo-1', NULL, 'dante.aquino@baguio.gov.ph', 'Engr. Dante Aquino', 'baguio', 'bag-ceo', 'officer'),
  ('off-bag-posd-1', NULL, 'rico.villanueva@baguio.gov.ph', 'Rico Villanueva (POSD)', 'baguio', 'bag-posd', 'officer');

-- Quezon City sample tickets
INSERT OR IGNORE INTO tickets (
  id, ticket_code, lgu_id, barangay_id, department_id, category, description,
  lat, lng, address_hint, status, assigned_officer_id, created_at, assigned_at, resolved_at, sla_due_at
) VALUES
  ('t-qc-01', 'QC-2026-0101', 'qc', 'qc-kamuning', 'qc-dps', 'garbage',
   'Uncollected commercial & household waste bags piling up near Kamuning Market corner Judge Jimenez St. for 2 days.',
   14.6309, 121.0425, 'Corner Judge Jimenez St., Kamuning', 'submitted', NULL,
   datetime('now', '-5 hours'), NULL, NULL, datetime('now', '+43 hours')),

  ('t-qc-02', 'QC-2026-0102', 'qc', 'qc-socorro', 'qc-eng', 'pothole',
   'Deep asphalt pothole (~60cm wide) on 15th Ave northbound lane causing motorcycles to swerve.',
   14.6194, 121.0569, '15th Ave near P. Tuazon Blvd', 'in_progress', 'off-qc-eng-1',
   datetime('now', '-30 hours'), datetime('now', '-24 hours'), NULL, datetime('now', '+18 hours')),

  ('t-qc-03', 'QC-2026-0103', 'qc', 'qc-batasan', 'qc-eng', 'drainage',
   'Clogged storm drain inlet overflowing onto Batasan-San Mateo Rd whenever heavy rain hits.',
   14.6815, 121.0974, 'Batasan Rd near Litex', 'assigned', 'off-qc-eng-1',
   datetime('now', '-56 hours'), datetime('now', '-40 hours'), NULL, datetime('now', '-8 hours')),

  ('t-qc-04', 'QC-2026-0104', 'qc', 'qc-commonwealth', 'qc-eng', 'streetlight',
   'Three consecutive LED streetlights out along Commonwealth Ave pedestrian overpass approach.',
   14.6972, 121.0849, 'Commonwealth Ave near Tandang Sora', 'resolved', 'off-qc-eng-1',
   datetime('now', '-5 days'), datetime('now', '-4 days', '-18 hours'), datetime('now', '-3 days'), datetime('now', '-3 days')),

  ('t-qc-05', 'QC-2026-0105', 'qc', 'qc-up', 'qc-dps', 'illegal_dumping',
   'Construction debris sacks dumped overnight along C.P. Garcia service road.',
   14.6521, 121.0692, 'C.P. Garcia Ave service road', 'in_progress', 'off-qc-dps-2',
   datetime('now', '-18 hours'), datetime('now', '-12 hours'), NULL, datetime('now', '+30 hours')),

  ('t-qc-06', 'QC-2026-0106', 'qc', 'qc-proj6', 'qc-ttmd', 'traffic_signage',
   'Pedestrian crossing warning sign knocked down and blocking half the sidewalk near Mindanao Ave.',
   14.6584, 121.0371, 'Mindanao Ave corner Road 1', 'resolved', 'off-qc-ttmd-1',
   datetime('now', '-4 days'), datetime('now', '-3 days', '-20 hours'), datetime('now', '-2 days'), datetime('now', '-2 days'));

-- Baguio City sample tickets
INSERT OR IGNORE INTO tickets (
  id, ticket_code, lgu_id, barangay_id, department_id, category, description,
  lat, lng, address_hint, status, assigned_officer_id, created_at, assigned_at, resolved_at, sla_due_at
) VALUES
  ('t-bag-01', 'BAG-2026-0201', 'baguio', 'bag-session', 'bag-gso', 'garbage',
   'Overflowing public trash bins beside Session Road lower pedestrian crossing after weekend market.',
   16.4128, 120.5975, 'Lower Session Road near Malcolm Square', 'submitted', NULL,
   datetime('now', '-3 hours'), NULL, NULL, datetime('now', '+45 hours')),

  ('t-bag-02', 'BAG-2026-0202', 'baguio', 'bag-irisan', 'bag-ceo', 'pothole',
   'Road surface erosion and deep rutting along Naguilian Rd curve near Irisan Barangay Hall.',
   16.4256, 120.5572, 'Naguilian Rd, Irisan', 'assigned', 'off-bag-ceo-1',
   datetime('now', '-52 hours'), datetime('now', '-38 hours'), NULL, datetime('now', '-4 hours')),

  ('t-bag-03', 'BAG-2026-0203', 'baguio', 'bag-burnham', 'bag-ceo', 'streetlight',
   'Dark walkway section along Lake Drive near Burnham Park skating rink; 2 lamp posts flickering/out.',
   16.4099, 120.5929, 'Lake Drive, Burnham Park', 'in_progress', 'off-bag-ceo-1',
   datetime('now', '-20 hours'), datetime('now', '-14 hours'), NULL, datetime('now', '+28 hours')),

  ('t-bag-04', 'BAG-2026-0204', 'baguio', 'bag-camp7', 'bag-ceo', 'drainage',
   'Blocked roadside canal along Kennon Rd junction causing runoff across the pedestrian lane.',
   16.3826, 120.5971, 'Kennon Rd junction, Camp 7', 'resolved', 'off-bag-ceo-1',
   datetime('now', '-6 days'), datetime('now', '-5 days', '-18 hours'), datetime('now', '-4 days'), datetime('now', '-4 days')),

  ('t-bag-05', 'BAG-2026-0205', 'baguio', 'bag-bakakeng', 'bag-gso', 'illegal_dumping',
   'Garden waste and mixed plastic bags dumped on the vacant shoulder near Bakakeng Central.',
   16.3891, 120.5837, 'Marcos Highway access road, Bakakeng', 'submitted', NULL,
   datetime('now', '-9 hours'), NULL, NULL, datetime('now', '+39 hours')),

  ('t-bag-06', 'BAG-2026-0206', 'baguio', 'bag-minesview', 'bag-posd', 'traffic_signage',
   'Faded No Loading/Unloading sign and displaced traffic cone at Mines View jeepney turnaround.',
   16.4196, 120.6279, 'Outlook Drive, Mines View', 'resolved', 'off-bag-posd-1',
   datetime('now', '-3 days'), datetime('now', '-2 days', '-20 hours'), datetime('now', '-1 day'), datetime('now', '-1 day'));

-- Sample media for resolved & active tickets (served from /demo/*)
INSERT OR IGNORE INTO ticket_media (id, ticket_id, role, media_type, r2_key, public_url, mime_type, size_bytes) VALUES
  ('m-qc-02-1', 't-qc-02', 'citizen_evidence', 'image', 'demo/pothole-before.svg', '/demo/pothole-before.svg', 'image/svg+xml', 4200),
  ('m-qc-04-1', 't-qc-04', 'citizen_evidence', 'image', 'demo/streetlight-before.svg', '/demo/streetlight-before.svg', 'image/svg+xml', 4100),
  ('m-qc-04-2', 't-qc-04', 'resolution_proof', 'image', 'demo/streetlight-after.svg', '/demo/streetlight-after.svg', 'image/svg+xml', 4300),
  ('m-bag-04-1', 't-bag-04', 'citizen_evidence', 'image', 'demo/drainage-before.svg', '/demo/drainage-before.svg', 'image/svg+xml', 4150),
  ('m-bag-04-2', 't-bag-04', 'resolution_proof', 'image', 'demo/drainage-after.svg', '/demo/drainage-after.svg', 'image/svg+xml', 4250);

-- Sample audit events
INSERT OR IGNORE INTO ticket_events (id, ticket_id, actor_type, actor_name, event_type, note, created_at) VALUES
  ('e-qc-01-1', 't-qc-01', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-5 hours')),
  ('e-qc-02-1', 't-qc-02', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-30 hours')),
  ('e-qc-02-2', 't-qc-02', 'officer', 'QC Mayor''s Action Center', 'assigned', 'Assigned to Engr. Carlo Mendoza (City Engineering)', datetime('now', '-24 hours')),
  ('e-qc-02-3', 't-qc-02', 'officer', 'Engr. Carlo Mendoza', 'status_changed', 'Patching crew dispatched with cold-mix asphalt.', datetime('now', '-10 hours')),
  ('e-qc-04-1', 't-qc-04', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-5 days')),
  ('e-qc-04-2', 't-qc-04', 'officer', 'Engr. Carlo Mendoza', 'resolved', 'Replaced 3 faulty LED drivers and verified illumination.', datetime('now', '-3 days')),
  ('e-bag-01-1', 't-bag-01', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-3 hours')),
  ('e-bag-02-1', 't-bag-02', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-52 hours')),
  ('e-bag-02-2', 't-bag-02', 'officer', 'Baguio City Mayor''s Office', 'assigned', 'Assigned to Engr. Dante Aquino (CEO)', datetime('now', '-38 hours')),
  ('e-bag-04-1', 't-bag-04', 'citizen', 'Citizen Reporter', 'created', 'Report submitted via report.civictech.ph', datetime('now', '-6 days')),
  ('e-bag-04-2', 't-bag-04', 'officer', 'Engr. Dante Aquino', 'resolved', 'Cleared silt & debris from drainage canal; flow restored.', datetime('now', '-4 days'));
