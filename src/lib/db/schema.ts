export const SQLITE_SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS restaurants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  tagline TEXT,
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#A33D27',
  accent_color TEXT NOT NULL DEFAULT '#2E6B47',
  background_color TEXT NOT NULL DEFAULT '#FAF8F3',
  surface_color TEXT NOT NULL DEFAULT '#FFFFFF',
  text_color TEXT NOT NULL DEFAULT '#24231F',
  heading_font TEXT NOT NULL DEFAULT 'Fraunces',
  body_font TEXT NOT NULL DEFAULT 'Manrope',
  is_pure_veg INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  opening_hours_json TEXT NOT NULL DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS restaurant_settings (
  restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  currency_code TEXT NOT NULL DEFAULT 'INR',
  tax_rate_bps INTEGER NOT NULL DEFAULT 500,
  tax_inclusive INTEGER NOT NULL DEFAULT 0,
  tax_label TEXT NOT NULL DEFAULT 'GST (5%)',
  price_disclaimer TEXT NOT NULL,
  order_approval_required INTEGER NOT NULL DEFAULT 1,
  request_escalation_minutes INTEGER NOT NULL DEFAULT 5,
  show_manager_contact INTEGER NOT NULL DEFAULT 0,
  manager_contact_phone TEXT,
  show_billing_contact INTEGER NOT NULL DEFAULT 0,
  billing_contact_phone TEXT,
  table_count INTEGER NOT NULL DEFAULT 15,
  allow_assisted_ordering INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tables (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  table_number INTEGER NOT NULL,
  display_label TEXT NOT NULL,
  seating_capacity INTEGER NOT NULL DEFAULT 4,
  is_active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (restaurant_id, branch_id, table_number)
);

CREATE TABLE IF NOT EXISTS qr_identifiers (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  rotated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_qr_token ON qr_identifiers(token);

CREATE TABLE IF NOT EXISTS dining_sessions (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('open', 'final_bill_requested', 'settled', 'closed')),
  join_secret TEXT NOT NULL,
  require_join_pin INTEGER NOT NULL DEFAULT 0,
  join_pin TEXT,
  opened_by_staff_id TEXT,
  closed_by_staff_id TEXT,
  opened_at TEXT NOT NULL DEFAULT (datetime('now')),
  final_bill_requested_at TEXT,
  settled_at TEXT,
  closed_at TEXT,
  reopened_count INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_session_per_table
  ON dining_sessions(table_id)
  WHERE status IN ('open', 'final_bill_requested', 'settled');

CREATE TABLE IF NOT EXISTS customer_contact_records (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  country_code TEXT NOT NULL DEFAULT '+91',
  phone_number TEXT,
  is_verified INTEGER NOT NULL DEFAULT 0,
  assisted_mode INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS dining_session_members (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  contact_record_id TEXT NOT NULL REFERENCES customer_contact_records(id) ON DELETE CASCADE,
  member_token_hash TEXT NOT NULL UNIQUE,
  guest_label TEXT NOT NULL,
  is_assisted INTEGER NOT NULL DEFAULT 0,
  created_by_staff_id TEXT,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_members_session ON dining_session_members(dining_session_id);

CREATE TABLE IF NOT EXISTS menu_categories (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT,
  display_order INTEGER NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (restaurant_id, slug)
);

CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  description TEXT,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  price_source TEXT NOT NULL CHECK (price_source IN ('swiggy_indexed', 'demo', 'confirmed')),
  source_url TEXT,
  dietary_class TEXT NOT NULL DEFAULT 'veg',
  portion_size TEXT,
  is_available INTEGER NOT NULL DEFAULT 1,
  image_ref TEXT,
  display_order INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_menu_items_cat ON menu_items(restaurant_id, category_id, display_order);

CREATE TABLE IF NOT EXISTS menu_item_variants (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  portion_size TEXT,
  price_paise INTEGER NOT NULL CHECK (price_paise >= 0),
  price_source TEXT NOT NULL CHECK (price_source IN ('swiggy_indexed', 'demo', 'confirmed')),
  is_default INTEGER NOT NULL DEFAULT 0,
  is_available INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shared_carts (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL UNIQUE REFERENCES dining_sessions(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cart_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  cart_id TEXT NOT NULL REFERENCES shared_carts(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  variant_id TEXT REFERENCES menu_item_variants(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  special_instructions TEXT NOT NULL DEFAULT '',
  added_by_member_id TEXT REFERENCES dining_session_members(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('awaiting_approval', 'accepted', 'preparing', 'ready_to_serve', 'served', 'rejected', 'cancelled')),
  submitted_by_member_id TEXT REFERENCES dining_session_members(id) ON DELETE SET NULL,
  submitted_by_staff_id TEXT,
  idempotency_key TEXT UNIQUE,
  rejection_reason TEXT,
  approved_by_staff_id TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (dining_session_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_orders_session ON orders(dining_session_id, round_number);

CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
  variant_id TEXT REFERENCES menu_item_variants(id),
  item_name_snapshot TEXT NOT NULL,
  variant_name_snapshot TEXT,
  portion_snapshot TEXT,
  unit_price_paise INTEGER NOT NULL CHECK (unit_price_paise >= 0),
  price_source_snapshot TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  cancelled_quantity INTEGER NOT NULL DEFAULT 0 CHECK (cancelled_quantity >= 0),
  special_instructions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('awaiting_approval', 'accepted', 'preparing', 'ready_to_serve', 'served', 'rejected', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assistance_catalogue (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  icon_name TEXT NOT NULL,
  supports_quantity INTEGER NOT NULL DEFAULT 0,
  max_quantity INTEGER NOT NULL DEFAULT 10,
  is_priority INTEGER NOT NULL DEFAULT 0,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL,
  UNIQUE (restaurant_id, code)
);

CREATE TABLE IF NOT EXISTS service_requests (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
  catalogue_item_id TEXT REFERENCES assistance_catalogue(id) ON DELETE SET NULL,
  request_code TEXT NOT NULL,
  request_label TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  custom_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('requested', 'acknowledged', 'in_progress', 'completed', 'cancelled')),
  requested_by_member_id TEXT REFERENCES dining_session_members(id) ON DELETE SET NULL,
  acknowledged_by_staff_id TEXT,
  completed_by_staff_id TEXT,
  escalated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  acknowledged_at TEXT,
  completed_at TEXT,
  cancelled_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_service_requests_session ON service_requests(dining_session_id, status);

CREATE TABLE IF NOT EXISTS cancellation_requests (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id TEXT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  requested_quantity INTEGER NOT NULL CHECK (requested_quantity > 0),
  reason_code TEXT NOT NULL,
  reason_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  initiated_by_type TEXT NOT NULL CHECK (initiated_by_type IN ('customer', 'staff')),
  initiated_by_id TEXT NOT NULL,
  reviewed_by_staff_id TEXT,
  decision_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL UNIQUE REFERENCES dining_sessions(id) ON DELETE CASCADE,
  bill_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('open', 'final_requested', 'finalised', 'settled')),
  subtotal_paise INTEGER NOT NULL DEFAULT 0,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  tax_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL DEFAULT 0,
  tax_rate_bps INTEGER NOT NULL DEFAULT 500,
  tax_inclusive INTEGER NOT NULL DEFAULT 0,
  finalised_by_staff_id TEXT,
  finalised_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settlement_records (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  dining_session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE CASCADE,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'counter_upi', 'counter_card', 'other_offline')),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  reference_note TEXT,
  recorded_by_staff_id TEXT NOT NULL,
  settled_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS staff_accounts (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES roles(id),
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('customer', 'staff', 'system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS restaurant_integrations (
  restaurant_id TEXT PRIMARY KEY REFERENCES restaurants(id) ON DELETE CASCADE,
  model_provider TEXT NOT NULL DEFAULT '',
  model_name TEXT NOT NULL DEFAULT '',
  model_api_key TEXT NOT NULL DEFAULT '',
  model_base_url TEXT NOT NULL DEFAULT '',
  updated_by_staff_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
