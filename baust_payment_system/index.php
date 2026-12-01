<?php
declare(strict_types=1);
require_once __DIR__ . '/includes/functions.php';

if (!empty($_SESSION['role'])) {
    if ($_SESSION['role'] === 'admin') {
        header('Location: admin/dashboard.php');
        exit;
    }
    if ($_SESSION['role'] === 'student') {
        header('Location: student/dashboard.php');
        exit;
    }
}
header('Location: auth/login.php');
exit;
