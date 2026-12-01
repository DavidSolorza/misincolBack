-- ==============================================================================
-- MISINCOL PDM 2026 - ESQUEMA RELACIONAL POSTGRESQL (misincol_db)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS app_collections (
  collection VARCHAR(100) PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(100) PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL,
  team_id VARCHAR(100),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by VARCHAR(255),
  updated_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS teams (
  id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  ethnicity VARCHAR(150),
  region VARCHAR(255),
  department VARCHAR(150),
  location VARCHAR(255) NOT NULL,
  population INTEGER DEFAULT 0,
  evangelica_congregations INTEGER DEFAULT 0,
  evangelicals_count INTEGER DEFAULT 0,
  leader VARCHAR(255),
  leader_email VARCHAR(255),
  leader_phone VARCHAR(100),
  current_phase_id VARCHAR(100),
  total_budget NUMERIC(15,2) DEFAULT 0,
  executed_budget NUMERIC(15,2) DEFAULT 0,
  budget_percentage NUMERIC(5,2) DEFAULT 0,
  health_status VARCHAR(50),
  theme_color VARCHAR(50),
  access_pin VARCHAR(100),
  pillar_budgets JSONB DEFAULT '{}'::jsonb,
  members JSONB DEFAULT '[]'::jsonb,
  created_by VARCHAR(255),
  updated_by VARCHAR(255),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS objectives (
  id VARCHAR(100) PRIMARY KEY,
  team_id VARCHAR(100) NOT NULL,
  pillar_id VARCHAR(100) NOT NULL,
  dynamic_position INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  essential_area VARCHAR(100),
  stage VARCHAR(100),
  level VARCHAR(100),
  short_term_goal TEXT,
  medium_term_goal TEXT,
  long_term_goal TEXT,
  total_budget NUMERIC(15,2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by VARCHAR(255),
  updated_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS activities (
  id VARCHAR(100) PRIMARY KEY,
  objective_id VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  status VARCHAR(50) NOT NULL,
  stage VARCHAR(100),
  essential_area VARCHAR(100),
  area_level VARCHAR(100),
  unit_budget NUMERIC(15,2) DEFAULT 0,
  total_budget NUMERIC(15,2) DEFAULT 0,
  used_budget NUMERIC(15,2) DEFAULT 0,
  available_budget NUMERIC(15,2) DEFAULT 0,
  monthly_budget JSONB DEFAULT '[]'::jsonb,
  frequency VARCHAR(100),
  times_per_year INTEGER DEFAULT 1,
  start_date VARCHAR(50),
  end_date VARCHAR(50),
  responsible VARCHAR(255),
  current_situation TEXT,
  short_term_goal TEXT,
  medium_term_goal TEXT,
  long_term_goal TEXT,
  created_by VARCHAR(255),
  updated_by VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS field_reports (
  id VARCHAR(100) PRIMARY KEY,
  team_id VARCHAR(100) NOT NULL,
  year INTEGER NOT NULL,
  first_time_contacts INTEGER DEFAULT 0,
  interested_people INTEGER DEFAULT 0,
  heard_gospel INTEGER DEFAULT 0,
  seeking_god_people INTEGER DEFAULT 0,
  gospel_response_opportunities INTEGER DEFAULT 0,
  believers_count INTEGER DEFAULT 0,
  baptized_count INTEGER DEFAULT 0,
  active_bible_studies INTEGER DEFAULT 0,
  personal_mentorships INTEGER DEFAULT 0,
  new_groups_meeting_in_year INTEGER DEFAULT 0,
  church_perspective_groups INTEGER DEFAULT 0,
  final_churches_count INTEGER DEFAULT 0,
  church_generations INTEGER DEFAULT 0,
  ministerial_training_count INTEGER DEFAULT 0,
  ministerial_training_other_areas TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(100) PRIMARY KEY,
  category VARCHAR(50) NOT NULL,
  severity VARCHAR(50) NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  target_user_email VARCHAR(255),
  target_role VARCHAR(100),
  team_id VARCHAR(100),
  team_name VARCHAR(255),
  is_read BOOLEAN DEFAULT FALSE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(100) PRIMARY KEY,
  team_id VARCHAR(100),
  team_name VARCHAR(255),
  user_id VARCHAR(100),
  user_name VARCHAR(255),
  user_role VARCHAR(100),
  action_type VARCHAR(100),
  title TEXT,
  detail TEXT,
  field_modified VARCHAR(255),
  previous_value TEXT,
  new_value TEXT,
  phase_id VARCHAR(100),
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS security_matrix (
  role_key VARCHAR(100) PRIMARY KEY,
  permissions JSONB NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS plan_statuses (
  team_id VARCHAR(100) NOT NULL,
  year INTEGER NOT NULL,
  status VARCHAR(50) NOT NULL,
  is_locked BOOLEAN DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_by VARCHAR(255),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (team_id, year)
);

CREATE TABLE IF NOT EXISTS change_requests (
  id VARCHAR(100) PRIMARY KEY,
  team_id VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id VARCHAR(100),
  action VARCHAR(50) NOT NULL,
  proposed_data JSONB DEFAULT '{}'::jsonb,
  reason TEXT,
  status VARCHAR(50) NOT NULL,
  requested_by VARCHAR(255),
  resolved_by VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  rejection_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_team ON users(team_id);
CREATE INDEX IF NOT EXISTS idx_objectives_team_pillar ON objectives(team_id, pillar_id);
CREATE INDEX IF NOT EXISTS idx_activities_objective ON activities(objective_id);
CREATE INDEX IF NOT EXISTS idx_notifications_email ON notifications(target_user_email);
CREATE INDEX IF NOT EXISTS idx_notifications_team ON notifications(team_id);
CREATE INDEX IF NOT EXISTS idx_audit_team ON audit_logs(team_id);

-- Migraciones aditivas seguras para bases de datos existentes
ALTER TABLE activities ADD COLUMN IF NOT EXISTS used_budget NUMERIC(15,2) DEFAULT 0;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS available_budget NUMERIC(15,2) DEFAULT 0;
ALTER TABLE field_reports ADD COLUMN IF NOT EXISTS ministerial_training_other_areas TEXT DEFAULT '';
