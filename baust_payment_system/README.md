# BAUST Student Payment Management System (PHP 8+ / MySQL / XAMPP Edition)

## 1. XAMPP Installation Instructions
1. Install **XAMPP** (PHP 8.1+ & MySQL 8.0 / MariaDB 10.6).
2. Start **Apache** and **MySQL** in the XAMPP Control Panel.
3. Copy the `baust_payment_system` folder into `C:\xampp\htdocs\baust_payment_system`.
4. Open **phpMyAdmin** (`http://localhost/phpmyadmin`), create or import `database/baust_student_payment.sql`.
5. Open `http://localhost/baust_payment_system` in your browser.

## 2. Demo Login Credentials (Fictional Academic Sample Data)
- **Administrator**: `admin@baust.edu.bd` (or username `admin`) / `Admin@BAUST2026`
- **Student**: Roll `220101001` (or `tanvir.cse22@student.baust.edu.bd`) / `Student@2026`

## 3. Normalization Documentation (1NF -> 2NF -> 3NF)
- **1NF**: Atomic columns only (no comma-separated fee lists; `invoice_items` separates each fee line item).
- **2NF**: Every non-key column depends on the entire primary key (`fee_structures` uses surrogate PK `id` with unique composite constraint `(department_id, semester_id, fee_category_id, batch)`).
- **3NF**: No transitive dependencies (`students` stores `department_id` FK rather than `dept_name`/`faculty_name`; `student_invoices` references `student_id` & `semester_id` rather than duplicating department or semester names).

## 4. Relational Schema & ER Relationships
- `departments (1) ---> (N) students`
- `departments (1) ---> (N) fee_structures`
- `semesters (1) ---> (N) fee_structures`
- `fee_categories (1) ---> (N) fee_structures`
- `students (1) ---> (N) student_invoices`
- `semesters (1) ---> (N) student_invoices`
- `student_invoices (1) ---> (N) invoice_items`
- `student_invoices (1) ---> (N) payments`
- `payments (1) ---> (N) payment_audit_logs`
