-- Data-only migration (no DDL change; permissions/role_permissions tables
-- already exist). Adds the inventory and shipment permission keys, and
-- grants them to the roles that own that functionality in code:
--   - logistics_mgr: shipment_view, shipment_manage, inventory_view
--   - finance:       inventory_view, inventory_manage
-- Enforcement wired in LogisticsController (shipments/waybills/customs/
-- insurance/quotes/reports) and FinanceController (inventory endpoints)
-- via @RequirePermissions().

INSERT INTO permissions (key, label, "labelFa", module, description) VALUES
  ('inventory_view',   'View Inventory',   'مشاهده انبار',     'finance',   'View inventory items and stock levels'),
  ('inventory_manage', 'Manage Inventory', 'مدیریت انبار',     'finance',   'Add items, stock-in, and stock-out'),
  ('shipment_view',    'View Shipments',   'مشاهده محموله‌ها', 'logistics', 'View shipments, waybills, customs, insurance, quotes, reports'),
  ('shipment_manage',  'Manage Shipments', 'مدیریت محموله‌ها', 'logistics', 'Create/update shipments, issue waybills, manage rate quotes')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions ("roleId", "permissionId")
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'logistics_mgr' AND p.key IN ('shipment_view', 'shipment_manage', 'inventory_view')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions ("roleId", "permissionId")
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'finance' AND p.key IN ('inventory_view', 'inventory_manage')
ON CONFLICT DO NOTHING;
