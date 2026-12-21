-- Run once as database owner on a new, dedicated firm database.
BEGIN;
CREATE ROLE openaudit_app NOLOGIN NOINHERIT;
CREATE TABLE changes(seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, eng text NOT NULL, id text UNIQUE NOT NULL, actor text NOT NULL, event text NOT NULL);
CREATE INDEX room ON changes(eng,seq);
CREATE TABLE drafts(eng text NOT NULL, target text NOT NULL,id text PRIMARY KEY);
CREATE INDEX draft_target ON drafts(eng,target);
CREATE TABLE requests(id text PRIMARY KEY,eng text NOT NULL,recipient text NOT NULL,detail text NOT NULL,body text,rowid BIGINT GENERATED ALWAYS AS IDENTITY);
CREATE TABLE settings(name text PRIMARY KEY,value text NOT NULL);
CREATE TABLE transfer_parts(bucket text,part integer,payload text NOT NULL,updated bigint NOT NULL,PRIMARY KEY(bucket,part));
ALTER TABLE changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE transfer_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY engagement_events ON changes TO openaudit_app USING (
 eng=current_setting('audit.eng',true) AND current_setting('audit.role',true) IN ('preparer','manager','reviewer'));
CREATE POLICY engagement_drafts ON drafts TO openaudit_app USING (
 eng=current_setting('audit.eng',true) AND current_setting('audit.role',true) IN ('preparer','manager'));
CREATE POLICY engagement_parts ON transfer_parts TO openaudit_app USING (
 bucket::jsonb->>0=current_setting('audit.eng',true) AND bucket::jsonb->>2=current_setting('audit.actor',true)
 AND current_setting('audit.role',true) IN ('preparer','manager'));
CREATE POLICY engagement_requests ON requests TO openaudit_app USING (
 eng=current_setting('audit.eng',true) AND (current_setting('audit.role',true) IN ('preparer','manager','reviewer')
 OR (current_setting('audit.role',true)='client' AND recipient=current_setting('audit.actor',true))));
GRANT USAGE ON SCHEMA public TO openaudit_app;
GRANT SELECT,INSERT ON settings,changes,drafts TO openaudit_app;
GRANT SELECT,INSERT,UPDATE ON requests TO openaudit_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON transfer_parts TO openaudit_app;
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
