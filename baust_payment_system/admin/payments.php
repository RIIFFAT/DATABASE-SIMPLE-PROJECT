<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';
require_role('admin');

$pdo = getPDO();
$message = '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf($_POST['csrf_token'] ?? null);
    $action = $_POST['action'] ?? '';
    if ($action === 'record_payment') {
        $invoiceId = (int)$_POST['invoice_id'];
        $amount = (float)$_POST['payment_amount'];
        $method = (string)$_POST['payment_method'];
        $txRef = trim((string)($_POST['transaction_reference'] ?? ''));
        $payDate = (string)$_POST['payment_date'];
        $verified = ($method === 'Cash' || !empty($_POST['confirm_verified'])) ? 1 : 0;
        $remarks = trim((string)($_POST['remarks'] ?? ''));

        try {
            $pdo->beginTransaction();
            $invStmt = $pdo->prepare('SELECT * FROM student_invoices WHERE id = ? FOR UPDATE');
            $invStmt->execute([$invoiceId]);
            $invoice = $invStmt->fetch();
            if (!$invoice) {
                throw new RuntimeException('Invoice not found.');
            }
            if ($amount <= 0 || $amount > (float)$invoice['remaining_balance']) {
                throw new RuntimeException('Invalid payment amount: cannot exceed remaining invoice balance.');
            }
            if ($txRef !== '') {
                $dup = $pdo->prepare('SELECT id FROM payments WHERE transaction_reference = ? LIMIT 1');
                $dup->execute([$txRef]);
                if ($dup->fetch()) {
                    throw new RuntimeException('Duplicate transaction reference detected.');
                }
            }

            $payUid = generate_unique_code('PAY');
            $rcptNum = generate_unique_code('RCPT');
            $verCode = strtoupper(substr(hash('sha256', $payUid . random_bytes(8)), 0, 10));
            $verStatus = $verified === 1 ? 'VERIFIED' : 'PENDING';
            $prevPaid = (float)$invoice['paid_amount'];
            $remAfter = $verified === 1 ? max(0, (float)$invoice['remaining_balance'] - $amount) : (float)$invoice['remaining_balance'];

            $ins = $pdo->prepare('
                INSERT INTO payments (
                  payment_uid, receipt_number, verification_code, invoice_id, student_id,
                  payment_amount, previous_paid_amount, remaining_after_payment, payment_date,
                  payment_method, transaction_reference, verification_status, verified_by, verified_at, recorded_by, remarks
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULLIF(?, ""), ?, ?, ?, ?, ?)
            ');
            $ins->execute([
                $payUid, $rcptNum, $verCode, $invoiceId, $invoice['student_id'],
                $amount, $prevPaid, $remAfter, $payDate, $method, $txRef, $verStatus,
                $verified ? $_SESSION['user_id'] : null,
                $verified ? date('Y-m-d H:i:s') : null,
                $_SESSION['user_id'], $remarks
            ]);
            $paymentId = (int)$pdo->lastInsertId();
            log_payment_audit($pdo, $paymentId, $invoiceId, 'PAYMENT_RECORDED', null, $verStatus, 0, $amount, (int)$_SESSION['user_id'], "Recorded {$method} payment");
            $pdo->commit();
            $message = "Payment {$payUid} recorded successfully ({$verStatus}).";
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            $error = $ex->getMessage();
        }
    } elseif ($action === 'verify_payment') {
        $paymentId = (int)$_POST['payment_id'];
        $newStatus = $_POST['new_status'] === 'VERIFIED' ? 'VERIFIED' : 'REJECTED';
        try {
            $pdo->beginTransaction();
            $pStmt = $pdo->prepare('SELECT * FROM payments WHERE id = ? FOR UPDATE');
            $pStmt->execute([$paymentId]);
            $payment = $pStmt->fetch();
            if (!$payment) throw new RuntimeException('Payment not found.');
            $upd = $pdo->prepare('UPDATE payments SET verification_status = ?, verified_by = ?, verified_at = NOW() WHERE id = ?');
            $upd->execute([$newStatus, $_SESSION['user_id'], $paymentId]);
            log_payment_audit($pdo, $paymentId, (int)$payment['invoice_id'], 'VERIFICATION_UPDATED', $payment['verification_status'], $newStatus, (float)$payment['payment_amount'], (float)$payment['payment_amount'], (int)$_SESSION['user_id'], "Verification changed to {$newStatus}");
            $pdo->commit();
            $message = "Payment verification status updated to {$newStatus}.";
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            $error = $ex->getMessage();
        }
    }
}

