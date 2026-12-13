-- Purelogics Digital Institute — database schema (idempotent; safe to re-run)

CREATE TABLE IF NOT EXISTS settings (
  key   VARCHAR(80) PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
  id                   SERIAL PRIMARY KEY,
  username             VARCHAR(60)  NOT NULL UNIQUE,
  password             TEXT         NOT NULL,
  name                 VARCHAR(150) NOT NULL,
  role                 VARCHAR(20)  NOT NULL CHECK (role IN ('admin','accountant','teacher','student')),
  entity_id            INT,                       -- teachers.id or students.id
  must_change_password BOOLEAN      NOT NULL DEFAULT FALSE,
  is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
  last_login           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id               SERIAL PRIMARY KEY,
  code             VARCHAR(20)   NOT NULL UNIQUE,
  name             VARCHAR(150)  NOT NULL,
  tagline          VARCHAR(250),
  description      TEXT,
  category         VARCHAR(60),
  level            VARCHAR(60)   NOT NULL DEFAULT 'Beginner',
  duration_weeks   INT,
  total_hours      INT,
  fee              NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  registration_fee NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
  installments     INT           NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 12),
  modules          JSONB         NOT NULL DEFAULT '[]'::jsonb,
  outcomes         JSONB         NOT NULL DEFAULT '[]'::jsonb,
  prerequisites    TEXT,
  is_active        BOOLEAN       NOT NULL DEFAULT TRUE,
  sort_order       INT           NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teachers (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(150) NOT NULL,
  email          VARCHAR(150),
  phone          VARCHAR(25),
  cnic           VARCHAR(20),
  qualification  VARCHAR(150),
  specialization VARCHAR(150),
  join_date      DATE,
  base_salary    NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (base_salary >= 0),
  bank_details   TEXT,
  status         VARCHAR(10)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS batches (
  id               SERIAL PRIMARY KEY,
  course_id        INT          NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  label            VARCHAR(30)  NOT NULL,
  name             VARCHAR(200) NOT NULL,
  start_date       DATE,
  end_date         DATE,
  schedule         VARCHAR(150),
  mode             VARCHAR(10)  NOT NULL DEFAULT 'onsite' CHECK (mode IN ('onsite','online','hybrid')),
  capacity         INT          NOT NULL DEFAULT 25 CHECK (capacity > 0),
  room             VARCHAR(30),
  teacher_id       INT REFERENCES teachers(id) ON DELETE SET NULL,
  admissions_open  BOOLEAN      NOT NULL DEFAULT FALSE,
  status           VARCHAR(12)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','inactive')),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, label)
);

CREATE SEQUENCE IF NOT EXISTS student_no_seq START 1;

CREATE TABLE IF NOT EXISTS students (
  id            SERIAL PRIMARY KEY,
  student_no    VARCHAR(30)  NOT NULL UNIQUE,
  full_name     VARCHAR(150) NOT NULL,
  father_name   VARCHAR(150),
  gender        VARCHAR(10),
  date_of_birth DATE,
  cnic          VARCHAR(20),
  phone         VARCHAR(25),
  whatsapp      VARCHAR(25),
  email         VARCHAR(150),
  city          VARCHAR(100),
  address       TEXT,
  education     VARCHAR(150),
  occupation    VARCHAR(150),
  status        VARCHAR(12)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','graduated')),
  joined_on     DATE         NOT NULL DEFAULT CURRENT_DATE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_students_phone ON students(phone);

CREATE TABLE IF NOT EXISTS enrollments (
  id           SERIAL PRIMARY KEY,
  student_id   INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  batch_id     INT NOT NULL REFERENCES batches(id)  ON DELETE RESTRICT,
  course_id    INT NOT NULL REFERENCES courses(id)  ON DELETE RESTRICT,
  status       VARCHAR(12) NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','dropped')),
  discount     NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  enrolled_on  DATE NOT NULL DEFAULT CURRENT_DATE,
  completed_on DATE,
  UNIQUE (student_id, batch_id)
);
CREATE INDEX IF NOT EXISTS idx_enroll_batch ON enrollments(batch_id);

CREATE TABLE IF NOT EXISTS inquiries (
  id             SERIAL PRIMARY KEY,
  full_name      VARCHAR(150) NOT NULL,
  phone          VARCHAR(25)  NOT NULL,
  email          VARCHAR(150),
  city           VARCHAR(100),
  course_id      INT REFERENCES courses(id) ON DELETE SET NULL,
  message        TEXT,
  source         VARCHAR(20)  NOT NULL DEFAULT 'website'
                 CHECK (source IN ('website','walk_in','phone','whatsapp','facebook','instagram','referral','other')),
  status         VARCHAR(12)  NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','interested','converted','lost')),
  follow_up_date DATE,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inq_status ON inquiries(status, created_at DESC);

CREATE TABLE IF NOT EXISTS inquiry_notes (
  id          SERIAL PRIMARY KEY,
  inquiry_id  INT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  note        TEXT NOT NULL,
  created_by  VARCHAR(100),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id                SERIAL PRIMARY KEY,
  tracking_code     VARCHAR(24)  NOT NULL UNIQUE,
  course_id         INT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  batch_id          INT REFERENCES batches(id) ON DELETE SET NULL,
  full_name         VARCHAR(150) NOT NULL,
  father_name       VARCHAR(150),
  gender            VARCHAR(10),
  date_of_birth     DATE,
  cnic              VARCHAR(20),
  phone             VARCHAR(25) NOT NULL,
  whatsapp          VARCHAR(25),
  email             VARCHAR(150),
  city              VARCHAR(100),
  address           TEXT,
  education         VARCHAR(150),
  occupation        VARCHAR(150),
  how_heard         VARCHAR(100),
  message           TEXT,
  payment_method    VARCHAR(20) CHECK (payment_method IN ('bank','easypaisa','jazzcash','pay_at_campus')),
  payment_amount    NUMERIC(10,2),
  payment_ref       VARCHAR(100),
  payment_proof_url TEXT,
  status            VARCHAR(12) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  review_note       TEXT,
  reviewed_by       VARCHAR(100),
  reviewed_at       TIMESTAMPTZ,
  student_id        INT REFERENCES students(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_phone  ON applications(phone);

CREATE TABLE IF NOT EXISTS invoices (
  id            SERIAL PRIMARY KEY,
  invoice_no    VARCHAR(30)   NOT NULL UNIQUE,
  student_id    INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  enrollment_id INT REFERENCES enrollments(id) ON DELETE SET NULL,
  title         VARCHAR(200)  NOT NULL,
  kind          VARCHAR(15)   NOT NULL DEFAULT 'installment' CHECK (kind IN ('registration','installment','other')),
  due_date      DATE,
  amount        NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  discount      NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  paid          NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (paid >= 0),
  status        VARCHAR(10)   NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid','cancelled')),
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inv_student ON invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_inv_status_due ON invoices(status, due_date);

CREATE TABLE IF NOT EXISTS payments (
  id           SERIAL PRIMARY KEY,
  receipt_no   VARCHAR(30)   NOT NULL UNIQUE,
  invoice_id   INT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  student_id   INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  amount       NUMERIC(10,2) NOT NULL CHECK (amount > 0),
  method       VARCHAR(12)   NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','bank','easypaisa','jazzcash','cheque','other')),
  reference    VARCHAR(100),
  paid_on      DATE          NOT NULL DEFAULT CURRENT_DATE,
  received_by  VARCHAR(100),
  note         TEXT,
  is_void      BOOLEAN       NOT NULL DEFAULT FALSE,
  void_reason  TEXT,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pay_date ON payments(paid_on);

CREATE TABLE IF NOT EXISTS salary_payments (
  id         SERIAL PRIMARY KEY,
  teacher_id INT NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  month      VARCHAR(7) NOT NULL,
  base       NUMERIC(12,2) NOT NULL DEFAULT 0,
  bonus      NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  deductions NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  net        NUMERIC(12,2) NOT NULL DEFAULT 0,
  status     VARCHAR(8) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  paid_on    DATE,
  method     VARCHAR(12),
  note       TEXT,
  UNIQUE (teacher_id, month)
);

CREATE TABLE IF NOT EXISTS expenses (
  id           SERIAL PRIMARY KEY,
  category     VARCHAR(60)   NOT NULL,
  title        VARCHAR(200)  NOT NULL,
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  expense_date DATE          NOT NULL DEFAULT CURRENT_DATE,
  method       VARCHAR(12)   NOT NULL DEFAULT 'cash',
  reference    VARCHAR(100),
  note         TEXT,
  created_by   VARCHAR(100),
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_exp_date ON expenses(expense_date);

CREATE TABLE IF NOT EXISTS other_income (
  id          SERIAL PRIMARY KEY,
  source      VARCHAR(60)   NOT NULL,
  title       VARCHAR(200)  NOT NULL,
  amount      NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  income_date DATE          NOT NULL DEFAULT CURRENT_DATE,
  method      VARCHAR(12)   NOT NULL DEFAULT 'cash',
  note        TEXT,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS attendance (
  id         SERIAL PRIMARY KEY,
  batch_id   INT NOT NULL REFERENCES batches(id)  ON DELETE CASCADE,
  student_id INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  date       DATE NOT NULL,
  status     VARCHAR(8) NOT NULL CHECK (status IN ('present','absent','late','leave')),
  UNIQUE (batch_id, student_id, date)
);

CREATE TABLE IF NOT EXISTS certificates (
  id            SERIAL PRIMARY KEY,
  cert_no       VARCHAR(30) NOT NULL UNIQUE,
  student_id    INT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  enrollment_id INT REFERENCES enrollments(id) ON DELETE SET NULL,
  course_id     INT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  grade         VARCHAR(20),
  issued_on     DATE NOT NULL DEFAULT CURRENT_DATE,
  revoked       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, course_id)
);
