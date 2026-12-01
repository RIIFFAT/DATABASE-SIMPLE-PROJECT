<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('student');

$pdo = getPDO();
$sid = (int)$_SESSION['user_id'];
$summary = $pdo->prepare('SELECT COALESCE(SUM(total_amount),0) AS billed, COALESCE(SUM(paid_amount),0) AS paid, COALESCE(SUM(remaining_balance),0) AS due FROM student_invoices WHERE student_id = ?');
$summary->execute([$sid]);
$totals = $summary->fetch();

$invoicesStmt = $pdo->prepare('SELECT * FROM v_invoice_summary WHERE student_id = ? ORDER BY invoice_id DESC');
$invoicesStmt->execute([$sid]);
$invoices = $invoicesStmt->fetchAll();

$pageTitle = 'Student Dashboard';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="row g-3 mb-4">
  <div class="col-md-4"><div class="card border p-3"><small class="text-muted">Total Payable Fees</small><h4 class="mb-0 mt-1"><?= e(format_bdt($totals['billed'])) ?></h4></div></div>
  <div class="col-md-4"><div class="card border p-3"><small class="text-muted">Total Paid Amount</small><h4 class="mb-0 mt-1 text-success"><?= e(format_bdt($totals['paid'])) ?></h4></div></div>
  <div class="col-md-4"><div class="card border p-3"><small class="text-muted">Outstanding Balance</small><h4 class="mb-0 mt-1 text-danger"><?= e(format_bdt($totals['due'])) ?></h4></div></div>
</div>
<div class="card border p-3">
  <h6 class="fw-semibold mb-3">Semester-wise Invoices</h6>
  <table class="table table-sm align-middle">
    <thead><tr><th>Invoice #</th><th>Semester</th><th>Due Date</th><th class="text-end">Total</th><th class="text-end">Paid</th><th class="text-end">Balance</th><th>Status</th></tr></thead>
    <tbody>
      <?php foreach ($invoices as $inv): ?>
        <tr>
          <td class="font-monospace small"><?= e($inv['invoice_number']) ?></td>
          <td><?= e($inv['semester_name']) ?></td>
          <td><?= e($inv['due_date']) ?></td>
          <td class="text-end"><?= e(format_bdt($inv['total_amount'])) ?></td>
          <td class="text-end"><?= e(format_bdt($inv['computed_paid_amount'])) ?></td>
          <td class="text-end"><?= e(format_bdt($inv['computed_due_amount'])) ?></td>
          <td><?= e($inv['payment_status']) ?></td>
        </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