$openInvoices = $pdo->query('SELECT invoice_id, invoice_number, student_name, roll_number, semester_name, computed_due_amount FROM v_student_outstanding_dues ORDER BY invoice_id DESC')->fetchAll();
$payments = $pdo->query('SELECT p.*, s.full_name, s.roll_number, si.invoice_number FROM payments p INNER JOIN students s ON p.student_id = s.id INNER JOIN student_invoices si ON p.invoice_id = si.id ORDER BY p.id DESC LIMIT 50')->fetchAll();

$pageTitle = 'Payment Processing';
require __DIR__ . '/../includes/header.php';
require __DIR__ . '/../includes/sidebar.php';
?>
<?php if ($message): ?><div class="alert alert-success"><?= e($message) ?></div><?php endif; ?>
<?php if ($error): ?><div class="alert alert-danger"><?= e($error) ?></div><?php endif; ?>

<div class="card border p-3 mb-4">
  <h6 class="fw-semibold mb-3">Record Student Payment</h6>
  <form method="post" class="row g-3">
    <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">
    <input type="hidden" name="action" value="record_payment">
    <div class="col-md-4">
      <label class="form-label small">Outstanding Invoice</label>
      <select name="invoice_id" class="form-select" required>
        <?php foreach ($openInvoices as $inv): ?>
          <option value="<?= (int)$inv['invoice_id'] ?>"><?= e($inv['roll_number']) ?> — <?= e($inv['invoice_number']) ?> (Due: <?= e(format_bdt($inv['computed_due_amount'])) ?>)</option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2"><label class="form-label small">Amount (BDT)</label><input type="number" step="0.01" name="payment_amount" class="form-control" required></div>
    <div class="col-md-2">
      <label class="form-label small">Method</label>
      <select name="payment_method" class="form-select">
        <option>Cash</option><option>Bank Transfer</option><option>bKash</option><option>Nagad</option><option>Other MFS</option>
      </select>
    </div>
    <div class="col-md-2"><label class="form-label small">Tx Reference</label><input type="text" name="transaction_reference" class="form-control"></div>
    <div class="col-md-2"><label class="form-label small">Date</label><input type="date" name="payment_date" value="<?= date('Y-m-d') ?>" class="form-control" required></div>
    <div class="col-md-8"><input type="text" name="remarks" placeholder="Remarks" class="form-control"></div>
    <div class="col-md-2 d-flex align-items-center"><div class="form-check"><input class="form-check-input" type="checkbox" name="confirm_verified" value="1" id="verCheck"><label class="form-check-label small" for="verCheck">Confirm Verified</label></div></div>
    <div class="col-md-2"><button class="btn btn-primary w-100">Record Payment</button></div>
  </form>
</div>

<div class="card border p-3">
  <h6 class="fw-semibold mb-3">Payment History & Verification Queue</h6>
  <div class="table-responsive">
    <table class="table table-sm align-middle">
      <thead><tr><th>Payment ID</th><th>Receipt</th><th>Student</th><th>Method</th><th>Ref</th><th class="text-end">Amount</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>
        <?php foreach ($payments as $p): ?>
          <tr>
            <td class="font-monospace small"><?= e($p['payment_uid']) ?></td>
            <td class="font-monospace small"><?= e($p['receipt_number']) ?></td>
            <td><?= e($p['full_name']) ?> (<?= e($p['roll_number']) ?>)</td>
            <td><?= e($p['payment_method']) ?></td>
            <td class="font-monospace small"><?= e($p['transaction_reference'] ?? '—') ?></td>
            <td class="text-end"><?= e(format_bdt($p['payment_amount'])) ?></td>
            <td><?= e($p['verification_status']) ?></td>
            <td>
              <?php if ($p['verification_status'] === 'PENDING'): ?>
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">
                  <input type="hidden" name="action" value="verify_payment">
                  <input type="hidden" name="payment_id" value="<?= (int)$p['id'] ?>">
                  <button name="new_status" value="VERIFIED" class="btn btn-success btn-sm">Verify</button>
                  <button name="new_status" value="REJECTED" class="btn btn-outline-danger btn-sm">Reject</button>
                </form>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php require __DIR__ . '/../includes/footer.php'; ?>
