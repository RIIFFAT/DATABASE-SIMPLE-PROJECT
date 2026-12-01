-- ============================================================================
-- BAUST STUDENT PAYMENT MANAGEMENT SYSTEM
-- Database: baust_student_payment (MySQL 8.0+ / MariaDB 10.6+)
-- Normalization: 1NF, 2NF, 3NF Compliant
-- ============================================================================

DROP DATABASE IF EXISTS baust_student_payment;
CREATE DATABASE baust_student_payment
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE baust_student_payment;

-- ----------------------------------------------------------------------------
-- 1. ADMINS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE admins (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_title VARCHAR(80) NOT NULL DEFAULT 'Accounts Administrator',
  phone VARCHAR(25) NULL,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. DEPARTMENTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  dept_code VARCHAR(15) NOT NULL UNIQUE,
  dept_name VARCHAR(120) NOT NULL UNIQUE,
  faculty_name VARCHAR(150) NOT NULL,
  head_name VARCHAR(120) NULL,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. SEMESTERS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE semesters (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  semester_code VARCHAR(25) NOT NULL UNIQUE,
  semester_name VARCHAR(60) NOT NULL,
  academic_year SMALLINT UNSIGNED NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_semester_year (semester_name, academic_year)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 4. STUDENTS TABLE (References departments via FK)
-- ----------------------------------------------------------------------------
CREATE TABLE students (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  student_uid VARCHAR(30) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  roll_number VARCHAR(30) NOT NULL UNIQUE,
  registration_no VARCHAR(40) NOT NULL UNIQUE,
  department_id INT UNSIGNED NOT NULL,
  program VARCHAR(100) NOT NULL,
  batch VARCHAR(30) NOT NULL,
  session_year VARCHAR(20) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  phone VARCHAR(25) NOT NULL,
  gender ENUM('Male', 'Female', 'Other') NOT NULL,
  admission_date DATE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  account_status ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  failed_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_students_dept (department_id),
  INDEX idx_students_batch (batch),
  CONSTRAINT fk_students_department
    FOREIGN KEY (department_id) REFERENCES departments(id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 5. FEE CATEGORIES TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE fee_categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  category_code VARCHAR(20) NOT NULL UNIQUE,
  category_name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  is_mandatory TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. FEE STRUCTURES TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE fee_structures (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id INT UNSIGNED NOT NULL,
  semester_id INT UNSIGNED NOT NULL,
  fee_category_id INT UNSIGNED NOT NULL,
  program VARCHAR(100) NOT NULL,
  batch VARCHAR(30) NOT NULL DEFAULT 'ALL',
  amount DECIMAL(12,2) NOT NULL CHECK (amount >= 0),
  effective_from DATE NOT NULL,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fee_structure (department_id, semester_id, fee_category_id, batch),
  INDEX idx_fs_semester (semester_id),
  CONSTRAINT fk_fs_department FOREIGN KEY (department_id) REFERENCES departments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_fs_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_fs_category FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 7. STUDENT INVOICES TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE student_invoices (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  student_id INT UNSIGNED NOT NULL,
  semester_id INT UNSIGNED NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NOT NULL,
  total_amount DECIMAL(12,2) NOT NULL CHECK (total_amount > 0),
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
  remaining_balance DECIMAL(12,2) NOT NULL CHECK (remaining_balance >= 0),
  payment_status ENUM('UNPAID', 'PARTIAL', 'PAID') NOT NULL DEFAULT 'UNPAID',
  notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_semester_invoice (student_id, semester_id),
  INDEX idx_inv_status (payment_status),
  INDEX idx_inv_due_date (due_date),
  CONSTRAINT fk_inv_student FOREIGN KEY (student_id) REFERENCES students(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_inv_semester FOREIGN KEY (semester_id) REFERENCES semesters(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_inv_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 8. INVOICE ITEMS TABLE (Immutable Historical Fee Snapshot)
-- ----------------------------------------------------------------------------
CREATE TABLE invoice_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id INT UNSIGNED NOT NULL,
  fee_category_id INT UNSIGNED NOT NULL,
  fee_structure_id INT UNSIGNED NULL,
  description VARCHAR(150) NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount >= 0),
  INDEX idx_ii_invoice (invoice_id),
  CONSTRAINT fk_ii_invoice FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_ii_category FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_ii_structure FOREIGN KEY (fee_structure_id) REFERENCES fee_structures(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 9. PAYMENTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_uid VARCHAR(40) NOT NULL UNIQUE,
  receipt_number VARCHAR(40) NOT NULL UNIQUE,
  verification_code VARCHAR(32) NOT NULL UNIQUE,
  invoice_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  payment_amount DECIMAL(12,2) NOT NULL CHECK (payment_amount > 0),
  previous_paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  remaining_after_payment DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_date DATE NOT NULL,
  payment_method ENUM('Cash', 'Bank Transfer', 'bKash', 'Nagad', 'Other MFS') NOT NULL,
  transaction_reference VARCHAR(80) NULL UNIQUE,
  verification_status ENUM('VERIFIED', 'PENDING', 'REJECTED') NOT NULL DEFAULT 'VERIFIED',
  verified_by INT UNSIGNED NULL,
  verified_at DATETIME NULL,
  recorded_by INT UNSIGNED NULL,
  remarks VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_pay_invoice (invoice_id),
  INDEX idx_pay_student (student_id),
  INDEX idx_pay_date (payment_date),
  INDEX idx_pay_method (payment_method),
  CONSTRAINT fk_pay_invoice FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pay_student FOREIGN KEY (student_id) REFERENCES students(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pay_verified_by FOREIGN KEY (verified_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_pay_recorded_by FOREIGN KEY (recorded_by) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 10. PAYMENT AUDIT LOGS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE payment_audit_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_id INT UNSIGNED NOT NULL,
  invoice_id INT UNSIGNED NOT NULL,
  action_type VARCHAR(50) NOT NULL,
  old_status VARCHAR(30) NULL,
  new_status VARCHAR(30) NULL,
  old_amount DECIMAL(12,2) NULL,
  new_amount DECIMAL(12,2) NULL,
  actor_admin_id INT UNSIGNED NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_payment (payment_id),
  CONSTRAINT fk_audit_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_audit_invoice FOREIGN KEY (invoice_id) REFERENCES student_invoices(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_audit_admin FOREIGN KEY (actor_admin_id) REFERENCES admins(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ============================================================================
-- VIEWS
-- ============================================================================
CREATE VIEW v_invoice_summary AS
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
  GREATEST(0, si.total_amount - COALESCE(SUM(CASE WHEN p.verification_status = 'VERIFIED' THEN p.payment_amount ELSE 0 END), 0)) AS computed_due_amount,
  si.payment_status,
  IF(si.payment_status <> 'PAID' AND si.due_date < CURDATE(), 1, 0) AS is_overdue
FROM student_invoices si
INNER JOIN students s ON si.student_id = s.id
INNER JOIN departments d ON s.department_id = d.id
INNER JOIN semesters sem ON si.semester_id = sem.id
LEFT JOIN payments p ON si.id = p.invoice_id
GROUP BY si.id;

CREATE VIEW v_student_outstanding_dues AS
SELECT * FROM v_invoice_summary WHERE computed_due_amount > 0;

CREATE VIEW v_department_collection_summary AS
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

-- ============================================================================
-- TRIGGERS
-- ============================================================================
DELIMITER //

CREATE TRIGGER trg_payments_after_insert
AFTER INSERT ON payments
FOR EACH ROW
BEGIN
  DECLARE v_verified_total DECIMAL(12,2) DEFAULT 0.00;
  DECLARE v_invoice_total DECIMAL(12,2) DEFAULT 0.00;

  SELECT COALESCE(SUM(payment_amount), 0.00) INTO v_verified_total
  FROM payments
  WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED';

  SELECT total_amount INTO v_invoice_total
  FROM student_invoices WHERE id = NEW.invoice_id;

  UPDATE student_invoices
  SET
    paid_amount = v_verified_total,
    remaining_balance = GREATEST(0.00, v_invoice_total - v_verified_total),
    payment_status = CASE
      WHEN v_verified_total >= v_invoice_total THEN 'PAID'
      WHEN v_verified_total > 0 THEN 'PARTIAL'
      ELSE 'UNPAID'
    END
  WHERE id = NEW.invoice_id;
END//

CREATE TRIGGER trg_payments_after_update
AFTER UPDATE ON payments
FOR EACH ROW
BEGIN
  DECLARE v_verified_total DECIMAL(12,2) DEFAULT 0.00;
  DECLARE v_invoice_total DECIMAL(12,2) DEFAULT 0.00;

  SELECT COALESCE(SUM(payment_amount), 0.00) INTO v_verified_total
  FROM payments
  WHERE invoice_id = NEW.invoice_id AND verification_status = 'VERIFIED';

  SELECT total_amount INTO v_invoice_total
  FROM student_invoices WHERE id = NEW.invoice_id;

  UPDATE student_invoices
  SET
    paid_amount = v_verified_total,
    remaining_balance = GREATEST(0.00, v_invoice_total - v_verified_total),
    payment_status = CASE
      WHEN v_verified_total >= v_invoice_total THEN 'PAID'
      WHEN v_verified_total > 0 THEN 'PARTIAL'
      ELSE 'UNPAID'
    END
  WHERE id = NEW.invoice_id;
END//

CREATE TRIGGER trg_payments_before_delete
BEFORE DELETE ON payments
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Historical payment records cannot be deleted.';
END//

-- ============================================================================
-- STORED PROCEDURES (Transaction-safe payment processing & verification)
-- ============================================================================
CREATE PROCEDURE sp_record_student_payment(
  IN p_invoice_id INT UNSIGNED,
  IN p_amount DECIMAL(12,2),
  IN p_method VARCHAR(30),
  IN p_tx_ref VARCHAR(80),
  IN p_payment_date DATE,
  IN p_verified TINYINT(1),
  IN p_admin_id INT UNSIGNED,
  IN p_remarks VARCHAR(255)
)
BEGIN
  DECLARE v_student_id INT UNSIGNED;
  DECLARE v_total DECIMAL(12,2);
  DECLARE v_paid DECIMAL(12,2);
  DECLARE v_remaining DECIMAL(12,2);
  DECLARE v_pay_uid VARCHAR(40);
  DECLARE v_rcpt_num VARCHAR(40);
  DECLARE v_ver_code VARCHAR(32);
  DECLARE v_ver_status VARCHAR(20);
  DECLARE v_new_pay_id INT UNSIGNED;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  SELECT student_id, total_amount, paid_amount, remaining_balance
  INTO v_student_id, v_total, v_paid, v_remaining
  FROM student_invoices
  WHERE id = p_invoice_id
  FOR UPDATE;

  IF p_amount <= 0 OR p_amount > v_remaining THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Payment amount must be positive and cannot exceed remaining balance.';
  END IF;

  SET v_pay_uid = CONCAT('PAY-', DATE_FORMAT(NOW(), '%Y%m%d'), '-', LPAD(FLOOR(RAND() * 99999), 5, '0'));
  SET v_rcpt_num = CONCAT('RCPT-BAUST-', LPAD(FLOOR(RAND() * 999999), 6, '0'));
  SET v_ver_code = UPPER(SUBSTRING(SHA2(CONCAT(v_pay_uid, UUID()), 256), 1, 10));
  SET v_ver_status = IF(p_method = 'Cash' OR p_verified = 1, 'VERIFIED', 'PENDING');

  INSERT INTO payments (
    payment_uid, receipt_number, verification_code, invoice_id, student_id,
    payment_amount, previous_paid_amount, remaining_after_payment, payment_date,
    payment_method, transaction_reference, verification_status, verified_by, verified_at, recorded_by, remarks
  ) VALUES (
    v_pay_uid, v_rcpt_num, v_ver_code, p_invoice_id, v_student_id,
    p_amount, v_paid, IF(v_ver_status = 'VERIFIED', GREATEST(0, v_remaining - p_amount), v_remaining),
    p_payment_date, p_method, NULLIF(p_tx_ref, ''), v_ver_status,
    IF(v_ver_status = 'VERIFIED', p_admin_id, NULL),
    IF(v_ver_status = 'VERIFIED', NOW(), NULL),
    p_admin_id, p_remarks
  );

  SET v_new_pay_id = LAST_INSERT_ID();

  INSERT INTO payment_audit_logs (
    payment_id, invoice_id, action_type, old_status, new_status, old_amount, new_amount, actor_admin_id, details
  ) VALUES (
    v_new_pay_id, p_invoice_id, 'PAYMENT_RECORDED', NULL, v_ver_status, 0.00, p_amount, p_admin_id,
    CONCAT('Recorded ', p_method, ' payment of ', p_amount)
  );

  COMMIT;
END//

DELIMITER ;

-- ============================================================================
-- SAMPLE SEED DATA (Passwords hashed with PHP password_hash BCRYPT)
-- Demo Admin: admin@baust.edu.bd / Admin@BAUST2026
-- Demo Student: 220101001 / Student@2026
-- ============================================================================
INSERT INTO admins (username, full_name, email, password_hash, role_title, phone) VALUES
('admin', 'Md. Rafiqul Islam', 'admin@baust.edu.bd', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Chief Accounts Officer', '+8801711-000101'),
('accounts', 'Farhana Yasmin', 'accounts@baust.edu.bd', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Senior Finance Officer', '+8801711-000102');

INSERT INTO departments (dept_code, dept_name, faculty_name, head_name) VALUES
('CSE', 'Computer Science & Engineering', 'Faculty of Electrical & Computer Engineering', 'Prof. Dr. Tariqul Alam'),
('EEE', 'Electrical & Electronic Engineering', 'Faculty of Electrical & Computer Engineering', 'Prof. Dr. Kamrul Hasan'),
('CE', 'Civil Engineering', 'Faculty of Civil & Environmental Engineering', 'Prof. Dr. Anisur Rahman'),
('ME', 'Mechanical Engineering', 'Faculty of Mechanical Engineering', 'Prof. Dr. Shafiqul Islam'),
('BBA', 'Business Administration', 'Faculty of Business Studies', 'Dr. Nusrat Jahan');

INSERT INTO semesters (semester_code, semester_name, academic_year, start_date, end_date, is_active) VALUES
('FALL-2025', 'Fall 2025', 2025, '2025-07-01', '2025-12-31', 0),
('SPR-2026', 'Spring 2026', 2026, '2026-01-01', '2026-06-30', 0),
('FALL-2026', 'Fall 2026', 2026, '2026-07-01', '2026-12-31', 1);

INSERT INTO fee_categories (category_code, category_name, description, is_mandatory) VALUES
('ADM', 'Admission Fee', 'One-time enrollment & admission processing fee', 0),
('TUI', 'Tuition Fee', 'Semester credit-hour tuition charge', 1),
('SEM', 'Semester Fee', 'Semester establishment & academic service fee', 1),
('EXM', 'Examination Fee', 'Midterm and semester final examination fee', 1),
('LAB', 'Laboratory Fee', 'Engineering & computing lab consumables fee', 1),
('LIB', 'Library Fee', 'Central library and digital archive access', 1),
('REG', 'Registration Fee', 'Course registration and transcript fee', 1),
('OTH', 'Other Academic Fees', 'Medical, sports, ID card & student welfare fund', 1);

INSERT INTO fee_structures (department_id, semester_id, fee_category_id, program, batch, amount, effective_from) VALUES
(1, 3, 2, 'B.Sc. in CSE', 'ALL', 40000.00, '2026-07-01'),
(1, 3, 3, 'B.Sc. in CSE', 'ALL', 5000.00, '2026-07-01'),
(1, 3, 4, 'B.Sc. in CSE', 'ALL', 2500.00, '2026-07-01'),
(1, 3, 5, 'B.Sc. in CSE', 'ALL', 4500.00, '2026-07-01'),
(1, 3, 6, 'B.Sc. in CSE', 'ALL', 1000.00, '2026-07-01'),
(1, 3, 7, 'B.Sc. in CSE', 'ALL', 1500.00, '2026-07-01'),
(1, 3, 8, 'B.Sc. in CSE', 'ALL', 1200.00, '2026-07-01'),
(2, 3, 2, 'B.Sc. in EEE', 'ALL', 38500.00, '2026-07-01'),
(2, 3, 3, 'B.Sc. in EEE', 'ALL', 5000.00, '2026-07-01'),
(3, 3, 2, 'B.Sc. in CE', 'ALL', 37000.00, '2026-07-01'),
(4, 3, 2, 'B.Sc. in ME', 'ALL', 38000.00, '2026-07-01'),
(5, 3, 2, 'BBA', 'ALL', 31500.00, '2026-07-01');

INSERT INTO students (student_uid, full_name, roll_number, registration_no, department_id, program, batch, session_year, email, phone, gender, admission_date, password_hash, account_status) VALUES
('BAUST-STU-001', 'Tanvir Ahmed Chowdhury', '220101001', 'REG-22-CSE-001', 1, 'B.Sc. in CSE', '16th Batch', '2022-23', 'tanvir.cse22@student.baust.edu.bd', '+8801712-401001', 'Male', '2022-07-15', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-002', 'Nusrat Jahan Mim', '220101002', 'REG-22-CSE-002', 1, 'B.Sc. in CSE', '16th Batch', '2022-23', 'nusrat.cse22@student.baust.edu.bd', '+8801712-401002', 'Female', '2022-07-15', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-003', 'Mahmudul Hasan Sakib', '230101014', 'REG-23-CSE-014', 1, 'B.Sc. in CSE', '17th Batch', '2023-24', 'sakib.cse23@student.baust.edu.bd', '+8801712-401003', 'Male', '2023-07-10', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-004', 'Tasnim Tabassum Orpa', '240101008', 'REG-24-CSE-008', 1, 'B.Sc. in CSE', '18th Batch', '2024-25', 'orpa.cse24@student.baust.edu.bd', '+8801712-401004', 'Female', '2024-07-12', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-005', 'Sadia Afrin Raisa', '220201005', 'REG-22-EEE-005', 2, 'B.Sc. in EEE', '16th Batch', '2022-23', 'raisa.eee22@student.baust.edu.bd', '+8801813-402005', 'Female', '2022-07-16', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-006', 'Mehedi Hasan Nabil', '230201019', 'REG-23-EEE-019', 2, 'B.Sc. in EEE', '17th Batch', '2023-24', 'nabil.eee23@student.baust.edu.bd', '+8801813-402006', 'Male', '2023-07-11', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-007', 'Ashfaqur Rahman', '230201022', 'REG-23-EEE-022', 2, 'B.Sc. in EEE', '17th Batch', '2023-24', 'ashfaq.eee23@student.baust.edu.bd', '+8801813-402007', 'Male', '2023-07-11', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-008', 'Maliha Rahman Khan', '240201003', 'REG-24-EEE-003', 2, 'B.Sc. in EEE', '18th Batch', '2024-25', 'maliha.eee24@student.baust.edu.bd', '+8801813-402008', 'Female', '2024-07-12', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-009', 'Rakibul Islam Rakib', '220301011', 'REG-22-CE-011', 3, 'B.Sc. in CE', '16th Batch', '2022-23', 'rakib.ce22@student.baust.edu.bd', '+8801914-403009', 'Male', '2022-07-17', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-010', 'Fariha Sultana Tonni', '230301007', 'REG-23-CE-007', 3, 'B.Sc. in CE', '17th Batch', '2023-24', 'tonni.ce23@student.baust.edu.bd', '+8801914-403010', 'Female', '2023-07-12', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-011', 'Sabbir Hossain Emon', '240301015', 'REG-24-CE-015', 3, 'B.Sc. in CE', '18th Batch', '2024-25', 'emon.ce24@student.baust.edu.bd', '+8801914-403011', 'Male', '2024-07-14', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-012', 'Nafis Iqbal Chowdhury', '220301029', 'REG-22-CE-029', 3, 'B.Sc. in CE', '16th Batch', '2022-23', 'nafis.ce22@student.baust.edu.bd', '+8801914-403012', 'Male', '2022-07-18', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'INACTIVE'),
('BAUST-STU-013', 'Tariqul Islam Tarek', '220401004', 'REG-22-ME-004', 4, 'B.Sc. in ME', '16th Batch', '2022-23', 'tarek.me22@student.baust.edu.bd', '+8801615-404013', 'Male', '2022-07-19', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-014', 'Jannatul Ferdous Liza', '230401012', 'REG-23-ME-012', 4, 'B.Sc. in ME', '17th Batch', '2023-24', 'liza.me23@student.baust.edu.bd', '+8801615-404014', 'Female', '2023-07-13', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-015', 'Ariful Islam Limon', '240401006', 'REG-24-ME-006', 4, 'B.Sc. in ME', '18th Batch', '2024-25', 'limon.me24@student.baust.edu.bd', '+8801615-404015', 'Male', '2024-07-15', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-016', 'Shadman Sakib Rafi', '240401019', 'REG-24-ME-019', 4, 'B.Sc. in ME', '18th Batch', '2024-25', 'rafi.me24@student.baust.edu.bd', '+8801615-404016', 'Male', '2024-07-15', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-017', 'Samira Akter Bristy', '220501002', 'REG-22-BBA-002', 5, 'BBA', '16th Batch', '2022-23', 'bristy.bba22@student.baust.edu.bd', '+8801516-405017', 'Female', '2022-07-20', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-018', 'Imran Hossain Pavel', '230501009', 'REG-23-BBA-009', 5, 'BBA', '17th Batch', '2023-24', 'pavel.bba23@student.baust.edu.bd', '+8801516-405018', 'Male', '2023-07-14', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-019', 'Lamia Islam Prova', '240501004', 'REG-24-BBA-004', 5, 'BBA', '18th Batch', '2024-25', 'prova.bba24@student.baust.edu.bd', '+8801516-405019', 'Female', '2024-07-16', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE'),
('BAUST-STU-020', 'Zayed Bin Karim', '240501018', 'REG-24-BBA-018', 5, 'BBA', '18th Batch', '2024-25', 'zayed.bba24@student.baust.edu.bd', '+8801516-405020', 'Male', '2024-07-16', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'ACTIVE');

INSERT INTO student_invoices (invoice_number, student_id, semester_id, invoice_date, due_date, total_amount, paid_amount, remaining_balance, payment_status, created_by) VALUES
('INV-2026F-1001', 1, 3, '2026-07-15', '2026-09-30', 55700.00, 0.00, 55700.00, 'UNPAID', 1),
('INV-2026F-1002', 2, 3, '2026-07-15', '2026-09-30', 55700.00, 0.00, 55700.00, 'UNPAID', 1),
('INV-2026F-1003', 3, 3, '2026-07-15', '2026-10-31', 55700.00, 0.00, 55700.00, 'UNPAID', 1),
('INV-2026F-1004', 5, 3, '2026-07-15', '2026-10-31', 53900.00, 0.00, 53900.00, 'UNPAID', 1),
('INV-2026F-1005', 14, 3, '2026-07-15', '2026-10-15', 53200.00, 0.00, 53200.00, 'UNPAID', 1),
('INV-2026F-1006', 18, 3, '2026-11-01', '2026-12-15', 44200.00, 0.00, 44200.00, 'UNPAID', 1);

INSERT INTO invoice_items (invoice_id, fee_category_id, fee_structure_id, description, amount) VALUES
(1, 2, 1, 'Tuition Fee', 40000.00),
(1, 3, 2, 'Semester Fee', 5000.00),
(1, 4, 3, 'Examination Fee', 2500.00),
(1, 5, 4, 'Laboratory Fee', 4500.00),
(1, 6, 5, 'Library Fee', 1000.00),
(1, 7, 6, 'Registration Fee', 1500.00),
(1, 8, 7, 'Other Academic Fees', 1200.00);

-- Execute Stored Procedure for Full & Partial Payments (Triggers auto-update invoice status!)
CALL sp_record_student_payment(1, 55700.00, 'Bank Transfer', 'TXN-SONALI-9901', '2026-08-20', 1, 1, 'Full semester settlement');
CALL sp_record_student_payment(2, 30000.00, 'bKash', 'BK-88123401', '2026-09-05', 1, 1, '1st installment');
CALL sp_record_student_payment(2, 25700.00, 'Nagad', 'NG-88123499', '2026-10-15', 1, 1, 'Final installment');
CALL sp_record_student_payment(3, 25000.00, 'Cash', 'CSH-2026-0041', '2026-09-12', 1, 1, 'Partial counter payment');
CALL sp_record_student_payment(4, 20000.00, 'bKash', 'BK-PEND-7741', '2026-11-18', 0, 1, 'Online reference pending accounts verification');
