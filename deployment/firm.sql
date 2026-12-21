-- Apply once as database owner when upgrading a 0.13 PostgreSQL server.
BEGIN;
CREATE TABLE firm_records(seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 firm text NOT NULL,id text NOT NULL,actor text NOT NULL,entry text NOT NULL, UNIQUE(firm,id));
CREATE INDEX firm_order ON firm_records(firm,seq);
ALTER TABLE firm_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY firm_access ON firm_records TO openaudit_app USING (
 firm=current_setting('audit.eng',true) AND current_setting('audit.role',true) IN ('director','officer'))
 WITH CHECK (firm=current_setting('audit.eng',true) AND current_setting('audit.role',true) IN ('director','officer')
 AND actor=current_setting('audit.actor',true));
GRANT SELECT,INSERT ON firm_records TO openaudit_app;
COMMIT;
