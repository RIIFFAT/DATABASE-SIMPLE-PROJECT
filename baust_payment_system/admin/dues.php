<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$dues = $pdo->query('SELECT * FROM v_student_outstanding_dues ORDER BY computed_due_amount DESC')->fetchAll();
$pageTitle = 'Outstanding Dues';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Invoice #</th><th>Student</th><th>Dept</th><th>Semester</th><th>Due Date</th><th class="text-end">Total</th><th class="text-end">Paid</th><th class="text-end">Remaining Due</th><th>Status</th></tr></thead>
    <tbody>
      <?php foreach ($dues as $d): ?>
        <tr>
          <td class="font-monospace small"><?= e($d['invoice_number']) ?></td>
          <td><?= e($d['student_name']) ?> (<?= e($d['roll_number']) ?>)</td>
          <td><?= e($d['dept_code']) ?></td>
          <td><?= e($d['semester_name']) ?></td>
          <td><?= e($d['due_date']) ?> <?= $d['is_overdue'] ? '<span class="text-danger fw-bold">(OVERDUE)</span>' : '' ?></td>
          <td class="text-end"><?= e(format_bdt($d['total_amount'])) ?></td>
          <td class="text-end"><?= e(format_bdt($d['computed_paid_amount'])) ?></td>
          <td class="text-end text-danger fw-semibold"><?= e(format_bdt($d['computed_due_amount'])) ?></td>
          <td><?= e($d['payment_status']) ?></td>
        </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
