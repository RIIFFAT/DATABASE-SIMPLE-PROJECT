import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'baust_student_payment.db');
export const db = new Database(dbPath);

// Enable strict referential integrity & WAL mode for transactional safety
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function initializeSchema(): void {
  db.exec(`
    -- 1. Admins Table
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role_title TEXT NOT NULL DEFAULT 'Accounts Administrator',
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT DEFAULT NULL,
      last_login_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 2. Departments Table
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      dept_code TEXT NOT NULL UNIQUE,
      dept_name TEXT NOT NULL UNIQUE,
      faculty_name TEXT NOT NULL,
      head_name TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 3. Semesters Table
    CREATE TABLE IF NOT EXISTS semesters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      semester_code TEXT NOT NULL UNIQUE,
      semester_name TEXT NOT NULL,
      academic_year INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (semester_name, academic_year)
    );

    -- 4. Students Table (Normalized FK -> departments)
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_uid TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      roll_number TEXT NOT NULL UNIQUE,
      registration_no TEXT NOT NULL UNIQUE,
      department_id INTEGER NOT NULL,
      program TEXT NOT NULL,
      batch TEXT NOT NULL,
      session_year TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
      admission_date TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT DEFAULT NULL,
      last_login_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (department_id) REFERENCES departments(id) ON UPDATE CASCADE ON DELETE RESTRICT
    );

    -- 5. Fee Categories Table
    CREATE TABLE IF NOT EXISTS fee_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_code TEXT NOT NULL UNIQUE,
      category_name TEXT NOT NULL UNIQUE,
      description TEXT,
      is_mandatory INTEGER NOT NULL DEFAULT 1 CHECK (is_mandatory IN (0, 1)),
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- 6. Fee Structures Table (FK -> departments, semesters, fee_categories)
    CREATE TABLE IF NOT EXISTS fee_structures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL,
      semester_id INTEGER NOT NULL,
      fee_category_id INTEGER NOT NULL,
      program TEXT NOT NULL,
      batch TEXT NOT NULL DEFAULT 'ALL',
      amount REAL NOT NULL CHECK (amount >= 0),
      effective_from TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (department_id) REFERENCES departments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      UNIQUE (department_id, semester_id, fee_category_id, batch)
    );

    -- 7. Student Invoices Table
    CREATE TABLE IF NOT EXISTS student_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      student_id INTEGER NOT NULL,
      semester_id INTEGER NOT NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      total_amount REAL NOT NULL CHECK (total_amount > 0),
      paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
      remaining_balance REAL NOT NULL CHECK (remaining_balance >= 0),
      payment_status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (student_id) REFERENCES students(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (semester_id) REFERENCES semesters(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL,
      UNIQUE (student_id, semester_id)
    );

    -- 8. Invoice Items Table (Historical Fee Snapshot)
    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      fee_category_id INTEGER NOT NULL,
      fee_structure_id INTEGER,
      description TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (fee_structure_id) REFERENCES fee_structures(id) ON UPDATE CASCADE ON DELETE SET NULL
    );

    -- 9. Payments Table
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_uid TEXT NOT NULL UNIQUE,
      receipt_number TEXT NOT NULL UNIQUE,
      verification_code TEXT NOT NULL UNIQUE,
      invoice_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      payment_amount REAL NOT NULL CHECK (payment_amount > 0),
      previous_paid_amount REAL NOT NULL DEFAULT 0,
      remaining_after_payment REAL NOT NULL DEFAULT 0,
      payment_date TEXT NOT NULL,
      payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Bank Transfer', 'bKash', 'Nagad', 'Other MFS')),
      transaction_reference TEXT UNIQUE,
      verification_status TEXT NOT NULL DEFAULT 'VERIFIED' CHECK (verification_status IN ('VERIFIED', 'PENDING', 'REJECTED')),
      verified_by INTEGER,
      verified_at TEXT,
      recorded_by INTEGER,
      remarks TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (student_id) REFERENCES students(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (verified_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL,
      FOREIGN KEY (recorded_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL
    );

    -- 10. Payment Audit Logs Table
    CREATE TABLE IF NOT EXISTS payment_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL,
      invoice_id INTEGER NOT NULL,
      action_type TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      old_amount REAL,
      new_amount REAL,
      actor_admin_id INTEGER,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (actor_admin_id) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL
    );

    -- Indexes for Performance
    CREATE INDEX IF NOT EXISTS idx_students_dept ON students(department_id);
    CREATE INDEX IF NOT EXISTS idx_students_roll ON students(roll_number);
    CREATE INDEX IF NOT EXISTS idx_invoices_student ON student_invoices(student_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_semester ON student_invoices(semester_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_status ON student_invoices(payment_status);
    CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
    CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
    CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
    CREATE INDEX IF NOT EXISTS idx_payments_method ON payments(payment_method);
    CREATE INDEX IF NOT EXISTS idx_audit_payment ON payment_audit_logs(payment_id);

    -- Triggers for Automated Invoice Balance & Integrity Enforcement
    CREATE TRIGGER IF NOT EXISTS trg_payments_after_insert
    AFTER INSERT ON payments
    BEGIN
      UPDATE student_invoices
      SET
        paid_amount = COALESCE((
          SELECT SUM(payment_amount)
          FROM payments
          WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
        ), 0),
        remaining_balance = MAX(0, total_amount - COALESCE((
          SELECT SUM(payment_amount)
          FROM payments
          WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
        ), 0)),
        payment_status = CASE
          WHEN COALESCE((
            SELECT SUM(payment_amount)
            FROM payments
            WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
          ), 0) >= total_amount THEN 'PAID'
          WHEN COALESCE((
            SELECT SUM(payment_amount)
            FROM payments
            WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
          ), 0) > 0 THEN 'PARTIAL'
          ELSE 'UNPAID'
        END
      WHERE id = NEW.invoice_id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_payments_after_update
    AFTER UPDATE OF verification_status, payment_amount ON payments
    BEGIN
      UPDATE student_invoices
      SET
        paid_amount = COALESCE((
          SELECT SUM(payment_amount)
          FROM payments
          WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
        ), 0),
        remaining_balance = MAX(0, total_amount - COALESCE((
          SELECT SUM(payment_amount)
          FROM payments
          WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
        ), 0)),
        payment_status = CASE
          WHEN COALESCE((
            SELECT SUM(payment_amount)
            FROM payments
            WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
          ), 0) >= total_amount THEN 'PAID'
          WHEN COALESCE((
            SELECT SUM(payment_amount)
            FROM payments
            WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED'
          ), 0) > 0 THEN 'PARTIAL'
          ELSE 'UNPAID'
        END
      WHERE id = NEW.invoice_id;
    END;

    CREATE TRIGGER IF NOT EXISTS trg_payments_prevent_delete
    BEFORE DELETE ON payments
    BEGIN
      SELECT RAISE(ABORT, 'Historical payment records cannot be deleted.');
    END;

    -- Relational Views
    CREATE VIEW IF NOT EXISTS v_invoice_summary AS
    SELECT
      si.id AS invoice_id,
      si.invoice_number,
      si.student_id,
      s.student_uid,
      s.full_name AS student_name,
      s.roll_number,
      s.registration_no,
      s.batch,
      s.program,
      d.id AS department_id,
      d.dept_code,
      d.dept_name,
      sem.id AS semester_id,
      sem.semester_code,
      sem.semester_name,
      sem.academic_year,
      si.invoice_date,
      si.due_date,
      si.total_amount,
      COALESCE(SUM(CASE WHEN p.verification_status = 'VERIFIED' THEN p.payment_amount ELSE 0 END), 0) AS computed_paid_amount,
      MAX(0, si.total_amount - COALESCE(SUM(CASE WHEN p.verification_status = 'VERIFIED' THEN p.payment_amount ELSE 0 END), 0)) AS computed_due_amount,
      si.payment_status,
      CASE
        WHEN si.payment_status != 'PAID' AND date(si.due_date) < date('now') THEN 1
        ELSE 0
      END AS is_overdue
    FROM student_invoices si
    INNER JOIN students s ON si.student_id = s.id
    INNER JOIN departments d ON s.department_id = d.id
    INNER JOIN semesters sem ON si.semester_id = sem.id
    LEFT JOIN payments p ON si.id = p.invoice_id
    GROUP BY si.id;

    CREATE VIEW IF NOT EXISTS v_student_outstanding_dues AS
    SELECT * FROM v_invoice_summary
    WHERE computed_due_amount > 0;

    CREATE VIEW IF NOT EXISTS v_department_collection_summary AS
    SELECT
      d.id AS department_id,
      d.dept_code,
      d.dept_name,
      COUNT(DISTINCT s.id) AS total_students,
      COUNT(DISTINCT si.id) AS total_invoices,
      COALESCE(SUM(si.total_amount), 0) AS total_billed,
      COALESCE(SUM(si.paid_amount), 0) AS total_collected,
      COALESCE(SUM(si.remaining_balance), 0) AS total_outstanding
    FROM departments d
    LEFT JOIN students s ON d.id = s.department_id
    LEFT JOIN student_invoices si ON s.id = si.student_id
    GROUP BY d.id;
  `);
}

