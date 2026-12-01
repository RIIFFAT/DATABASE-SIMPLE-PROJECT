<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('student');

$pdo = getPDO();
$stmt = $pdo->prepare('SELECT * FROM v_invoice_summary WHERE student_id = ? ORDER BY invoice_id DESC');
$stmt->execute([(int)$_SESSION['user_id']]);
$invoices = $stmt->fetchAll();

$pageTitle = 'My Invoices';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Invoice #</th><th>Semester</th><th>Date</th><th>Due Date</th><th class="text-end">Total</th><th class="text-end">Paid</th><th class="text-end">Balance</th><th>Status</th></tr></thead>
    <tbody>
      <?php foreach ($invoices as $inv): ?>
        <tr>
          <td class="font-monospace small"><?= e($inv['invoice_number']) ?></td>
          <td><?= e($inv['semester_name']) ?></td>
          <td><?= e($inv['invoice_date']) ?></td>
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
