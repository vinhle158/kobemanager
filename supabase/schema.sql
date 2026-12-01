-- ============================================================================
-- KOBE MANAGER — Supabase PostgreSQL Schema
-- ============================================================================
-- Complete schema for all 10 tables defined in BUSINESS_LOGIC.md:
--   1. users
--   2. announcements
--   3. attendance_logs
--   4. cleaning_tasks
--   5. cleaning_logs
--   6. equipment_issues
--   7. revenue_reports
--   8. inventory_items
--   9. inventory_transactions
--  10. ai_chat_logs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('admin', 'manager');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('present', 'late', 'excused_leave', 'unexcused_leave');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cleaning_frequency AS ENUM ('daily', 'weekly', 'monthly', 'custom');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cleaning_status AS ENUM ('pending', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE issue_priority AS ENUM ('normal', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE issue_status AS ENUM ('pending', 'in_progress', 'resolved');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE inventory_tx_type AS ENUM ('in', 'out', 'audit');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE ai_chat_status AS ENUM ('pending_confirm', 'confirmed', 'cancelled', 'undone');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. UPDATED_AT TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 3. TABLES
-- ----------------------------------------------------------------------------

-- 3.1 users
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role user_role NOT NULL,
  pin_hash text NOT NULL,
  avatar_color text NOT NULL DEFAULT '#007AFF',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.2 announcements
CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  target_role text CHECK (target_role IS NULL OR target_role IN ('admin', 'manager')),
  is_pinned boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  read_by jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.3 attendance_logs
CREATE TABLE IF NOT EXISTS attendance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  work_date date NOT NULL DEFAULT CURRENT_DATE,
  shift_name text NOT NULL,
  status attendance_status NOT NULL,
  check_in_time timestamptz,
  check_out_time timestamptz,
  late_minutes integer NOT NULL DEFAULT 0 CHECK (late_minutes >= 0),
  note text,
  recorded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT attendance_logs_user_date_shift_unique UNIQUE (user_id, work_date, shift_name)
);

-- 3.4 cleaning_tasks
CREATE TABLE IF NOT EXISTS cleaning_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  area text NOT NULL,
  frequency cleaning_frequency NOT NULL,
  frequency_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  shift_name text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.5 cleaning_logs
CREATE TABLE IF NOT EXISTS cleaning_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES cleaning_tasks(id) ON DELETE CASCADE,
  due_date date NOT NULL,
  status cleaning_status NOT NULL DEFAULT 'pending',
  completed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  completed_at timestamptz,
  note text,
  photo_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cleaning_logs_task_due_date_unique UNIQUE (task_id, due_date)
);

-- 3.6 equipment_issues
CREATE TABLE IF NOT EXISTS equipment_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  station_name text NOT NULL,
  category text NOT NULL,
  issue_tags text[] NOT NULL DEFAULT '{}',
  description text,
  priority issue_priority NOT NULL DEFAULT 'normal',
  status issue_status NOT NULL DEFAULT 'pending',
  photo_url text,
  reported_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  resolution_note text,
  repair_cost numeric(12, 0) NOT NULL DEFAULT 0 CHECK (repair_cost >= 0),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.7 revenue_reports
CREATE TABLE IF NOT EXISTS revenue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_date date NOT NULL DEFAULT CURRENT_DATE,
  shift_name text NOT NULL,
  pc_revenue numeric(12, 0) NOT NULL DEFAULT 0 CHECK (pc_revenue >= 0),
  service_revenue numeric(12, 0) NOT NULL DEFAULT 0 CHECK (service_revenue >= 0),
  other_revenue numeric(12, 0) NOT NULL DEFAULT 0 CHECK (other_revenue >= 0),
  cash_amount numeric(12, 0) NOT NULL DEFAULT 0 CHECK (cash_amount >= 0),
  transfer_amount numeric(12, 0) NOT NULL DEFAULT 0 CHECK (transfer_amount >= 0),
  expense_amount numeric(12, 0) NOT NULL DEFAULT 0 CHECK (expense_amount >= 0),
  expense_note text,
  actual_cash_counted numeric(12, 0) CHECK (actual_cash_counted IS NULL OR actual_cash_counted >= 0),
  note text,
  recorded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.8 inventory_items
CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  unit text NOT NULL,
  pack_unit text,
  pack_quantity integer NOT NULL DEFAULT 1 CHECK (pack_quantity >= 1),
  current_stock integer NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  min_threshold integer NOT NULL DEFAULT 5 CHECK (min_threshold >= 0),
  cost_price numeric(12, 0) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  sell_price numeric(12, 0) NOT NULL DEFAULT 0 CHECK (sell_price >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.9 inventory_transactions
CREATE TABLE IF NOT EXISTS inventory_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE RESTRICT,
  type inventory_tx_type NOT NULL,
  quantity_change integer NOT NULL,
  stock_after integer NOT NULL CHECK (stock_after >= 0),
  note text,
  recorded_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3.10 ai_chat_logs
CREATE TABLE IF NOT EXISTS ai_chat_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  prompt_text text NOT NULL,
  detected_intent text NOT NULL,
  parsed_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status ai_chat_status NOT NULL DEFAULT 'pending_confirm',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_users_active_role ON users (is_active, role);

CREATE INDEX IF NOT EXISTS idx_announcements_pinned_created ON announcements (is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_target_role ON announcements (target_role);

CREATE INDEX IF NOT EXISTS idx_attendance_work_date ON attendance_logs (work_date DESC, shift_name);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_logs (user_id, work_date DESC);

CREATE INDEX IF NOT EXISTS idx_cleaning_tasks_active_freq ON cleaning_tasks (is_active, frequency);

CREATE INDEX IF NOT EXISTS idx_cleaning_logs_due_status ON cleaning_logs (due_date DESC, status);
CREATE INDEX IF NOT EXISTS idx_cleaning_logs_task_due ON cleaning_logs (task_id, due_date DESC);

CREATE INDEX IF NOT EXISTS idx_equipment_issues_status_priority ON equipment_issues (status, priority DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_equipment_issues_assigned ON equipment_issues (assigned_to, status);

CREATE INDEX IF NOT EXISTS idx_revenue_reports_date_shift ON revenue_reports (report_date DESC, shift_name);
CREATE INDEX IF NOT EXISTS idx_revenue_reports_recorded_by ON revenue_reports (recorded_by);

CREATE INDEX IF NOT EXISTS idx_inventory_items_active ON inventory_items (is_active);
CREATE INDEX IF NOT EXISTS idx_inventory_items_aliases_gin ON inventory_items USING GIN (aliases);

CREATE INDEX IF NOT EXISTS idx_inventory_tx_item_created ON inventory_transactions (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_tx_type_created ON inventory_transactions (type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_user_created ON ai_chat_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_status ON ai_chat_logs (status);

-- ----------------------------------------------------------------------------
-- 5. UPDATED_AT TRIGGERS (ALL 10 TABLES)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_announcements_updated_at ON announcements;
CREATE TRIGGER trg_announcements_updated_at
  BEFORE UPDATE ON announcements FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_logs_updated_at ON attendance_logs;
CREATE TRIGGER trg_attendance_logs_updated_at
  BEFORE UPDATE ON attendance_logs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_cleaning_tasks_updated_at ON cleaning_tasks;
CREATE TRIGGER trg_cleaning_tasks_updated_at
  BEFORE UPDATE ON cleaning_tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_cleaning_logs_updated_at ON cleaning_logs;
CREATE TRIGGER trg_cleaning_logs_updated_at
  BEFORE UPDATE ON cleaning_logs FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_equipment_issues_updated_at ON equipment_issues;
CREATE TRIGGER trg_equipment_issues_updated_at
  BEFORE UPDATE ON equipment_issues FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_revenue_reports_updated_at ON revenue_reports;
CREATE TRIGGER trg_revenue_reports_updated_at
  BEFORE UPDATE ON revenue_reports FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_inventory_items_updated_at ON inventory_items;
CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON inventory_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_inventory_transactions_updated_at ON inventory_transactions;
CREATE TRIGGER trg_inventory_transactions_updated_at
  BEFORE UPDATE ON inventory_transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_ai_chat_logs_updated_at ON ai_chat_logs;
CREATE TRIGGER trg_ai_chat_logs_updated_at
  BEFORE UPDATE ON ai_chat_logs FOR EACH ROW EXECUTE FUNCTION set_updated_at();
