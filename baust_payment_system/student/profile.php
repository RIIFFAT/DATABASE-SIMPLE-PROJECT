<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('student');

$pdo = getPDO();
$stmt = $pdo->prepare('SELECT s.*, d.dept_code, d.dept_name FROM students s INNER JOIN departments d ON s.department_id = d.id WHERE s.id = ?');
$stmt->execute([(int)$_SESSION['user_id']]);
$student = $stmt->fetch();

$pageTitle = 'My Profile';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-4">
  <div class="row g-3">
    <div class="col-md-4"><small class="text-muted d-block">Student ID</small><strong><?= e($student['student_uid']) ?></strong></div>
    <div class="col-md-4"><small class="text-muted d-block">Full Name</small><strong><?= e($student['full_name']) ?></strong></div>
    <div class="col-md-4"><small class="text-muted d-block">Roll Number</small><strong class="font-monospace"><?= e($student['roll_number']) ?></strong></div>
    <div class="col-md-4"><small class="text-muted d-block">Department</small><strong><?= e($student['dept_code']) ?> — <?= e($student['dept_name']) ?></strong></div>
    <div class="col-md-4"><small class="text-muted d-block">Program / Batch</small><strong><?= e($student['program']) ?> · <?= e($student['batch']) ?></strong></div>
    <div class="col-md-4"><small class="text-muted d-block">Email</small><strong><?= e($student['email']) ?></strong></div>
  </div>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
