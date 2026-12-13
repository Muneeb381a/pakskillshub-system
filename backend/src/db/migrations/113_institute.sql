-- Migration 113: Institute module (courses, batches, inquiries, online applications)
--
-- Design: a Batch is a row in the existing `classes` table (grade = course code,
-- section = batch label). That keeps students, attendance, timetable, exams, fees
-- and teacher assignments working per batch with no changes elsewhere.

-- ── Course catalogue ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS institute_courses (
  id               SERIAL PRIMARY KEY,
  code             VARCHAR(20)   NOT NULL UNIQUE,          -- short code, also used as classes.grade
  name             VARCHAR(150)  NOT NULL,
  tagline          VARCHAR(250),
  description      TEXT,
  category         VARCHAR(60),
  level            VARCHAR(30)   NOT NULL DEFAULT 'Beginner',
  duration_weeks   INT,
  total_hours      INT,
  fee              NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (fee >= 0),            -- total course fee
  registration_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
  installments     INT           NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 12),
  modules          JSONB         NOT NULL DEFAULT '[]'::jsonb,   -- [{title, topics:[...]}]
  outcomes         JSONB         NOT NULL DEFAULT '[]'::jsonb,   -- ["...", "..."]
  prerequisites    TEXT,
  is_active        BOOLEAN       NOT NULL DEFAULT TRUE,
  sort_order       INT           NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── Batches = classes with course metadata ───────────────────────────────────
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS course_id        INT REFERENCES institute_courses(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS start_date       DATE;
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS end_date         DATE;
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS schedule         VARCHAR(150);   -- "Mon-Wed-Fri 4-6 PM"
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS mode             VARCHAR(20) NOT NULL DEFAULT 'onsite';
ALTER TABLE IF EXISTS classes ADD COLUMN IF NOT EXISTS admissions_open  BOOLEAN     NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_classes_course ON classes(course_id);

-- ── Inquiries / leads ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS institute_inquiries (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(150) NOT NULL,
  phone          VARCHAR(25)  NOT NULL,
  email          VARCHAR(150),
  city           VARCHAR(100),
  course_id      INT REFERENCES institute_courses(id) ON DELETE SET NULL,
  message        TEXT,
  source         VARCHAR(30)  NOT NULL DEFAULT 'website'
                 CHECK (source IN ('website','walk_in','phone','whatsapp','facebook','instagram','referral','other')),
  status         VARCHAR(20)  NOT NULL DEFAULT 'new'
                 CHECK (status IN ('new','contacted','interested','converted','lost')),
  follow_up_date DATE,
  application_id INT,                                   -- set when converted
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inst_inq_status  ON institute_inquiries(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inst_inq_followup ON institute_inquiries(follow_up_date) WHERE status NOT IN ('converted','lost');

CREATE TABLE IF NOT EXISTS institute_inquiry_notes (
  id          SERIAL PRIMARY KEY,
  inquiry_id  INT          NOT NULL REFERENCES institute_inquiries(id) ON DELETE CASCADE,
  note        TEXT         NOT NULL,
  created_by  VARCHAR(100),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inst_inq_notes ON institute_inquiry_notes(inquiry_id, created_at DESC);

-- ── Online admission applications ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS institute_applications (
  id               SERIAL PRIMARY KEY,
  tracking_code    VARCHAR(20)  NOT NULL UNIQUE,         -- shown to applicant, e.g. PLDI-7K3QX9
  course_id        INT          NOT NULL REFERENCES institute_courses(id) ON DELETE RESTRICT,
  batch_id         INT          REFERENCES classes(id) ON DELETE SET NULL,   -- applicant preference, admin may change
  full_name        VARCHAR(150) NOT NULL,
  father_name      VARCHAR(150),
  gender           VARCHAR(10),
  date_of_birth    DATE,
  cnic             VARCHAR(20),
  phone            VARCHAR(25)  NOT NULL,
  whatsapp         VARCHAR(25),
  email            VARCHAR(150),
  city             VARCHAR(100),
  address          TEXT,
  education        VARCHAR(150),
  occupation       VARCHAR(150),
  how_heard        VARCHAR(100),
  message          TEXT,
  -- Payment the applicant says they made (verified by admin on approval)
  payment_method   VARCHAR(20)  CHECK (payment_method IN ('bank','easypaisa','jazzcash','pay_at_campus')),
  payment_amount   NUMERIC(10,2),
  payment_ref      VARCHAR(100),
  payment_proof_url TEXT,
  status           VARCHAR(20)  NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','approved','rejected','withdrawn')),
  review_note      TEXT,
  reviewed_by      VARCHAR(100),
  reviewed_at      TIMESTAMPTZ,
  student_id       INT REFERENCES students(id) ON DELETE SET NULL,
  inquiry_id       INT REFERENCES institute_inquiries(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inst_app_status ON institute_applications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inst_app_course ON institute_applications(course_id);
CREATE INDEX IF NOT EXISTS idx_inst_app_phone  ON institute_applications(phone);

-- ── Public-facing settings (payment instructions shown on the apply page) ─────
INSERT INTO settings (key, value) VALUES
  ('institute_tagline',        'Learn real digital skills. Get hired or start freelancing.'),
  ('institute_payment_note',   'Pay the registration fee by bank transfer, JazzCash or EasyPaisa, then enter the transaction ID in the form. You can also choose to pay at the campus.'),
  ('institute_payment_accounts','')
ON CONFLICT (key) DO NOTHING;
