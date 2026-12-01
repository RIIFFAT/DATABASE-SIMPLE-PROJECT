<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf($_POST['csrf_token'] ?? null);
    if (($_POST['action'] ?? '') === 'add_department') {
        $stmt = $pdo->prepare('INSERT INTO departments (dept_code, dept_name, faculty_name, head_name) VALUES (?, ?, ?, ?)');
        $stmt->execute([strtoupper(trim($_POST['dept_code'])), trim($_POST['dept_name']), trim($_POST['faculty_name']), trim($_POST['head_name'])]);
    } elseif (($_POST['action'] ?? '') === 'toggle_department') {
        $pdo->prepare('UPDATE departments SET status = ? WHERE id = ?')->execute([$_POST['status'], (int)$_POST['id']]);
    }
}
$departments = $pdo->query('SELECT * FROM departments ORDER BY dept_code')->fetchAll();
$pageTitle = 'Departments';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Code</th><th>Department Name</th><th>Faculty</th><th>Head</th><th>Status</th></tr></thead>
    <tbody>
      <?php foreach ($departments as $d): ?>
        <tr><td class="fw-semibold"><?= e($d['dept_code']) ?></td><td><?= e($d['dept_name']) ?></td><td><?= e($d['faculty_name']) ?></td><td><?= e($d['head_name']) ?></td><td><?= e($d['status']) ?></td></tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
