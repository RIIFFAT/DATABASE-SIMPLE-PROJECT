<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('student');

$pdo = getPDO();
$stmt = $pdo->prepare('
    SELECT p.*, si.invoice_number, sem.semester_name
    FROM payments p
    INNER JOIN student_invoices si ON p.invoice_id = si.id
    INNER JOIN semesters sem ON si.semester_id = sem.id
    WHERE p.student_id = ?
    ORDER BY p.id DESC
');
$stmt->execute([(int)$_SESSION['user_id']]);
$payments = $stmt->fetchAll();

$pageTitle = 'Payment History';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="card border p-3">
  <table class="table table-sm align-middle">
    <thead><tr><th>Payment ID</th><th>Receipt #</th><th>Semester</th><th>Date</th><th>Method</th><th class="text-end">Amount</th><th>Verification</th></tr></thead>
    <tbody>
      <?php foreach ($payments as $p): ?>
        <tr>
          <td class="font-monospace small"><?= e($p['payment_uid']) ?></td>
          <td class="font-monospace small"><?= e($p['receipt_number']) ?></td>
          <td><?= e($p['semester_name']) ?></td>
          <td><?= e($p['payment_date']) ?></td>
          <td><?= e($p['payment_method']) ?></td>
          <td class="text-end"><?= e(format_bdt($p['payment_amount'])) ?></td>
          <td><?= e($p['verification_status']) ?></td>
        </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
