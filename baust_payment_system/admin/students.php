<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf($_POST['csrf_token'] ?? null);
    $action = $_POST['action'] ?? '';
    if ($action === 'create_student') {
        try {
            $stmt = $pdo->prepare('
                INSERT INTO students (student_uid, full_name, roll_number, registration_no, department_id, program, batch, session_year, email, phone, gender, admission_date, password_hash)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ');
            $stmt->execute([
                generate_unique_code('BAUST-STU'),
                trim($_POST['full_name']),
                trim($_POST['roll_number']),
                trim($_POST['registration_no']),
                (int)$_POST['department_id'],
                trim($_POST['program']),
                trim($_POST['batch']),
                trim($_POST['session_year']),
                trim($_POST['email']),
                trim($_POST['phone']),
                $_POST['gender'],
                $_POST['admission_date'],
                password_hash($_POST['password'] ?: 'Student@2026', PASSWORD_DEFAULT)
            ]);
            $msg = 'Student registered successfully.';
        } catch (PDOException $e) {
            $err = 'Duplicate roll number, registration number, or email.';
        }
    } elseif ($action === 'toggle_status') {
        $pdo->prepare('UPDATE students SET account_status = ? WHERE id = ?')
            ->execute([$_POST['new_status'], (int)$_POST['student_id']]);
        $msg = 'Student status updated.';
    }
}

$search = trim((string)($_GET['q'] ?? ''));
$deptFilter = (int)($_GET['department_id'] ?? 0);
$sql = 'SELECT s.*, d.dept_code, d.dept_name FROM students s INNER JOIN departments d ON s.department_id = d.id WHERE 1=1';
$params = [];
if ($search !== '') {
    $sql .= ' AND (s.roll_number LIKE ? OR s.student_uid LIKE ? OR s.full_name LIKE ?)';
    $params[] = "%{$search}%";
    $params[] = "%{$search}%";
    $params[] = "%{$search}%";
}
if ($deptFilter > 0) {
    $sql .= ' AND s.department_id = ?';
    $params[] = $deptFilter;
}
$sql .= ' ORDER BY s.id DESC';
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$students = $stmt->fetchAll();
$departments = $pdo->query('SELECT * FROM departments ORDER BY dept_code')->fetchAll();

$pageTitle = 'Student Management';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<?php if ($msg): ?><div class="alert alert-success"><?= e($msg) ?></div><?php endif; ?>
<?php if ($err): ?><div class="alert alert-danger"><?= e($err) ?></div><?php endif; ?>

<form method="get" class="row g-2 mb-3">
  <div class="col-md-4"><input type="text" name="q" value="<?= e($search) ?>" class="form-control" placeholder="Search roll number, ID, or name..."></div>
  <div class="col-md-3">
    <select name="department_id" class="form-select">
      <option value="0">All Departments</option>
      <?php foreach ($departments as $d): ?>
        <option value="<?= (int)$d['id'] ?>" <?= $deptFilter === (int)$d['id'] ? 'selected' : '' ?>><?= e($d['dept_code']) ?> — <?= e($d['dept_name']) ?></option>
      <?php endforeach; ?>
    </select>
  </div>
  <div class="col-md-2"><button class="btn btn-primary w-100">Filter</button></div>
</form>

<div class="card border p-3">
  <div class="table-responsive">
    <table class="table table-sm align-middle">
      <thead><tr><th>Roll</th><th>Name</th><th>Dept</th><th>Batch</th><th>Email</th><th>Status</th><th>Toggle</th></tr></thead>
      <tbody>
        <?php foreach ($students as $st): ?>
          <tr>
            <td class="font-monospace"><?= e($st['roll_number']) ?></td>
            <td><?= e($st['full_name']) ?></td>
            <td><?= e($st['dept_code']) ?></td>
            <td><?= e($st['batch']) ?></td>
            <td><?= e($st['email']) ?></td>
            <td><?= e($st['account_status']) ?></td>
            <td>
              <form method="post" class="d-inline">
                <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">
                <input type="hidden" name="action" value="toggle_status">
                <input type="hidden" name="student_id" value="<?= (int)$st['id'] ?>">
                <input type="hidden" name="new_status" value="<?= $st['account_status'] === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' ?>">
                <button class="btn btn-outline-secondary btn-sm"><?= $st['account_status'] === 'ACTIVE' ? 'Deactivate' : 'Activate' ?></button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
