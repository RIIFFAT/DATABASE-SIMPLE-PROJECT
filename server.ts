import 'dotenv/config';
import express from 'express';
import type { CookieOptions, Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { db, hashPassword, verifyPassword } from './src/db/database.ts';
import { checkSupabaseStatus } from './src/db/supabaseClient.ts';
import { bootstrapSupabaseOnStartup, mirrorTablesToSupabase, syncLocalDatabaseToSupabase } from './src/db/supabaseSync.ts';

interface SessionRecord {
  sessionId: string;
  userId: number;
  role: 'admin' | 'student';
  fullName: string;
  csrfToken: string;
  expiresAt: number;
}

interface AuthedRequest extends Request {
  session?: SessionRecord;
}

const SESSION_COOKIE_NAME = 'baust_sid';

db.exec(`
  CREATE TABLE IF NOT EXISTS app_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS app_sessions (
    session_id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'student')),
    full_name TEXT NOT NULL,
    csrf_token TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  DELETE FROM app_sessions WHERE expires_at <= ${Date.now()};
`);

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const existing = db.prepare('SELECT value FROM app_secrets WHERE key = ?').get('session_secret') as { value: string } | undefined;
  if (existing?.value) {
    return existing.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT OR IGNORE INTO app_secrets (key, value) VALUES (?, ?)').run('session_secret', generated);
  const row = db.prepare('SELECT value FROM app_secrets WHERE key = ?').get('session_secret') as { value: string };
  return row.value;
}

const SESSION_SECRET = getSessionSecret();

function signToken(sessionId: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(raw: string | undefined): string | null {
  if (!raw || !raw.includes('.')) return null;
  const idx = raw.lastIndexOf('.');
  const sid = raw.slice(0, idx);
  const sig = raw.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return null;
  return crypto.timingSafeEqual(sigBuf, expBuf) ? sid : null;
}

function getSessionCookieOptions(req: Request): CookieOptions & { partitioned?: boolean } {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps ? true : undefined,
    path: '/',
    maxAge: 1000 * 60 * 60 * 8,
  };
}

function createSession(req: Request, res: Response, userId: number, role: 'admin' | 'student', fullName: string): SessionRecord & { signedToken: string } {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + 1000 * 60 * 60 * 8;
  const record: SessionRecord = {
    sessionId,
    userId,
    role,
    fullName,
    csrfToken,
    expiresAt,
  };
  db.prepare(`
    INSERT INTO app_sessions (session_id, user_id, role, full_name, csrf_token, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(sessionId, userId, role, fullName, csrfToken, expiresAt);

  const signedToken = signToken(sessionId);
  res.cookie(SESSION_COOKIE_NAME, signedToken, getSessionCookieOptions(req));
  return { ...record, signedToken };
}

function lookupValidSession(sessionId: string): SessionRecord | null {
  const row = db.prepare(`
    SELECT session_id, user_id, role, full_name, csrf_token, expires_at
    FROM app_sessions
    WHERE session_id = ?
  `).get(sessionId) as {
    session_id: string;
    user_id: number;
    role: 'admin' | 'student';
    full_name: string;
    csrf_token: string;
    expires_at: number;
  } | undefined;

  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare('DELETE FROM app_sessions WHERE session_id = ?').run(sessionId);
    return null;
  }
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    role: row.role,
    fullName: row.full_name,
    csrfToken: row.csrf_token,
    expiresAt: row.expires_at,
  };
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const cookieRaw = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerRaw = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  const sidFromCookie = verifySignedToken(cookieRaw);
  const sidFromBearer = verifySignedToken(bearerRaw);

  if (sidFromCookie) {
    const rec = lookupValidSession(sidFromCookie);
    if (rec) {
      req.session = rec;
      next();
      return;
    }
  }
  if (sidFromBearer) {
    const rec = lookupValidSession(sidFromBearer);
    if (rec) {
      req.session = rec;
      next();
      return;
    }
  }
  next();
}

function requireRole(role: 'admin' | 'student') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.session.role !== role) {
      res.status(403).json({ error: 'Access denied for your role.' });
      return;
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const headerCsrf = req.headers['x-csrf-token'];
      if (!headerCsrf || headerCsrf !== req.session.csrfToken) {
        res.status(403).json({ error: 'Invalid CSRF token.' });
        return;
      }
    }
    next();
  };
}

function requireAnyAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

function isFutureIso(iso: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() > Date.now();
}

async function startServer(): Promise<void> {
  await bootstrapSupabaseOnStartup();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(attachSession);

  // =========================================================================
  // AUTHENTICATION ENDPOINTS
  // =========================================================================
  app.post('/api/auth/login', (req: AuthedRequest, res: Response) => {
    const { role, identifier, password } = req.body as {
      role?: string;
      identifier?: string;
      password?: string;
    };

    const cleanId = (identifier || '').trim();
    const cleanPass = password || '';
    if (!cleanId || !cleanPass) {
      res.status(400).json({ error: 'Identifier and password are required.' });
      return;
    }

    if (role === 'admin') {
      const admin = db.prepare(`
        SELECT * FROM admins WHERE (username = ? OR lower(email) = lower(?)) LIMIT 1
      `).get(cleanId, cleanId) as Record<string, unknown> | undefined;

      if (!admin) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
      if (admin.status !== 'ACTIVE') {
        res.status(403).json({ error: 'Administrator account is inactive.' });
        return;
      }
      if (isFutureIso(admin.locked_until as string | null)) {
        res.status(429).json({ error: 'Account temporarily locked after repeated failed login attempts. Try again in 15 minutes.' });
        return;
      }
      if (!verifyPassword(cleanPass, String(admin.password_hash))) {
        const nextAttempts = Number(admin.failed_attempts || 0) + 1;
        const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
        db.prepare('UPDATE admins SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(nextAttempts, lockedUntil, admin.id);
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      db.prepare("UPDATE admins SET failed_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?").run(admin.id);
      const sess = createSession(req, res, Number(admin.id), 'admin', String(admin.full_name));
      res.json({
        user: {
          id: admin.id,
          role: 'admin',
          username: admin.username,
          full_name: admin.full_name,
          email: admin.email,
          role_title: admin.role_title,
        },
        csrfToken: sess.csrfToken,
        sessionToken: sess.signedToken,
      });
      return;
    }

    // Student Login
    const student = db.prepare(`
      SELECT s.*, d.dept_code, d.dept_name
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE (s.roll_number = ? OR lower(s.email) = lower(?) OR s.student_uid = ?)
      LIMIT 1
    `).get(cleanId, cleanId, cleanId) as Record<string, unknown> | undefined;

    if (!student) {
      res.status(401).json({ error: 'Invalid student roll number or password.' });
      return;
    }
    if (student.account_status !== 'ACTIVE') {
      res.status(403).json({ error: `Student account is ${String(student.account_status).toLowerCase()}. Please contact the Accounts Office.` });
      return;
    }
    if (isFutureIso(student.locked_until as string | null)) {
      res.status(429).json({ error: 'Account temporarily locked after repeated failed login attempts. Try again in 15 minutes.' });
      return;
    }
    if (!verifyPassword(cleanPass, String(student.password_hash))) {
      const nextAttempts = Number(student.failed_attempts || 0) + 1;
      const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null;
      db.prepare('UPDATE students SET failed_attempts = ?, locked_until = ? WHERE id = ?').run(nextAttempts, lockedUntil, student.id);
      res.status(401).json({ error: 'Invalid student roll number or password.' });
      return;
    }

    db.prepare("UPDATE students SET failed_attempts = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?").run(student.id);
    const sess = createSession(req, res, Number(student.id), 'student', String(student.full_name));
    res.json({
      user: {
        id: student.id,
        role: 'student',
        student_uid: student.student_uid,
        roll_number: student.roll_number,
        full_name: student.full_name,
        email: student.email,
        dept_code: student.dept_code,
        dept_name: student.dept_name,
        program: student.program,
        batch: student.batch,
      },
      csrfToken: sess.csrfToken,
      sessionToken: sess.signedToken,
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
    if (req.session) {
      db.prepare('DELETE FROM app_sessions WHERE session_id = ?').run(req.session.sessionId);
    }
    const opts = getSessionCookieOptions(req);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/', secure: opts.secure, sameSite: opts.sameSite, partitioned: opts.partitioned } as CookieOptions);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    if (!req.session) {
      res.json({ user: null, csrfToken: null, sessionToken: null });
      return;
    }
    const signedToken = signToken(req.session.sessionId);
    if (req.session.role === 'admin') {
      const admin = db.prepare('SELECT id, username, full_name, email, role_title, phone, status, last_login_at FROM admins WHERE id = ?').get(req.session.userId) as Record<string, unknown> | undefined;
      if (!admin || admin.status !== 'ACTIVE') {
        res.json({ user: null, csrfToken: null, sessionToken: null });
        return;
      }
      res.json({ user: { ...admin, role: 'admin' }, csrfToken: req.session.csrfToken, sessionToken: signedToken });
      return;
    }
    const student = db.prepare(`
      SELECT s.id, s.student_uid, s.full_name, s.roll_number, s.registration_no, s.department_id,
             d.dept_code, d.dept_name, s.program, s.batch, s.session_year, s.email, s.phone,
             s.gender, s.admission_date, s.account_status, s.last_login_at
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE s.id = ?
    `).get(req.session.userId) as Record<string, unknown> | undefined;
    if (!student || student.account_status !== 'ACTIVE') {
      res.json({ user: null, csrfToken: null, sessionToken: null });
      return;
    }
    res.json({ user: { ...student, role: 'student' }, csrfToken: req.session.csrfToken, sessionToken: signedToken });
  });

  // =========================================================================
  // ADMIN DASHBOARD (100% Dynamic SQL Queries)
  // =========================================================================
  app.get('/api/admin/dashboard', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
    const kpis = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM students WHERE account_status = 'ACTIVE') AS total_students,
        (SELECT COUNT(*) FROM students) AS all_students,
        (SELECT COALESCE(SUM(payment_amount), 0) FROM payments WHERE verification_status = 'VERIFIED') AS total_collection,
        (SELECT COALESCE(SUM(remaining_balance), 0) FROM student_invoices) AS total_dues,
        (SELECT COUNT(*) FROM student_invoices WHERE payment_status = 'PAID') AS paid_invoices,
        (SELECT COUNT(*) FROM student_invoices WHERE payment_status = 'PARTIAL') AS partial_invoices,
        (SELECT COUNT(*) FROM student_invoices WHERE payment_status = 'UNPAID') AS unpaid_invoices,
        (SELECT COUNT(*) FROM payments WHERE verification_status = 'PENDING') AS pending_verifications
    `).get();

    const monthlyCollection = db.prepare(`
      SELECT strftime('%Y-%m', payment_date) AS month_key,
             SUM(payment_amount) AS total_amount,
             COUNT(*) AS tx_count
      FROM payments
      WHERE verification_status = 'VERIFIED'
      GROUP BY month_key
      ORDER BY month_key ASC
      LIMIT 12
    `).all();

    const semesterCollection = db.prepare(`
      SELECT sem.semester_name, sem.semester_code,
             COALESCE(SUM(si.total_amount), 0) AS total_billed,
             COALESCE(SUM(si.paid_amount), 0) AS total_collected,
             COALESCE(SUM(si.remaining_balance), 0) AS total_due
      FROM semesters sem
      LEFT JOIN student_invoices si ON sem.id = si.semester_id
      GROUP BY sem.id
      ORDER BY sem.academic_year ASC, sem.id ASC
    `).all();

    const departmentDistribution = db.prepare(`
      SELECT d.dept_code, d.dept_name,
             COUNT(s.id) AS student_count,
             COALESCE(SUM(CASE WHEN s.account_status = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS active_count
      FROM departments d
      LEFT JOIN students s ON d.id = s.department_id
      GROUP BY d.id
      ORDER BY student_count DESC
    `).all();

    const recentTransactions = db.prepare(`
      SELECT p.id, p.payment_uid, p.receipt_number, p.payment_amount, p.payment_method,
             p.payment_date, p.verification_status, p.transaction_reference,
             s.full_name AS student_name, s.roll_number, d.dept_code, si.invoice_number
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      ORDER BY p.id DESC
      LIMIT 8
    `).all();

    const recentRegistrations = db.prepare(`
      SELECT s.id, s.student_uid, s.full_name, s.roll_number, s.batch, s.admission_date, s.account_status, d.dept_code
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      ORDER BY s.id DESC
      LIMIT 6
    `).all();

    const topOutstanding = db.prepare(`
      SELECT * FROM v_student_outstanding_dues
      ORDER BY is_overdue DESC, computed_due_amount DESC
      LIMIT 8
    `).all();

    res.json({
      kpis,
      monthlyCollection,
      semesterCollection,
      departmentDistribution,
      recentTransactions,
      recentRegistrations,
      topOutstanding,
    });
  });

  // =========================================================================
  // STUDENTS CRUD
  // =========================================================================
  app.get('/api/admin/students', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim();
    const deptId = Number(req.query.department_id || 0);
    const batch = String(req.query.batch || '').trim();
    const status = String(req.query.status || '').trim();

    let sql = `
      SELECT s.id, s.student_uid, s.full_name, s.roll_number, s.registration_no, s.department_id,
             d.dept_code, d.dept_name, s.program, s.batch, s.session_year, s.email, s.phone,
             s.gender, s.admission_date, s.account_status, s.created_at,
             COALESCE((SELECT SUM(total_amount) FROM student_invoices WHERE student_id = s.id), 0) AS total_billed,
             COALESCE((SELECT SUM(paid_amount) FROM student_invoices WHERE student_id = s.id), 0) AS total_paid,
             COALESCE((SELECT SUM(remaining_balance) FROM student_invoices WHERE student_id = s.id), 0) AS total_due
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (q) {
      sql += ' AND (s.roll_number LIKE ? OR s.student_uid LIKE ? OR s.full_name LIKE ? OR s.registration_no LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    if (deptId > 0) {
      sql += ' AND s.department_id = ?';
      params.push(deptId);
    }
    if (batch) {
      sql += ' AND s.batch = ?';
      params.push(batch);
    }
    if (status) {
      sql += ' AND s.account_status = ?';
      params.push(status);
    }
    sql += ' ORDER BY s.id DESC';

    const students = db.prepare(sql).all(...params);
    res.json({ students });
  });

  app.get('/api/admin/students/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const student = db.prepare(`
      SELECT s.id, s.student_uid, s.full_name, s.roll_number, s.registration_no, s.department_id,
             d.dept_code, d.dept_name, s.program, s.batch, s.session_year, s.email, s.phone,
             s.gender, s.admission_date, s.account_status, s.last_login_at, s.created_at
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE s.id = ?
    `).get(id);

    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const invoices = db.prepare('SELECT * FROM v_invoice_summary WHERE student_id = ? ORDER BY invoice_id DESC').all(id);
    const payments = db.prepare(`
      SELECT p.*, si.invoice_number, sem.semester_name
      FROM payments p
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      WHERE p.student_id = ?
      ORDER BY p.id DESC
    `).all(id);

    res.json({ student, invoices, payments });
  });

  app.post('/api/admin/students', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as Record<string, unknown>;
    const fullName = String(b.full_name || '').trim();
    const roll = String(b.roll_number || '').trim();
    const regNo = String(b.registration_no || '').trim();
    const deptId = Number(b.department_id);
    const program = String(b.program || '').trim();
    const batch = String(b.batch || '').trim();
    const sessionYear = String(b.session_year || '').trim();
    const email = String(b.email || '').trim();
    const phone = String(b.phone || '').trim();
    const gender = String(b.gender || 'Male');
    const admissionDate = String(b.admission_date || new Date().toISOString().slice(0, 10));
    const password = String(b.password || 'Student@2026');

    if (!fullName || !roll || !regNo || !deptId || !program || !batch || !email) {
      res.status(400).json({ error: 'All required student fields must be provided.' });
      return;
    }

    const dup = db.prepare('SELECT id FROM students WHERE roll_number = ? OR registration_no = ? OR lower(email) = lower(?)').get(roll, regNo, email);
    if (dup) {
      res.status(409).json({ error: 'A student with this Roll Number, Registration Number, or Email already exists.' });
      return;
    }

    const countRow = db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number };
    const studentUid = `BAUST-STU-${String(countRow.c + 1).padStart(3, '0')}`;
    const info = db.prepare(`
      INSERT INTO students (
        student_uid, full_name, roll_number, registration_no, department_id, program,
        batch, session_year, email, phone, gender, admission_date, password_hash, account_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `).run(studentUid, fullName, roll, regNo, deptId, program, batch, sessionYear, email, phone, gender, admissionDate, hashPassword(password));

    res.status(201).json({ id: Number(info.lastInsertRowid), student_uid: studentUid });
    void mirrorTablesToSupabase(['students']);
  });

  app.put('/api/admin/students/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const b = req.body as Record<string, unknown>;
    const existing = db.prepare('SELECT id FROM students WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const roll = String(b.roll_number || '').trim();
    const regNo = String(b.registration_no || '').trim();
    const email = String(b.email || '').trim();
    const dup = db.prepare('SELECT id FROM students WHERE (roll_number = ? OR registration_no = ? OR lower(email) = lower(?)) AND id != ?').get(roll, regNo, email, id);
    if (dup) {
      res.status(409).json({ error: 'Roll Number, Registration Number, or Email conflicts with another student.' });
      return;
    }

    db.prepare(`
      UPDATE students
      SET full_name = ?, roll_number = ?, registration_no = ?, department_id = ?, program = ?,
          batch = ?, session_year = ?, email = ?, phone = ?, gender = ?, admission_date = ?, account_status = ?
      WHERE id = ?
    `).run(
      String(b.full_name || '').trim(),
      roll,
      regNo,
      Number(b.department_id),
      String(b.program || '').trim(),
      String(b.batch || '').trim(),
      String(b.session_year || '').trim(),
      email,
      String(b.phone || '').trim(),
      String(b.gender || 'Male'),
      String(b.admission_date || ''),
      String(b.account_status || 'ACTIVE'),
      id
    );
    res.json({ ok: true });
    void mirrorTablesToSupabase(['students']);
  });

  app.patch('/api/admin/students/:id/status', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const status = String((req.body as { account_status?: string }).account_status || '');
    if (!['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status)) {
      res.status(400).json({ error: 'Invalid account status.' });
      return;
    }
    db.prepare('UPDATE students SET account_status = ? WHERE id = ?').run(status, id);
    res.json({ ok: true });
    void mirrorTablesToSupabase(['students']);
  });

  // =========================================================================
  // DEPARTMENTS CRUD
  // =========================================================================
  app.get('/api/admin/departments', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
    const departments = db.prepare(`
      SELECT d.*,
             COUNT(DISTINCT s.id) AS student_count,
             COALESCE(SUM(si.total_amount), 0) AS total_billed,
             COALESCE(SUM(si.paid_amount), 0) AS total_collected
      FROM departments d
      LEFT JOIN students s ON d.id = s.department_id
      LEFT JOIN student_invoices si ON s.id = si.student_id
      GROUP BY d.id
      ORDER BY d.dept_code ASC
    `).all();
    res.json({ departments });
  });

  app.post('/api/admin/departments', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as Record<string, unknown>;
    const code = String(b.dept_code || '').trim().toUpperCase();
    const name = String(b.dept_name || '').trim();
    const faculty = String(b.faculty_name || '').trim();
    const head = String(b.head_name || '').trim();
    if (!code || !name || !faculty) {
      res.status(400).json({ error: 'Department code, name, and faculty are required.' });
      return;
    }
    try {
      const info = db.prepare('INSERT INTO departments (dept_code, dept_name, faculty_name, head_name, status) VALUES (?, ?, ?, ?, ?)').run(code, name, faculty, head, 'ACTIVE');
      res.status(201).json({ id: Number(info.lastInsertRowid) });
      void mirrorTablesToSupabase(['departments']);
    } catch {
      res.status(409).json({ error: 'Department code or name already exists.' });
    }
  });

  app.put('/api/admin/departments/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const b = req.body as Record<string, unknown>;
    try {
      db.prepare('UPDATE departments SET dept_code = ?, dept_name = ?, faculty_name = ?, head_name = ?, status = ? WHERE id = ?').run(
        String(b.dept_code || '').trim().toUpperCase(),
        String(b.dept_name || '').trim(),
        String(b.faculty_name || '').trim(),
        String(b.head_name || '').trim(),
        String(b.status || 'ACTIVE'),
        id
      );
      res.json({ ok: true });
      void mirrorTablesToSupabase(['departments']);
    } catch {
      res.status(409).json({ error: 'Department update failed due to duplicate code or name.' });
    }
  });

  // =========================================================================
  // SEMESTERS CRUD
  // =========================================================================
  app.get('/api/admin/semesters', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
    const semesters = db.prepare(`
      SELECT sem.*,
             COUNT(DISTINCT si.id) AS invoice_count,
             COALESCE(SUM(si.paid_amount), 0) AS collected_amount
      FROM semesters sem
      LEFT JOIN student_invoices si ON sem.id = si.semester_id
      GROUP BY sem.id
      ORDER BY sem.academic_year DESC, sem.id DESC
    `).all();
    res.json({ semesters });
  });

  app.post('/api/admin/semesters', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as Record<string, unknown>;
    const code = String(b.semester_code || '').trim().toUpperCase();
    const name = String(b.semester_name || '').trim();
    const year = Number(b.academic_year);
    const start = String(b.start_date || '');
    const end = String(b.end_date || '');
    const isActive = b.is_active ? 1 : 0;
    if (!code || !name || !year || !start || !end) {
      res.status(400).json({ error: 'All semester fields are required.' });
      return;
    }
    try {
      const tx = db.transaction(() => {
        if (isActive === 1) {
          db.prepare('UPDATE semesters SET is_active = 0').run();
        }
        return db.prepare('INSERT INTO semesters (semester_code, semester_name, academic_year, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?)').run(code, name, year, start, end, isActive);
      });
      const info = tx();
      res.status(201).json({ id: Number(info.lastInsertRowid) });
      void mirrorTablesToSupabase(['semesters']);
    } catch {
      res.status(409).json({ error: 'Semester code or name/year combination already exists.' });
    }
  });

  app.put('/api/admin/semesters/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const b = req.body as Record<string, unknown>;
    const isActive = b.is_active ? 1 : 0;
    const tx = db.transaction(() => {
      if (isActive === 1) {
        db.prepare('UPDATE semesters SET is_active = 0').run();
      }
      db.prepare('UPDATE semesters SET semester_code = ?, semester_name = ?, academic_year = ?, start_date = ?, end_date = ?, is_active = ? WHERE id = ?').run(
        String(b.semester_code || '').trim().toUpperCase(),
        String(b.semester_name || '').trim(),
        Number(b.academic_year),
        String(b.start_date || ''),
        String(b.end_date || ''),
        isActive,
        id
      );
    });
    tx();
    res.json({ ok: true });
    void mirrorTablesToSupabase(['semesters']);
  });

  app.patch('/api/admin/semesters/:id/active', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const isActive = (req.body as { is_active?: boolean }).is_active ? 1 : 0;
    const tx = db.transaction(() => {
      if (isActive === 1) {
        db.prepare('UPDATE semesters SET is_active = 0').run();
      }
      db.prepare('UPDATE semesters SET is_active = ? WHERE id = ?').run(isActive, id);
    });
    tx();
    res.json({ ok: true });
    void mirrorTablesToSupabase(['semesters']);
  });

  // =========================================================================
  // FEE CATEGORIES & FEE STRUCTURES
  // =========================================================================
  app.get('/api/admin/fee-categories', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
    const categories = db.prepare('SELECT * FROM fee_categories ORDER BY id ASC').all();
    res.json({ categories });
  });

  app.post('/api/admin/fee-categories', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as Record<string, unknown>;
    const code = String(b.category_code || '').trim().toUpperCase();
    const name = String(b.category_name || '').trim();
    const desc = String(b.description || '').trim();
    const isMandatory = b.is_mandatory ? 1 : 0;
    if (!code || !name) {
      res.status(400).json({ error: 'Category code and name are required.' });
      return;
    }
    try {
      const info = db.prepare('INSERT INTO fee_categories (category_code, category_name, description, is_mandatory, status) VALUES (?, ?, ?, ?, ?)').run(code, name, desc, isMandatory, 'ACTIVE');
      res.status(201).json({ id: Number(info.lastInsertRowid) });
      void mirrorTablesToSupabase(['fee_categories']);
    } catch {
      res.status(409).json({ error: 'Fee category code or name already exists.' });
    }
  });

  app.put('/api/admin/fee-categories/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const b = req.body as Record<string, unknown>;
    db.prepare('UPDATE fee_categories SET category_code = ?, category_name = ?, description = ?, is_mandatory = ?, status = ? WHERE id = ?').run(
      String(b.category_code || '').trim().toUpperCase(),
      String(b.category_name || '').trim(),
      String(b.description || '').trim(),
      b.is_mandatory ? 1 : 0,
      String(b.status || 'ACTIVE'),
      id
    );
    res.json({ ok: true });
    void mirrorTablesToSupabase(['fee_categories']);
  });

  app.get('/api/admin/fee-structures', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const deptId = Number(req.query.department_id || 0);
    const semId = Number(req.query.semester_id || 0);
    let sql = `
      SELECT fs.*, d.dept_code, d.dept_name, sem.semester_code, sem.semester_name,
             fc.category_code, fc.category_name, fc.is_mandatory
      FROM fee_structures fs
      INNER JOIN departments d ON fs.department_id = d.id
      INNER JOIN semesters sem ON fs.semester_id = sem.id
      INNER JOIN fee_categories fc ON fs.fee_category_id = fc.id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (deptId > 0) {
      sql += ' AND fs.department_id = ?';
      params.push(deptId);
    }
    if (semId > 0) {
      sql += ' AND fs.semester_id = ?';
      params.push(semId);
    }
    sql += ' ORDER BY sem.id DESC, d.dept_code ASC, fc.id ASC';
    const structures = db.prepare(sql).all(...params);
    res.json({ structures });
  });

  app.post('/api/admin/fee-structures', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as Record<string, unknown>;
    const deptId = Number(b.department_id);
    const semId = Number(b.semester_id);
    const catId = Number(b.fee_category_id);
    const program = String(b.program || '').trim();
    const batch = String(b.batch || 'ALL').trim();
    const amount = Number(b.amount);
    const effective = String(b.effective_from || new Date().toISOString().slice(0, 10));
    if (!deptId || !semId || !catId || !program || Number.isNaN(amount) || amount < 0) {
      res.status(400).json({ error: 'Valid department, semester, fee category, program, and non-negative amount are required.' });
      return;
    }
    try {
      const info = db.prepare(`
        INSERT INTO fee_structures (department_id, semester_id, fee_category_id, program, batch, amount, effective_from, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(deptId, semId, catId, program, batch, amount, effective);
      res.status(201).json({ id: Number(info.lastInsertRowid) });
      void mirrorTablesToSupabase(['fee_structures']);
    } catch {
      res.status(409).json({ error: 'A fee structure for this department, semester, category, and batch already exists.' });
    }
  });

  app.put('/api/admin/fee-structures/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const b = req.body as Record<string, unknown>;
    const amount = Number(b.amount);
    if (Number.isNaN(amount) || amount < 0) {
      res.status(400).json({ error: 'Amount must be non-negative.' });
      return;
    }
    // Note: Updating fee_structures only affects future invoices; existing invoice_items hold historical snapshots.
    db.prepare('UPDATE fee_structures SET amount = ?, effective_from = ?, status = ? WHERE id = ?').run(
      amount,
      String(b.effective_from || new Date().toISOString().slice(0, 10)),
      String(b.status || 'ACTIVE'),
      id
    );
    res.json({ ok: true });
    void mirrorTablesToSupabase(['fee_structures']);
  });

  // =========================================================================
  // INVOICE GENERATION & MANAGEMENT
  // =========================================================================
  app.get('/api/admin/invoices', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const semId = Number(req.query.semester_id || 0);
    const deptId = Number(req.query.department_id || 0);

    let sql = 'SELECT * FROM v_invoice_summary WHERE 1=1';
    const params: unknown[] = [];
    if (q) {
      sql += ' AND (invoice_number LIKE ? OR roll_number LIKE ? OR student_name LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (status) {
      sql += ' AND payment_status = ?';
      params.push(status);
    }
    if (semId > 0) {
      sql += ' AND semester_id = ?';
      params.push(semId);
    }
    if (deptId > 0) {
      sql += ' AND department_id = ?';
      params.push(deptId);
    }
    sql += ' ORDER BY invoice_id DESC';
    const invoices = db.prepare(sql).all(...params);
    res.json({ invoices });
  });

  app.get('/api/admin/invoices/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const id = Number(req.params.id);
    const invoice = db.prepare('SELECT * FROM v_invoice_summary WHERE invoice_id = ?').get(id);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const items = db.prepare(`
      SELECT ii.*, fc.category_code, fc.category_name
      FROM invoice_items ii
      INNER JOIN fee_categories fc ON ii.fee_category_id = fc.id
      WHERE ii.invoice_id = ?
      ORDER BY ii.id ASC
    `).all(id);
    const payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY id DESC').all(id);
    res.json({ invoice, items, payments });
  });

  app.post('/api/admin/invoices', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as {
      student_id?: number;
      semester_id?: number;
      due_date?: string;
      invoice_date?: string;
      notes?: string;
      custom_items?: Array<{ fee_category_id: number; description: string; amount: number; fee_structure_id?: number | null }>;
    };

    const studentId = Number(b.student_id);
    const semesterId = Number(b.semester_id);
    const invoiceDate = String(b.invoice_date || new Date().toISOString().slice(0, 10));
    const dueDate = String(b.due_date || '');
    if (!studentId || !semesterId || !dueDate) {
      res.status(400).json({ error: 'Student, semester, and due date are required.' });
      return;
    }

    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown> | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const existing = db.prepare('SELECT id, invoice_number FROM student_invoices WHERE student_id = ? AND semester_id = ?').get(studentId, semesterId) as { id: number; invoice_number: string } | undefined;
    if (existing) {
      res.status(409).json({ error: `Duplicate prevented: Invoice ${existing.invoice_number} already exists for this student and semester.` });
      return;
    }

    let itemsToInsert = b.custom_items;
    if (!itemsToInsert || itemsToInsert.length === 0) {
      const structures = db.prepare(`
        SELECT fs.id AS fee_structure_id, fs.fee_category_id, fc.category_name AS description, fs.amount
        FROM fee_structures fs
        INNER JOIN fee_categories fc ON fs.fee_category_id = fc.id
        WHERE fs.department_id = ? AND fs.semester_id = ? AND fs.status = 'ACTIVE'
          AND (fs.batch = 'ALL' OR fs.batch = ?)
      `).all(student.department_id, semesterId, student.batch) as Array<{
        fee_structure_id: number;
        fee_category_id: number;
        description: string;
        amount: number;
      }>;
      itemsToInsert = structures;
    }

    if (!itemsToInsert || itemsToInsert.length === 0) {
      res.status(400).json({ error: 'No active fee structures found for this department and semester.' });
      return;
    }

    const totalAmount = itemsToInsert.reduce((sum, item) => sum + Number(item.amount), 0);
    if (totalAmount <= 0) {
      res.status(400).json({ error: 'Total invoice amount must be greater than zero.' });
      return;
    }

    const semRow = db.prepare('SELECT semester_code FROM semesters WHERE id = ?').get(semesterId) as { semester_code: string } | undefined;
    const semTag = (semRow?.semester_code || 'SEM').replace(/[^A-Z0-9]/g, '');
    const seq = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `INV-${semTag}-${studentId}-${seq}`;

    const tx = db.transaction(() => {
      const invInfo = db.prepare(`
        INSERT INTO student_invoices (
          invoice_number, student_id, semester_id, invoice_date, due_date,
          total_amount, paid_amount, remaining_balance, payment_status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'UNPAID', ?, ?)
      `).run(invoiceNumber, studentId, semesterId, invoiceDate, dueDate, totalAmount, totalAmount, b.notes || 'Generated from semester fee structure', req.session!.userId);

      const newInvId = Number(invInfo.lastInsertRowid);
      const itemStmt = db.prepare(`
        INSERT INTO invoice_items (invoice_id, fee_category_id, fee_structure_id, description, amount)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const item of itemsToInsert!) {
        itemStmt.run(newInvId, Number(item.fee_category_id), item.fee_structure_id ?? null, item.description, Number(item.amount));
      }
      return newInvId;
    });

    const newInvoiceId = tx();
    res.status(201).json({ id: newInvoiceId, invoice_number: invoiceNumber });
    void mirrorTablesToSupabase(['student_invoices', 'invoice_items']);
  });

  // =========================================================================
  // PAYMENT PROCESSING & VERIFICATION (CRITICAL TRANSACTIONAL MODULE)
  // =========================================================================
  app.get('/api/admin/payments/lookup', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const roll = String(req.query.roll || '').trim();
    if (!roll) {
      res.json({ student: null, invoices: [] });
      return;
    }
    const student = db.prepare(`
      SELECT s.id, s.student_uid, s.full_name, s.roll_number, s.registration_no, s.program, s.batch,
             d.dept_code, d.dept_name
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE s.roll_number = ? OR s.student_uid = ? OR lower(s.full_name) LIKE lower(?)
      LIMIT 1
    `).get(roll, roll, `%${roll}%`) as { id: number } | undefined;

    if (!student) {
      res.json({ student: null, invoices: [] });
      return;
    }

    const invoices = db.prepare(`
      SELECT * FROM v_invoice_summary
      WHERE student_id = ? AND computed_due_amount > 0
      ORDER BY invoice_id ASC
    `).all(student.id);

    res.json({ student, invoices });
  });

  app.get('/api/admin/payments', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const q = String(req.query.q || '').trim();
    const method = String(req.query.method || '').trim();
    const verification = String(req.query.verification || '').trim();

    let sql = `
      SELECT p.*, s.full_name AS student_name, s.roll_number, s.student_uid,
             d.dept_code, d.dept_name, si.invoice_number, si.total_amount AS invoice_total,
             sem.semester_name, a.full_name AS verified_by_name
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      LEFT JOIN admins a ON p.verified_by = a.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (q) {
      sql += ' AND (p.payment_uid LIKE ? OR p.receipt_number LIKE ? OR p.transaction_reference LIKE ? OR s.roll_number LIKE ? OR s.full_name LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }
    if (method) {
      sql += ' AND p.payment_method = ?';
      params.push(method);
    }
    if (verification) {
      sql += ' AND p.verification_status = ?';
      params.push(verification);
    }
    sql += ' ORDER BY p.id DESC';

    const payments = db.prepare(sql).all(...params);
    const auditLogs = db.prepare(`
      SELECT pal.*, p.payment_uid, p.receipt_number, si.invoice_number, a.full_name AS actor_name
      FROM payment_audit_logs pal
      INNER JOIN payments p ON pal.payment_id = p.id
      INNER JOIN student_invoices si ON pal.invoice_id = si.id
      LEFT JOIN admins a ON pal.actor_admin_id = a.id
      ORDER BY pal.id DESC
      LIMIT 40
    `).all();

    res.json({ payments, auditLogs });
  });

  app.post('/api/admin/payments', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as {
      invoice_id?: number;
      payment_amount?: number;
      payment_method?: string;
      transaction_reference?: string;
      payment_date?: string;
      confirm_verified?: boolean;
      remarks?: string;
    };

    const invoiceId = Number(b.invoice_id);
    const amount = Number(b.payment_amount);
    const method = String(b.payment_method || '');
    const txRef = String(b.transaction_reference || '').trim();
    const payDate = String(b.payment_date || new Date().toISOString().slice(0, 10));
    const remarks = String(b.remarks || '').trim();

    if (!invoiceId || Number.isNaN(amount) || amount <= 0) {
      res.status(400).json({ error: 'Valid invoice and positive payment amount are required.' });
      return;
    }
    if (!['Cash', 'Bank Transfer', 'bKash', 'Nagad', 'Other MFS'].includes(method)) {
      res.status(400).json({ error: 'Invalid payment method.' });
      return;
    }
    if (method !== 'Cash' && !txRef) {
      res.status(400).json({ error: `Transaction reference is required for ${method}.` });
      return;
    }

    // Critical Rule: Online payment methods do NOT auto-verify from tx_ref alone unless explicitly authorized
    const isVerified = method === 'Cash' ? true : Boolean(b.confirm_verified);
    const verStatus = isVerified ? 'VERIFIED' : 'PENDING';

    try {
      const result = db.transaction(() => {
        const invoice = db.prepare('SELECT * FROM student_invoices WHERE id = ?').get(invoiceId) as Record<string, unknown> | undefined;
        if (!invoice) {
          throw new Error('NOT_FOUND:Invoice not found.');
        }
        const currentRemaining = Number(invoice.remaining_balance);
        const currentPaid = Number(invoice.paid_amount);

        if (amount > currentRemaining) {
          throw new Error(`OVERPAYMENT:Payment amount (${amount}) exceeds remaining invoice balance (${currentRemaining}).`);
        }

        if (txRef) {
          const dupRef = db.prepare('SELECT id, payment_uid FROM payments WHERE transaction_reference = ?').get(txRef) as { payment_uid: string } | undefined;
          if (dupRef) {
            throw new Error(`DUPLICATE_REF:Transaction reference "${txRef}" is already used by ${dupRef.payment_uid}.`);
          }
        }

        const uniqueSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        const paymentUid = `PAY-${payDate.replace(/-/g, '')}-${uniqueSuffix}`;
        const receiptNumber = `RCPT-BAUST-${uniqueSuffix}`;
        const verificationCode = `VRF-${crypto.createHash('sha256').update(`${paymentUid}-${invoiceId}-${Date.now()}`).digest('hex').slice(0, 8).toUpperCase()}`;
        const remainingAfter = isVerified ? Math.max(0, currentRemaining - amount) : currentRemaining;

        const insertInfo = db.prepare(`
          INSERT INTO payments (
            payment_uid, receipt_number, verification_code, invoice_id, student_id,
            payment_amount, previous_paid_amount, remaining_after_payment, payment_date,
            payment_method, transaction_reference, verification_status,
            verified_by, verified_at, recorded_by, remarks
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          paymentUid,
          receiptNumber,
          verificationCode,
          invoiceId,
          invoice.student_id,
          amount,
          currentPaid,
          remainingAfter,
          payDate,
          method,
          txRef || null,
          verStatus,
          isVerified ? req.session!.userId : null,
          isVerified ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null,
          req.session!.userId,
          remarks
        );

        const paymentId = Number(insertInfo.lastInsertRowid);
        db.prepare(`
          INSERT INTO payment_audit_logs (
            payment_id, invoice_id, action_type, old_status, new_status, old_amount, new_amount, actor_admin_id, details
          ) VALUES (?, ?, 'PAYMENT_RECORDED', NULL, ?, 0, ?, ?, ?)
        `).run(
          paymentId,
          invoiceId,
          verStatus,
          amount,
          req.session!.userId,
          `Recorded ${method} payment of BDT ${amount} (${verStatus})${txRef ? ` · Ref: ${txRef}` : ''}`
        );

        return { paymentId, paymentUid, receiptNumber, verificationStatus: verStatus };
      })();

      res.status(201).json(result);
      void mirrorTablesToSupabase(['student_invoices', 'payments', 'payment_audit_logs']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment processing failed.';
      if (msg.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: msg.replace('NOT_FOUND:', '') });
      } else if (msg.startsWith('OVERPAYMENT:')) {
        res.status(400).json({ error: msg.replace('OVERPAYMENT:', '') });
      } else if (msg.startsWith('DUPLICATE_REF:')) {
        res.status(409).json({ error: msg.replace('DUPLICATE_REF:', '') });
      } else {
        res.status(500).json({ error: msg });
      }
    }
  });

  app.patch('/api/admin/payments/:id/verify', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const paymentId = Number(req.params.id);
    const newStatus = String((req.body as { verification_status?: string }).verification_status || '');
    const remarks = String((req.body as { remarks?: string }).remarks || '').trim();
    if (!['VERIFIED', 'REJECTED'].includes(newStatus)) {
      res.status(400).json({ error: 'Verification status must be VERIFIED or REJECTED.' });
      return;
    }

    try {
      db.transaction(() => {
        const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as Record<string, unknown> | undefined;
        if (!payment) {
          throw new Error('NOT_FOUND:Payment not found.');
        }
        const invoice = db.prepare('SELECT * FROM student_invoices WHERE id = ?').get(payment.invoice_id) as Record<string, unknown>;

        if (newStatus === 'VERIFIED' && payment.verification_status !== 'VERIFIED') {
          if (Number(payment.payment_amount) > Number(invoice.remaining_balance)) {
            throw new Error('OVERPAYMENT:Verifying this payment would exceed the remaining invoice balance.');
          }
        }

        const prevPaid = Number(invoice.paid_amount);
        const newRemaining = newStatus === 'VERIFIED'
          ? Math.max(0, Number(invoice.remaining_balance) - Number(payment.payment_amount))
          : Number(invoice.remaining_balance);

        db.prepare(`
          UPDATE payments
          SET verification_status = ?,
              verified_by = ?,
              verified_at = datetime('now'),
              previous_paid_amount = CASE WHEN ? = 'VERIFIED' THEN ? ELSE previous_paid_amount END,
              remaining_after_payment = CASE WHEN ? = 'VERIFIED' THEN ? ELSE remaining_after_payment END,
              remarks = COALESCE(NULLIF(?, ''), remarks)
          WHERE id = ?
        `).run(newStatus, req.session!.userId, newStatus, prevPaid, newStatus, newRemaining, remarks, paymentId);

        db.prepare(`
          INSERT INTO payment_audit_logs (
            payment_id, invoice_id, action_type, old_status, new_status, old_amount, new_amount, actor_admin_id, details
          ) VALUES (?, ?, 'VERIFICATION_UPDATED', ?, ?, ?, ?, ?, ?)
        `).run(
          paymentId,
          payment.invoice_id,
          payment.verification_status,
          newStatus,
          payment.payment_amount,
          payment.payment_amount,
          req.session!.userId,
          `Authorized confirmation changed status from ${payment.verification_status} to ${newStatus}${remarks ? ` · ${remarks}` : ''}`
        );
      })();

      res.json({ ok: true });
      void mirrorTablesToSupabase(['student_invoices', 'payments', 'payment_audit_logs']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification update failed.';
      if (msg.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: msg.replace('NOT_FOUND:', '') });
      } else if (msg.startsWith('OVERPAYMENT:')) {
        res.status(400).json({ error: msg.replace('OVERPAYMENT:', '') });
      } else {
        res.status(500).json({ error: msg });
      }
    }
  });

  app.get('/api/admin/receipts/:paymentId', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const paymentId = Number(req.params.paymentId);
    const receipt = db.prepare(`
      SELECT p.*, s.student_uid, s.full_name AS student_name, s.roll_number, s.registration_no,
             s.program, s.batch, d.dept_code, d.dept_name,
             si.invoice_number, si.invoice_date, si.due_date, si.total_amount AS invoice_total,
             si.paid_amount AS current_invoice_paid, si.remaining_balance AS current_invoice_due,
             sem.semester_name, sem.semester_code, sem.academic_year,
             a.full_name AS recorded_by_name, av.full_name AS verified_by_name
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      LEFT JOIN admins a ON p.recorded_by = a.id
      LEFT JOIN admins av ON p.verified_by = av.id
      WHERE p.id = ?
    `).get(paymentId);
    if (!receipt) {
      res.status(404).json({ error: 'Receipt not found.' });
      return;
    }
    const items = db.prepare(`
      SELECT ii.description, ii.amount, fc.category_code
      FROM invoice_items ii
      INNER JOIN fee_categories fc ON ii.fee_category_id = fc.id
      WHERE ii.invoice_id = ?
    `).all((receipt as { invoice_id: number }).invoice_id);
    res.json({ receipt, items });
  });

  // =========================================================================
  // OUTSTANDING DUES MODULE
  // =========================================================================
  app.get('/api/admin/dues', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const status = String(req.query.status || '').trim();
    const q = String(req.query.q || '').trim();
    const overdueOnly = req.query.overdue === '1';
    const sortBy = String(req.query.sort || 'due_desc');

    let sql = 'SELECT * FROM v_student_outstanding_dues WHERE 1=1';
    const params: unknown[] = [];

    if (status === 'UNPAID' || status === 'PARTIAL') {
      sql += ' AND payment_status = ?';
      params.push(status);
    }
    if (overdueOnly) {
      sql += ' AND is_overdue = 1';
    }
    if (q) {
      sql += ' AND (roll_number LIKE ? OR student_name LIKE ? OR invoice_number LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (sortBy === 'due_asc') {
      sql += ' ORDER BY computed_due_amount ASC';
    } else if (sortBy === 'date_asc') {
      sql += ' ORDER BY due_date ASC';
    } else {
      sql += ' ORDER BY computed_due_amount DESC';
    }

    const dues = db.prepare(sql).all(...params);
    res.json({ dues });
  });

  // =========================================================================
  // REPORTS & ANALYTICS (Real SQL Aggregations + Filters)
  // =========================================================================
  app.get('/api/admin/reports', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const fromDate = String(req.query.from || '').trim();
    const toDate = String(req.query.to || '').trim();
    const deptId = Number(req.query.department_id || 0);
    const semId = Number(req.query.semester_id || 0);
    const method = String(req.query.method || '').trim();

    let payWhere = "p.verification_status = 'VERIFIED'";
    const payParams: unknown[] = [];
    if (fromDate) {
      payWhere += ' AND p.payment_date >= ?';
      payParams.push(fromDate);
    }
    if (toDate) {
      payWhere += ' AND p.payment_date <= ?';
      payParams.push(toDate);
    }
    if (deptId > 0) {
      payWhere += ' AND s.department_id = ?';
      payParams.push(deptId);
    }
    if (semId > 0) {
      payWhere += ' AND si.semester_id = ?';
      payParams.push(semId);
    }
    if (method) {
      payWhere += ' AND p.payment_method = ?';
      payParams.push(method);
    }

    const dailyReport = db.prepare(`
      SELECT p.payment_date AS period, COUNT(*) AS tx_count, SUM(p.payment_amount) AS total_amount
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      WHERE ${payWhere}
      GROUP BY p.payment_date
      ORDER BY p.payment_date DESC
      LIMIT 30
    `).all(...payParams);

    const monthlyReport = db.prepare(`
      SELECT strftime('%Y-%m', p.payment_date) AS period, COUNT(*) AS tx_count, SUM(p.payment_amount) AS total_amount
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      WHERE ${payWhere}
      GROUP BY period
      ORDER BY period ASC
    `).all(...payParams);

    const yearlyReport = db.prepare(`
      SELECT strftime('%Y', p.payment_date) AS period, COUNT(*) AS tx_count, SUM(p.payment_amount) AS total_amount
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      WHERE ${payWhere}
      GROUP BY period
      ORDER BY period DESC
    `).all(...payParams);

    const semesterReport = db.prepare(`
      SELECT sem.semester_code, sem.semester_name, sem.academic_year,
             COUNT(DISTINCT si.id) AS invoice_count,
             COALESCE(SUM(si.total_amount), 0) AS total_billed,
             COALESCE(SUM(si.paid_amount), 0) AS total_collected,
             COALESCE(SUM(si.remaining_balance), 0) AS total_outstanding
      FROM semesters sem
      LEFT JOIN student_invoices si ON sem.id = si.semester_id
      GROUP BY sem.id
      ORDER BY sem.academic_year DESC, sem.id DESC
    `).all();

    const departmentReport = db.prepare('SELECT * FROM v_department_collection_summary ORDER BY total_collected DESC').all();

    const methodReport = db.prepare(`
      SELECT p.payment_method, COUNT(*) AS tx_count, SUM(p.payment_amount) AS total_amount
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      WHERE ${payWhere}
      GROUP BY p.payment_method
      ORDER BY total_amount DESC
    `).all(...payParams);

    const studentReport = db.prepare(`
      SELECT s.id, s.roll_number, s.full_name, d.dept_code, s.batch,
             COUNT(si.id) AS invoice_count,
             COALESCE(SUM(si.total_amount), 0) AS total_billed,
             COALESCE(SUM(si.paid_amount), 0) AS total_paid,
             COALESCE(SUM(si.remaining_balance), 0) AS total_due
      FROM students s
      INNER JOIN departments d ON s.department_id = d.id
      LEFT JOIN student_invoices si ON s.id = si.student_id
      GROUP BY s.id
      ORDER BY total_due DESC, s.roll_number ASC
    `).all();

    const transactions = db.prepare(`
      SELECT p.payment_uid, p.receipt_number, p.payment_date, p.payment_method,
             p.transaction_reference, p.payment_amount, p.verification_status,
             s.roll_number, s.full_name AS student_name, d.dept_code, sem.semester_name, si.invoice_number
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      WHERE ${payWhere}
      ORDER BY p.payment_date DESC, p.id DESC
    `).all(...payParams);

    const outstandingReport = db.prepare('SELECT * FROM v_student_outstanding_dues ORDER BY computed_due_amount DESC').all();

    res.json({
      dailyReport,
      monthlyReport,
      yearlyReport,
      semesterReport,
      departmentReport,
      methodReport,
      studentReport,
      outstandingReport,
      transactions,
    });
  });

  // =========================================================================
  // ADMIN PROFILE & PASSWORD
  // =========================================================================
  app.put('/api/admin/profile', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const b = req.body as { full_name?: string; phone?: string; role_title?: string };
    db.prepare('UPDATE admins SET full_name = ?, phone = ?, role_title = ? WHERE id = ?').run(
      String(b.full_name || '').trim(),
      String(b.phone || '').trim(),
      String(b.role_title || '').trim(),
      req.session!.userId
    );
    res.json({ ok: true });
    void mirrorTablesToSupabase(['admins']);
  });

  app.put('/api/admin/profile/password', requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const { current_password, new_password } = req.body as { current_password?: string; new_password?: string };
    if (!current_password || !new_password || new_password.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const admin = db.prepare('SELECT password_hash FROM admins WHERE id = ?').get(req.session!.userId) as { password_hash: string };
    if (!verifyPassword(current_password, admin.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(new_password), req.session!.userId);
    res.json({ ok: true });
    void mirrorTablesToSupabase(['admins']);
  });

  // =========================================================================
  // STUDENT PORTAL ENDPOINTS (STRICTLY SCOPED TO AUTHENTICATED STUDENT)
  // =========================================================================
  app.get('/api/student/dashboard', requireRole('student'), (req: AuthedRequest, res: Response) => {
    const sid = req.session!.userId;
    const summary = db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) AS total_payable,
             COALESCE(SUM(paid_amount), 0) AS total_paid,
             COALESCE(SUM(remaining_balance), 0) AS total_outstanding,
             COUNT(*) AS invoice_count
      FROM student_invoices
      WHERE student_id = ?
    `).get(sid);

    const invoices = db.prepare('SELECT * FROM v_invoice_summary WHERE student_id = ? ORDER BY invoice_id DESC').all(sid);
    const payments = db.prepare(`
      SELECT p.*, si.invoice_number, sem.semester_name
      FROM payments p
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      WHERE p.student_id = ?
      ORDER BY p.id DESC
    `).all(sid);

    res.json({ summary, invoices, payments });
  });

  app.get('/api/student/invoices/:id', requireRole('student'), (req: AuthedRequest, res: Response) => {
    const sid = req.session!.userId;
    const invId = Number(req.params.id);
    const invoice = db.prepare('SELECT * FROM v_invoice_summary WHERE invoice_id = ? AND student_id = ?').get(invId, sid);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const items = db.prepare(`
      SELECT ii.*, fc.category_code, fc.category_name
      FROM invoice_items ii
      INNER JOIN fee_categories fc ON ii.fee_category_id = fc.id
      WHERE ii.invoice_id = ?
    `).all(invId);
    const payments = db.prepare('SELECT * FROM payments WHERE invoice_id = ? AND student_id = ? ORDER BY id DESC').all(invId, sid);
    res.json({ invoice, items, payments });
  });

  app.get('/api/student/receipts/:paymentId', requireRole('student'), (req: AuthedRequest, res: Response) => {
    const sid = req.session!.userId;
    const paymentId = Number(req.params.paymentId);
    const receipt = db.prepare(`
      SELECT p.*, s.student_uid, s.full_name AS student_name, s.roll_number, s.registration_no,
             s.program, s.batch, d.dept_code, d.dept_name,
             si.invoice_number, si.invoice_date, si.due_date, si.total_amount AS invoice_total,
             si.paid_amount AS current_invoice_paid, si.remaining_balance AS current_invoice_due,
             sem.semester_name, sem.semester_code, sem.academic_year,
             a.full_name AS recorded_by_name, av.full_name AS verified_by_name
      FROM payments p
      INNER JOIN students s ON p.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN student_invoices si ON p.invoice_id = si.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      LEFT JOIN admins a ON p.recorded_by = a.id
      LEFT JOIN admins av ON p.verified_by = av.id
      WHERE p.id = ? AND p.student_id = ?
    `).get(paymentId, sid);

    if (!receipt) {
      res.status(404).json({ error: 'Receipt not found or access denied.' });
      return;
    }
    const items = db.prepare(`
      SELECT ii.description, ii.amount, fc.category_code
      FROM invoice_items ii
      INNER JOIN fee_categories fc ON ii.fee_category_id = fc.id
      WHERE ii.invoice_id = ?
    `).all((receipt as { invoice_id: number }).invoice_id);
    res.json({ receipt, items });
  });

  // =========================================================================
  // DBMS ARCHITECTURE & XAMPP PHP/MYSQL EXPORT ENDPOINTS
  // =========================================================================
  app.get('/api/dbms/overview', requireAnyAuth, (_req: AuthedRequest, res: Response) => {
    const tables = [
      'admins',
      'departments',
      'semesters',
      'students',
      'fee_categories',
      'fee_structures',
      'student_invoices',
      'invoice_items',
      'payments',
      'payment_audit_logs',
    ];
    const counts = tables.map((tbl) => {
      const row = db.prepare(`SELECT COUNT(*) AS count FROM ${tbl}`).get() as { count: number };
      return { table: tbl, rows: row.count };
    });

    // Live SQL Concept Demonstrations (JOIN, GROUP BY, HAVING, Subquery, Aggregate, View)
    const joinDemo = db.prepare(`
      SELECT s.roll_number, s.full_name, d.dept_code, sem.semester_name, si.invoice_number, si.total_amount, si.paid_amount, si.remaining_balance
      FROM student_invoices si
      INNER JOIN students s ON si.student_id = s.id
      INNER JOIN departments d ON s.department_id = d.id
      INNER JOIN semesters sem ON si.semester_id = sem.id
      ORDER BY si.remaining_balance DESC
      LIMIT 5
    `).all();

    const groupHavingDemo = db.prepare(`
      SELECT d.dept_code, d.dept_name, COUNT(si.id) AS unpaid_or_partial_count, SUM(si.remaining_balance) AS dept_due
      FROM departments d
      LEFT JOIN students s ON d.id = s.department_id
      LEFT JOIN student_invoices si ON s.id = si.student_id AND si.payment_status != 'PAID'
      GROUP BY d.id
      HAVING dept_due > 0
      ORDER BY dept_due DESC
    `).all();

    const subqueryDemo = db.prepare(`
      SELECT s.roll_number, s.full_name, si.invoice_number, si.total_amount
      FROM student_invoices si
      INNER JOIN students s ON si.student_id = s.id
      WHERE si.total_amount > (SELECT AVG(total_amount) FROM student_invoices)
      ORDER BY si.total_amount DESC
      LIMIT 5
    `).all();

    res.json({ counts, joinDemo, groupHavingDemo, subqueryDemo });
  });

  app.get('/api/dbms/supabase-status', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
    const status = await checkSupabaseStatus(true);
    res.json(status);
  });

  app.post('/api/dbms/sync-supabase', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
    try {
      const result = await syncLocalDatabaseToSupabase();
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Supabase sync failed.' });
    }
  });

  app.get('/api/export/supabase-sql', requireAnyAuth, (_req: AuthedRequest, res: Response) => {
    const sqlPath = path.resolve(process.cwd(), 'supabase/schema.sql');
    if (!fs.existsSync(sqlPath)) {
      res.status(404).json({ error: 'Supabase SQL script not found.' });
      return;
    }
    res.download(sqlPath, 'baust_supabase_schema.sql');
  });

  app.get('/api/export/sql', requireAnyAuth, (_req: AuthedRequest, res: Response) => {
    const sqlPath = path.resolve(process.cwd(), 'baust_payment_system/database/baust_student_payment.sql');
    if (!fs.existsSync(sqlPath)) {
      res.status(404).json({ error: 'SQL script not found.' });
      return;
    }
    res.download(sqlPath, 'baust_student_payment.sql');
  });

  app.get('/api/export/php-zip', requireAnyAuth, async (_req: AuthedRequest, res: Response) => {
    const rootDir = path.resolve(process.cwd(), 'baust_payment_system');
    if (!fs.existsSync(rootDir)) {
      res.status(404).json({ error: 'PHP project directory not found.' });
      return;
    }
    const zip = new JSZip();
    const walk = (dir: string, prefix: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.join(prefix, entry.name);
        if (entry.isDirectory()) {
          walk(full, rel);
        } else {
          zip.file(rel, fs.readFileSync(full));
        }
      }
    };
    walk(rootDir, 'baust_payment_system');
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="baust_payment_system_xampp.zip"');
    res.send(buffer);
  });

  // =========================================================================
  // VITE / STATIC SERVING
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BAUST Student Payment Management System listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
