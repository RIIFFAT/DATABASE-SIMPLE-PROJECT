<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$deptSummary = $pdo->query('SELECT * FROM v_department_collection_summary')->fetchAll();
$methodSummary = $pdo->query('SELECT payment_method, COUNT(*) AS tx_count, SUM(payment_amount) AS total FROM payments WHERE verification_status = "VERIFIED" GROUP BY payment_method')->fetchAll();

$pageTitle = 'Financial Reports & Analytics';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="row g-4">
  <div class="col-lg-7">
    <div class="card border p-3">
      <h6 class="fw-semibold mb-3">Department-wise Collection Report</h6>
      <table class="table table-sm align-middle">
        <thead><tr><th>Department</th><th class="text-end">Students</th><th class="text-end">Billed</th><th class="text-end">Collected</th><th class="text-end">Outstanding</th></tr></thead>
        <tbody>
          <?php foreach ($deptSummary as $ds): ?>
            <tr>
              <td><?= e($ds['dept_code']) ?> — <?= e($ds['dept_name']) ?></td>
              <td class="text-end"><?= (int)$ds['total_students'] ?></td>
              <td class="text-end"><?= e(format_bdt($ds['total_billed'])) ?></td>
              <td class="text-end text-success"><?= e(format_bdt($ds['total_collected'])) ?></td>
              <td class="text-end text-danger"><?= e(format_bdt($ds['total_outstanding'])) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
  <div class="col-lg-5">
    <div class="card border p-3">
      <h6 class="fw-semibold mb-3">Payment Method Report</h6>
      <table class="table table-sm align-middle">
        <thead><tr><th>Method</th><th class="text-end">Transactions</th><th class="text-end">Total Verified</th></tr></thead>
        <tbody>
          <?php foreach ($methodSummary as $ms): ?>
            <tr><td><?= e($ms['payment_method']) ?></td><td class="text-end"><?= (int)$ms['tx_count'] ?></td><td class="text-end"><?= e(format_bdt($ms['total'])) ?></td></tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