export function seedDatabaseIfEmpty(): void {
  const adminCount = db.prepare('SELECT COUNT(*) AS count FROM admins').get() as { count: number };
  if (adminCount.count > 0) {
    return;
  }

  const seedTx = db.transaction(() => {
    const adminHash1 = hashPassword('Admin@BAUST2026');
    const adminHash2 = hashPassword('Accounts@2026');
    const studentHash = hashPassword('Student@2026');

    const insertAdmin = db.prepare(`
      INSERT INTO admins (username, full_name, email, password_hash, role_title, phone, status)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')
    `);
    insertAdmin.run('admin', 'Md. Rafiqul Islam', 'admin@baust.edu.bd', adminHash1, 'Chief Accounts Officer', '+8801711-000101');
    insertAdmin.run('accounts', 'Farhana Yasmin', 'accounts@baust.edu.bd', adminHash2, 'Senior Finance Officer', '+8801711-000102');

    // 5 Academic Departments
    const insertDept = db.prepare(`
      INSERT INTO departments (dept_code, dept_name, faculty_name, head_name, status)
      VALUES (?, ?, ?, ?, 'ACTIVE')
    `);
    insertDept.run('CSE', 'Computer Science & Engineering', 'Faculty of Electrical & Computer Engineering', 'Prof. Dr. Tariqul Alam');
    insertDept.run('EEE', 'Electrical & Electronic Engineering', 'Faculty of Electrical & Computer Engineering', 'Prof. Dr. Kamrul Hasan');
    insertDept.run('CE', 'Civil Engineering', 'Faculty of Civil & Environmental Engineering', 'Prof. Dr. Anisur Rahman');
    insertDept.run('ME', 'Mechanical Engineering', 'Faculty of Mechanical Engineering', 'Prof. Dr. Shafiqul Islam');
    insertDept.run('BBA', 'Business Administration', 'Faculty of Business Studies', 'Dr. Nusrat Jahan');

    // 3 Academic Semesters
    const insertSem = db.prepare(`
      INSERT INTO semesters (semester_code, semester_name, academic_year, start_date, end_date, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertSem.run('FALL-2025', 'Fall 2025', 2025, '2025-07-01', '2025-12-31', 0);
    insertSem.run('SPR-2026', 'Spring 2026', 2026, '2026-01-01', '2026-06-30', 0);
    insertSem.run('FALL-2026', 'Fall 2026', 2026, '2026-07-01', '2026-12-31', 1);

    // 8 Fee Categories
    const insertCat = db.prepare(`
      INSERT INTO fee_categories (category_code, category_name, description, is_mandatory, status)
      VALUES (?, ?, ?, ?, 'ACTIVE')
    `);
    insertCat.run('ADM', 'Admission Fee', 'One-time enrollment & admission processing fee', 0);
    insertCat.run('TUI', 'Tuition Fee', 'Semester credit-hour tuition charge', 1);
    insertCat.run('SEM', 'Semester Fee', 'Semester establishment & academic service fee', 1);
    insertCat.run('EXM', 'Examination Fee', 'Midterm and semester final examination fee', 1);
    insertCat.run('LAB', 'Laboratory Fee', 'Engineering & computing lab consumables fee', 1);
    insertCat.run('LIB', 'Library Fee', 'Central library and digital archive access', 1);
    insertCat.run('REG', 'Registration Fee', 'Course registration and transcript fee', 1);
    insertCat.run('OTH', 'Other Academic Fees', 'Medical, sports, ID card & student welfare fund', 1);

    // Fee Structures across all 5 departments and 3 semesters
    const insertFee = db.prepare(`
      INSERT INTO fee_structures (department_id, semester_id, fee_category_id, program, batch, amount, effective_from, status)
      VALUES (?, ?, ?, ?, 'ALL', ?, ?, 'ACTIVE')
    `);

    const deptPrograms: Array<{ id: number; program: string; tuition: number; lab: number }> = [
      { id: 1, program: 'B.Sc. in CSE', tuition: 38000, lab: 4500 },
      { id: 2, program: 'B.Sc. in EEE', tuition: 36500, lab: 4200 },
      { id: 3, program: 'B.Sc. in CE', tuition: 35000, lab: 3800 },
      { id: 4, program: 'B.Sc. in ME', tuition: 36000, lab: 4000 },
      { id: 5, program: 'BBA', tuition: 29500, lab: 1500 },
    ];

    const semestersMeta = [
      { id: 1, effective: '2025-07-01', bump: 0 },
      { id: 2, effective: '2026-01-01', bump: 1000 },
      { id: 3, effective: '2026-07-01', bump: 2000 },
    ];

    for (const sem of semestersMeta) {
      for (const dp of deptPrograms) {
        insertFee.run(dp.id, sem.id, 2, dp.program, dp.tuition + sem.bump, sem.effective); // Tuition
        insertFee.run(dp.id, sem.id, 3, dp.program, 5000, sem.effective); // Semester
        insertFee.run(dp.id, sem.id, 4, dp.program, 2500, sem.effective); // Exam
        insertFee.run(dp.id, sem.id, 5, dp.program, dp.lab, sem.effective); // Lab
        insertFee.run(dp.id, sem.id, 6, dp.program, 1000, sem.effective); // Library
        insertFee.run(dp.id, sem.id, 7, dp.program, 1500, sem.effective); // Registration
        insertFee.run(dp.id, sem.id, 8, dp.program, 1200, sem.effective); // Other
      }
    }

    // 20 Realistic Fictional Students across 5 departments
    const studentsData: Array<[string, string, string, string, number, string, string, string, string, string, string, string, string]> = [
      ['BAUST-STU-001', 'Tanvir Ahmed Chowdhury', '220101001', 'REG-22-CSE-001', 1, 'B.Sc. in CSE', '16th Batch', '2022-23', 'tanvir.cse22@student.baust.edu.bd', '+8801712-401001', 'Male', '2022-07-15', 'ACTIVE'],
      ['BAUST-STU-002', 'Nusrat Jahan Mim', '220101002', 'REG-22-CSE-002', 1, 'B.Sc. in CSE', '16th Batch', '2022-23', 'nusrat.cse22@student.baust.edu.bd', '+8801712-401002', 'Female', '2022-07-15', 'ACTIVE'],
      ['BAUST-STU-003', 'Mahmudul Hasan Sakib', '230101014', 'REG-23-CSE-014', 1, 'B.Sc. in CSE', '17th Batch', '2023-24', 'sakib.cse23@student.baust.edu.bd', '+8801712-401003', 'Male', '2023-07-10', 'ACTIVE'],
      ['BAUST-STU-004', 'Tasnim Tabassum Orpa', '240101008', 'REG-24-CSE-008', 1, 'B.Sc. in CSE', '18th Batch', '2024-25', 'orpa.cse24@student.baust.edu.bd', '+8801712-401004', 'Female', '2024-07-12', 'ACTIVE'],
      ['BAUST-STU-005', 'Sadia Afrin Raisa', '220201005', 'REG-22-EEE-005', 2, 'B.Sc. in EEE', '16th Batch', '2022-23', 'raisa.eee22@student.baust.edu.bd', '+8801813-402005', 'Female', '2022-07-16', 'ACTIVE'],
      ['BAUST-STU-006', 'Mehedi Hasan Nabil', '230201019', 'REG-23-EEE-019', 2, 'B.Sc. in EEE', '17th Batch', '2023-24', 'nabil.eee23@student.baust.edu.bd', '+8801813-402006', 'Male', '2023-07-11', 'ACTIVE'],
      ['BAUST-STU-007', 'Ashfaqur Rahman', '230201022', 'REG-23-EEE-022', 2, 'B.Sc. in EEE', '17th Batch', '2023-24', 'ashfaq.eee23@student.baust.edu.bd', '+8801813-402007', 'Male', '2023-07-11', 'ACTIVE'],
      ['BAUST-STU-008', 'Maliha Rahman Khan', '240201003', 'REG-24-EEE-003', 2, 'B.Sc. in EEE', '18th Batch', '2024-25', 'maliha.eee24@student.baust.edu.bd', '+8801813-402008', 'Female', '2024-07-12', 'ACTIVE'],
      ['BAUST-STU-009', 'Rakibul Islam Rakib', '220301011', 'REG-22-CE-011', 3, 'B.Sc. in CE', '16th Batch', '2022-23', 'rakib.ce22@student.baust.edu.bd', '+8801914-403009', 'Male', '2022-07-17', 'ACTIVE'],
      ['BAUST-STU-010', 'Fariha Sultana Tonni', '230301007', 'REG-23-CE-007', 3, 'B.Sc. in CE', '17th Batch', '2023-24', 'tonni.ce23@student.baust.edu.bd', '+8801914-403010', 'Female', '2023-07-12', 'ACTIVE'],
      ['BAUST-STU-011', 'Sabbir Hossain Emon', '240301015', 'REG-24-CE-015', 3, 'B.Sc. in CE', '18th Batch', '2024-25', 'emon.ce24@student.baust.edu.bd', '+8801914-403011', 'Male', '2024-07-14', 'ACTIVE'],
      ['BAUST-STU-012', 'Nafis Iqbal Chowdhury', '220301029', 'REG-22-CE-029', 3, 'B.Sc. in CE', '16th Batch', '2022-23', 'nafis.ce22@student.baust.edu.bd', '+8801914-403012', 'Male', '2022-07-18', 'INACTIVE'],
      ['BAUST-STU-013', 'Tariqul Islam Tarek', '220401004', 'REG-22-ME-004', 4, 'B.Sc. in ME', '16th Batch', '2022-23', 'tarek.me22@student.baust.edu.bd', '+8801615-404013', 'Male', '2022-07-19', 'ACTIVE'],
      ['BAUST-STU-014', 'Jannatul Ferdous Liza', '230401012', 'REG-23-ME-012', 4, 'B.Sc. in ME', '17th Batch', '2023-24', 'liza.me23@student.baust.edu.bd', '+8801615-404014', 'Female', '2023-07-13', 'ACTIVE'],
      ['BAUST-STU-015', 'Ariful Islam Limon', '240401006', 'REG-24-ME-006', 4, 'B.Sc. in ME', '18th Batch', '2024-25', 'limon.me24@student.baust.edu.bd', '+8801615-404015', 'Male', '2024-07-15', 'ACTIVE'],
      ['BAUST-STU-016', 'Shadman Sakib Rafi', '240401019', 'REG-24-ME-019', 4, 'B.Sc. in ME', '18th Batch', '2024-25', 'rafi.me24@student.baust.edu.bd', '+8801615-404016', 'Male', '2024-07-15', 'ACTIVE'],
      ['BAUST-STU-017', 'Samira Akter Bristy', '220501002', 'REG-22-BBA-002', 5, 'BBA', '16th Batch', '2022-23', 'bristy.bba22@student.baust.edu.bd', '+8801516-405017', 'Female', '2022-07-20', 'ACTIVE'],
      ['BAUST-STU-018', 'Imran Hossain Pavel', '230501009', 'REG-23-BBA-009', 5, 'BBA', '17th Batch', '2023-24', 'pavel.bba23@student.baust.edu.bd', '+8801516-405018', 'Male', '2023-07-14', 'ACTIVE'],
      ['BAUST-STU-019', 'Lamia Islam Prova', '240501004', 'REG-24-BBA-004', 5, 'BBA', '18th Batch', '2024-25', 'prova.bba24@student.baust.edu.bd', '+8801516-405019', 'Female', '2024-07-16', 'ACTIVE'],
      ['BAUST-STU-020', 'Zayed Bin Karim', '240501018', 'REG-24-BBA-018', 5, 'BBA', '18th Batch', '2024-25', 'zayed.bba24@student.baust.edu.bd', '+8801516-405020', 'Male', '2024-07-16', 'ACTIVE'],
    ];

    const insertStudent = db.prepare(`
      INSERT INTO students (
        student_uid, full_name, roll_number, registration_no, department_id, program, batch, session_year,
        email, phone, gender, admission_date, password_hash, account_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const st of studentsData) {
      insertStudent.run(st[0], st[1], st[2], st[3], st[4], st[5], st[6], st[7], st[8], st[9], st[10], st[11], studentHash, st[12]);
    }

    // Helper to create invoice from fee_structures for a student & semester
    const getStructures = db.prepare(`
      SELECT fs.id AS fee_structure_id, fs.fee_category_id, fc.category_name, fs.amount
      FROM fee_structures fs
      INNER JOIN fee_categories fc ON fs.fee_category_id = fc.id
      WHERE fs.department_id = ? AND fs.semester_id = ? AND fs.status = 'ACTIVE'
    `);
    const insertInvoice = db.prepare(`
      INSERT INTO student_invoices (
        invoice_number, student_id, semester_id, invoice_date, due_date, total_amount, paid_amount, remaining_balance, payment_status, notes, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'UNPAID', ?, 1)
    `);
    const insertItem = db.prepare(`
      INSERT INTO invoice_items (invoice_id, fee_category_id, fee_structure_id, description, amount)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (
        payment_uid, receipt_number, verification_code, invoice_id, student_id,
        payment_amount, previous_paid_amount, remaining_after_payment, payment_date,
        payment_method, transaction_reference, verification_status, verified_by, verified_at, recorded_by, remarks
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertAudit = db.prepare(`
      INSERT INTO payment_audit_logs (
        payment_id, invoice_id, action_type, old_status, new_status, old_amount, new_amount, actor_admin_id, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    let invSeq = 1001;
    let paySeq = 5001;

    const createInvAndMaybePay = (
      studentId: number,
      deptId: number,
      semesterId: number,
      invDate: string,
      dueDate: string,
      payPlan: Array<{ ratio: number; date: string; method: string; ref: string; verified: boolean; remarks: string }>
    ) => {
      const items = getStructures.all(deptId, semesterId) as Array<{
        fee_structure_id: number;
        fee_category_id: number;
        category_name: string;
        amount: number;
      }>;
      const total = items.reduce((acc, item) => acc + item.amount, 0);
      const invNum = `INV-${semesterId === 1 ? '2025F' : semesterId === 2 ? '2026S' : '2026F'}-${invSeq++}`;

      const info = insertInvoice.run(invNum, studentId, semesterId, invDate, dueDate, total, total, 'Standard semester tuition & academic fee invoice');
      const invoiceId = Number(info.lastInsertRowid);

      for (const item of items) {
        insertItem.run(invoiceId, item.fee_category_id, item.fee_structure_id, item.category_name, item.amount);
      }

      let runningPaid = 0;
      for (const plan of payPlan) {
        const payAmt = plan.ratio === 1 ? total - runningPaid : Math.round((total * plan.ratio) / 100) * 100;
        if (payAmt <= 0) continue;
        const prevPaid = runningPaid;
        const remAfter = plan.verified ? Math.max(0, total - (prevPaid + payAmt)) : Math.max(0, total - prevPaid);
        if (plan.verified) {
          runningPaid += payAmt;
        }
        const seq = paySeq++;
        const payUid = `PAY-2026-${seq}`;
        const rcptNum = `RCPT-BAUST-${seq}`;
        const verCode = `VRF-${crypto.createHash('sha256').update(`${payUid}-${studentId}`).digest('hex').slice(0, 8).toUpperCase()}`;
        const vStatus = plan.verified ? 'VERIFIED' : 'PENDING';

        const pInfo = insertPayment.run(
          payUid,
          rcptNum,
          verCode,
          invoiceId,
          studentId,
          payAmt,
          prevPaid,
          remAfter,
          plan.date,
          plan.method,
          plan.ref,
          vStatus,
          plan.verified ? 1 : null,
          plan.verified ? `${plan.date} 14:30:00` : null,
          plan.remarks
        );
        const paymentId = Number(pInfo.lastInsertRowid);
        insertAudit.run(
          paymentId,
          invoiceId,
          'PAYMENT_RECORDED',
          null,
          vStatus,
          0,
          payAmt,
          `Recorded ${plan.method} payment of BDT ${payAmt} (${vStatus})`
        );
      }
    };

    // Semester 1 (Fall 2025) - historical mostly PAID
    for (let sId = 1; sId <= 10; sId++) {
      const deptId = studentsData[sId - 1][4];
      createInvAndMaybePay(sId, deptId, 1, '2025-07-10', '2025-08-25', [
        {
          ratio: 1,
          date: sId % 2 === 0 ? '2025-08-12' : '2025-08-19',
          method: sId % 3 === 0 ? 'Bank Transfer' : sId % 2 === 0 ? 'bKash' : 'Cash',
          ref: `TXN-25F-${100 + sId}`,
          verified: true,
          remarks: 'Full Fall 2025 semester settlement',
        },
      ]);
    }

    // Semester 2 (Spring 2026) - mix of PAID & PARTIAL
    for (let sId = 1; sId <= 14; sId++) {
      const deptId = studentsData[sId - 1][4];
      if (sId <= 10) {
        createInvAndMaybePay(sId, deptId, 2, '2026-01-12', '2026-02-28', [
          {
            ratio: 0.5,
            date: '2026-02-05',
            method: 'bKash',
            ref: `BK-26S-${200 + sId}A`,
            verified: true,
            remarks: '1st installment before midterm',
          },
          {
            ratio: 1,
            date: '2026-04-14',
            method: sId % 2 === 0 ? 'Nagad' : 'Bank Transfer',
            ref: `NG-26S-${200 + sId}B`,
            verified: true,
            remarks: 'Final Spring 2026 clearance',
          },
        ]);
      } else {
        createInvAndMaybePay(sId, deptId, 2, '2026-01-12', '2026-02-28', [
          {
            ratio: 0.6,
            date: '2026-02-20',
            method: 'Cash',
            ref: `CSH-26S-${200 + sId}`,
            verified: true,
            remarks: 'Partial counter deposit',
          },
        ]);
      }
    }

    // Semester 3 (Fall 2026 - Current Active) - All 20 students, mix of PAID, PARTIAL, UNPAID (some overdue, some pending verification)
    for (let sId = 1; sId <= 20; sId++) {
      const deptId = studentsData[sId - 1][4];
      if (sId <= 6) {
        // PAID in full
        createInvAndMaybePay(sId, deptId, 3, '2026-07-15', '2026-09-30', [
          {
            ratio: 0.5,
            date: '2026-08-18',
            method: sId % 2 === 0 ? 'bKash' : 'Bank Transfer',
            ref: `BK-26F-${300 + sId}A`,
            verified: true,
            remarks: 'First installment payment',
          },
          {
            ratio: 1,
            date: '2026-10-22',
            method: sId % 2 === 0 ? 'Cash' : 'Nagad',
            ref: `NG-26F-${300 + sId}B`,
            verified: true,
            remarks: 'Final Fall 2026 settlement',
          },
        ]);
      } else if (sId <= 13) {
        // PARTIAL (some with an additional PENDING verification MFS payment)
        const plans = [
          {
            ratio: 0.45,
            date: '2026-09-14',
            method: sId % 2 === 0 ? 'Bank Transfer' : 'bKash',
            ref: `TR-26F-${400 + sId}A`,
            verified: true,
            remarks: 'Partial tuition deposit',
          },
        ];
        if (sId === 7 || sId === 9) {
          plans.push({
            ratio: 0.25,
            date: '2026-11-20',
            method: sId === 7 ? 'bKash' : 'Nagad',
            ref: `MFS-PEND-${400 + sId}`,
            verified: false,
            remarks: 'Submitted mobile banking reference awaiting accounts verification',
          });
        }
        createInvAndMaybePay(sId, deptId, 3, '2026-07-15', '2026-10-31', plans);
      } else if (sId <= 17) {
        // UNPAID & OVERDUE (due date before 2026-11-23)
        createInvAndMaybePay(sId, deptId, 3, '2026-07-15', '2026-10-15', []);
      } else {
        // UNPAID & UPCOMING (due date after 2026-11-23)
        createInvAndMaybePay(sId, deptId, 3, '2026-11-01', '2026-12-15', []);
      }
    }
  });

  seedTx();
}

initializeSchema();
seedDatabaseIfEmpty();
