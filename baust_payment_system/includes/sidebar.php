<?php
declare(strict_types=1);
$role = $_SESSION['role'] ?? 'student';
$current = basename($_SERVER['PHP_SELF']);
?>
<aside class="baust-sidebar p-3 d-flex flex-column text-white">
  <div class="pb-3 mb-3 border-bottom border-secondary">
    <div class="fw-bold fs-6">BAUST Finance ERP</div>
    <small class="text-white-50"><?= $role === 'admin' ? 'Administrator Console' : 'Student Portal' ?></small>
  </div>
  <nav class="nav flex-column flex-grow-1">
    <?php if ($role === 'admin'): ?>
      <a class="nav-link <?= $current === 'dashboard.php' ? 'active' : '' ?>" href="dashboard.php"><i class="fa-solid fa-gauge me-2"></i>Dashboard</a>
      <a class="nav-link <?= $current === 'students.php' ? 'active' : '' ?>" href="students.php"><i class="fa-solid fa-user-graduate me-2"></i>Students</a>
      <a class="nav-link <?= $current === 'departments.php' ? 'active' : '' ?>" href="departments.php"><i class="fa-solid fa-building me-2"></i>Departments</a>
      <a class="nav-link <?= $current === 'semesters.php' ? 'active' : '' ?>" href="semesters.php"><i class="fa-solid fa-calendar-days me-2"></i>Semesters</a>
      <a class="nav-link <?= $current === 'fees.php' ? 'active' : '' ?>" href="fees.php"><i class="fa-solid fa-layer-group me-2"></i>Fee Structures</a>
      <a class="nav-link <?= $current === 'invoices.php' ? 'active' : '' ?>" href="invoices.php"><i class="fa-solid fa-file-invoice-dollar me-2"></i>Invoices</a>
      <a class="nav-link <?= $current === 'payments.php' ? 'active' : '' ?>" href="payments.php"><i class="fa-solid fa-credit-card me-2"></i>Payments</a>
      <a class="nav-link <?= $current === 'dues.php' ? 'active' : '' ?>" href="dues.php"><i class="fa-solid fa-triangle-exclamation me-2"></i>Outstanding Dues</a>
      <a class="nav-link <?= $current === 'reports.php' ? 'active' : '' ?>" href="reports.php"><i class="fa-solid fa-chart-column me-2"></i>Reports</a>
    <?php else: ?>
      <a class="nav-link <?= $current === 'dashboard.php' ? 'active' : '' ?>" href="dashboard.php"><i class="fa-solid fa-gauge me-2"></i>Dashboard</a>
      <a class="nav-link <?= $current === 'profile.php' ? 'active' : '' ?>" href="profile.php"><i class="fa-solid fa-id-card me-2"></i>My Profile</a>
      <a class="nav-link <?= $current === 'invoices.php' ? 'active' : '' ?>" href="invoices.php"><i class="fa-solid fa-file-invoice me-2"></i>My Invoices</a>
      <a class="nav-link <?= $current === 'payment_history.php' ? 'active' : '' ?>" href="payment_history.php"><i class="fa-solid fa-clock-rotate-left me-2"></i>Payment History</a>
      <a class="nav-link <?= $current === 'receipts.php' ? 'active' : '' ?>" href="receipts.php"><i class="fa-solid fa-receipt me-2"></i>Download Receipts</a>
    <?php endif; ?>
  </nav>
  <a class="nav-link text-warning mt-auto" href="../auth/logout.php"><i class="fa-solid fa-right-from-bracket me-2"></i>Logout</a>
</aside>
<main class="flex-grow-1 p-4">
  <div class="d-flex justify-content-between align-items-center bg-white p-3 rounded-3 border mb-4">
    <h5 class="mb-0 fw-semibold"><?= e($pageTitle ?? 'Dashboard') ?></h5>
    <span class="text-muted small"><?= e($_SESSION['full_name'] ?? '') ?></span>
  </div>
