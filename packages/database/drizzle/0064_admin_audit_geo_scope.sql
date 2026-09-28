-- A3: admin_audit_events coğrafi kapsam.
-- Denetim kaydı, kaydı yapan aktörün aktif platform rolünün il/ilçesini taşır.
-- Kapsamsız aktörler (süper admin) NULL kalır; bu kayıtlar yalnızca süper adminlere görünür
-- (fail-closed). Kolonlar nullable'dır; mevcut kayıtlar NULL olarak kalır.

ALTER TABLE admin_audit_events
  ADD COLUMN province_id uuid REFERENCES provinces(id) ON DELETE RESTRICT,
  ADD COLUMN district_id uuid REFERENCES districts(id) ON DELETE RESTRICT;

CREATE INDEX admin_audit_events_scope_idx
  ON admin_audit_events (province_id, district_id, created_at, public_id);
