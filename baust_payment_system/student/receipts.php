<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('student');

$pdo = getPDO();
$stmt = $pdo->prepare('
    SELECT p.*, s.full_name, s.roll_number, d.dept_name, sem.semester_name, si.total_amount
    FROM payments p
    INNER JOIN students s ON p.student_id = s.id
    INNER JOIN departments d ON s.department_id = d.id
    INNER JOIN student_invoices si ON p.invoice_id = si.id
    INNER JOIN semesters sem ON si.semester_id = sem.id
    WHERE p.student_id = ? AND p.verification_status = "VERIFIED"
    ORDER BY p.id DESC
');
$stmt->execute([(int)$_SESSION['user_id']]);
$receipts = $stmt->fetchAll();

$pageTitle = 'Payment Receipts';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<div class="row g-3">
  <?php foreach ($receipts as $r): ?>
    <div class="col-md-6">
      <div class="card border p-4">
        <div class="d-flex justify-content-between mb-2">
          <strong>Bangladesh Army University of Science and Technology (BAUST)</strong>
          <button onclick="window.print()" class="btn btn-outline-primary btn-sm">Print</button>
        </div>
        <div class="small text-muted mb-3">Saidpur Cantonment, Nilphamari · Receipt: <?= e($r['receipt_number']) ?></div>
        <div class="small">Student: <strong><?= e($r['full_name']) ?></strong> (<?= e($r['roll_number']) ?>)</div>
        <div class="small">Department / Semester: <?= e($r['dept_name']) ?> · <?= e($r['semester_name']) ?></div>
        <div class="small">Method / Ref: <?= e($r['payment_method']) ?> · <?= e($r['transaction_reference'] ?? 'Counter Cash') ?></div>
        <hr>
        <div class="d-flex justify-content-between small"><span>Total Invoice:</span><span><?= e(format_bdt($r['total_amount'])) ?></span></div>
        <div class="d-flex justify-content-between small"><span>Previous Paid:</span><span><?= e(format_bdt($r['previous_paid_amount'])) ?></span></div>
        <div class="d-flex justify-content-between fw-bold"><span>Current Payment:</span><span><?= e(format_bdt($r['payment_amount'])) ?></span></div>
        <div class="d-flex justify-content-between small text-muted"><span>Remaining Balance:</span><span><?= e(format_bdt($r['remaining_after_payment'])) ?></span></div>
        <div class="mt-3 small text-muted">Verification Code: <span class="font-monospace"><?= e($r['verification_code']) ?></span></div>
      </div>
    </div>
  <?php endforeach; ?>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
