CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  organization TEXT,
  phone TEXT,
  division TEXT NOT NULL,
  service TEXT,
  brief TEXT NOT NULL,
  budget TEXT,
  deadline TEXT,
  reference TEXT,
  whatsapp_consent INTEGER NOT NULL DEFAULT 0,
  ai_summary TEXT,
  ai_reply TEXT,
  status TEXT NOT NULL DEFAULT 'received'
);

CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
