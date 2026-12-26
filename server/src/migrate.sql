-- Additions for databases that already exist. Safe to run on every start: nothing is removed or rewritten.
ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_source_check;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_source_check CHECK (source IN
  ('website','walk_in','phone','whatsapp','facebook','instagram','referral','google','youtube','tiktok','flyer','banner','other'));
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS demo_date   DATE;
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS demo_time   VARCHAR(20);
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS demo_result VARCHAR(10) CHECK (demo_result IN ('attended','missed'));
