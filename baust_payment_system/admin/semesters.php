<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$semesters = $pdo->query('SELECT * FROM semesters ORDER BY academic_year DESC, id DESC')->fetchAll();
$pageTitle = 'Academic Semesters';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Code</th><th>Semester Name</th><th>Year</th><th>Start</th><th>End</th><th>Active</th></tr></thead>
    <tbody>
      <?php foreach ($semesters as $sem): ?>
        <tr><td><?= e($sem['semester_code']) ?></td><td><?= e($sem['semester_name']) ?></td><td><?= (int)$sem['academic_year'] ?></td><td><?= e($sem['start_date']) ?></td><td><?= e($sem['end_date']) ?></td><td><?= $sem['is_active'] ? 'ACTIVE' : 'INACTIVE' ?></td></tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
