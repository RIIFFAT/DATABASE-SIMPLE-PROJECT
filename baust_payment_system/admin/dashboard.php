<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$stats = $pdo->query('
    SELECT
      (SELECT COUNT(*) FROM students WHERE account_status = "ACTIVE") AS total_students,
      (SELECT COALESCE(SUM(payment_amount), 0) FROM payments WHERE verification_status = "VERIFIED") AS total_collection,
      (SELECT COALESCE(SUM(remaining_balance), 0) FROM student_invoices) AS total_dues,
      (SELECT COUNT(*) FROM student_invoices WHERE payment_status = "PAID") AS paid_invoices,
      (SELECT COUNT(*) FROM student_invoices WHERE payment_status = "PARTIAL") AS partial_invoices,
      (SELECT COUNT(*) FROM student_invoices WHERE payment_status = "UNPAID") AS unpaid_invoices
')->fetch();

$monthly = $pdo->query('
    SELECT DATE_FORMAT(payment_date, "%Y-%m") AS month_label, SUM(payment_amount) AS total
    FROM payments WHERE verification_status = "VERIFIED"
    GROUP BY month_label ORDER BY month_label ASC LIMIT 12
')->fetchAll();

$recentPayments = $pdo->query('
    SELECT p.payment_uid, p.receipt_number, p.payment_amount, p.payment_method, p.payment_date, p.verification_status,
           s.full_name, s.roll_number
    FROM payments p
    INNER JOIN students s ON p.student_id = s.id
    ORDER BY p.id DESC LIMIT 8
')->fetchAll();

$pageTitle = 'Admin Dashboard';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="row g-3 mb-4">
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Registered Students</small><h4 class="mb-0 mt-1"><?= (int)$stats['total_students'] ?></h4></div></div>
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Total Collection</small><h5 class="mb-0 mt-1 text-success"><?= e(format_bdt($stats['total_collection'])) ?></h5></div></div>
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Outstanding Dues</small><h5 class="mb-0 mt-1 text-danger"><?= e(format_bdt($stats['total_dues'])) ?></h5></div></div>
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Paid Invoices</small><h4 class="mb-0 mt-1 text-success"><?= (int)$stats['paid_invoices'] ?></h4></div></div>
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Partial Invoices</small><h4 class="mb-0 mt-1 text-warning"><?= (int)$stats['partial_invoices'] ?></h4></div></div>
  <div class="col-md-4 col-lg-2"><div class="card border p-3"><small class="text-muted">Unpaid Invoices</small><h4 class="mb-0 mt-1 text-danger"><?= (int)$stats['unpaid_invoices'] ?></h4></div></div>
</div>

<div class="row g-4">
  <div class="col-lg-6">
    <div class="card border p-3">
      <h6 class="fw-semibold mb-3">Monthly Collection Trend</h6>
      <canvas id="monthlyChart" height="160"></canvas>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="card border p-3">
      <h6 class="fw-semibold mb-3">Recent Payment Transactions</h6>
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Receipt</th><th>Student</th><th>Method</th><th class="text-end">Amount</th><th>Status</th></tr></thead>
          <tbody>
          <?php foreach ($recentPayments as $rp): ?>
            <tr>
              <td class="font-monospace small"><?= e($rp['receipt_number']) ?></td>
              <td><?= e($rp['full_name']) ?> (<?= e($rp['roll_number']) ?>)</td>
              <td><?= e($rp['payment_method']) ?></td>
              <td class="text-end"><?= e(format_bdt($rp['payment_amount'])) ?></td>
              <td><?= e($rp['verification_status']) ?></td>
            </tr>
          <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<script>
new Chart(document.getElementById('monthlyChart'), {
  type: 'bar',
  data: {
    labels: <?= json_encode(array_column($monthly, 'month_label')) ?>,
    datasets: [{
      label: 'Collection (BDT)',
      data: <?= json_encode(array_map('floatval', array_column($monthly, 'total'))) ?>,
      backgroundColor: '#2563EB'
    }]
  }
});
</script>
<?php require __DIR__ . '/../includes/footer.php'; ?>
