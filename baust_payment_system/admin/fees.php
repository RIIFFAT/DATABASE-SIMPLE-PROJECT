<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$structures = $pdo->query('
    SELECT fs.*, d.dept_code, sem.semester_name, fc.category_name
    FROM fee_structures fs
    INNER JOIN departments d ON fs.department_id = d.id
    INNER JOIN semesters sem ON fs.semester_id = sem.id
    INNER JOIN fee_categories fc ON fs.fee_category_id = fc.id
    ORDER BY sem.id DESC, d.dept_code ASC
')->fetchAll();
$pageTitle = 'Fee Structures & Categories';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Department</th><th>Semester</th><th>Category</th><th>Batch</th><th class="text-end">Amount</th><th>Status</th></tr></thead>
    <tbody>
      <?php foreach ($structures as $fs): ?>
        <tr><td><?= e($fs['dept_code']) ?></td><td><?= e($fs['semester_name']) ?></td><td><?= e($fs['category_name']) ?></td><td><?= e($fs['batch']) ?></td><td class="text-end"><?= e(format_bdt($fs['amount'])) ?></td><td><?= e($fs['status']) ?></td></tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
