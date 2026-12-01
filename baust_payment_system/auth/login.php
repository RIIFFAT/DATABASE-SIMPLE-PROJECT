<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../includes/functions.php';

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf($_POST['csrf_token'] ?? null);
    $role = $_POST['role'] ?? 'student';
    $identifier = trim((string)($_POST['identifier'] ?? ''));
    $password = (string)($_POST['password'] ?? '');

    if ($identifier === '' || $password === '') {
        $error = 'Please enter both your identifier and password.';
    } else {
        $pdo = getPDO();
        if ($role === 'admin') {
            $stmt = $pdo->prepare('SELECT * FROM admins WHERE (username = ? OR email = ?) AND status = "ACTIVE" LIMIT 1');
            $stmt->execute([$identifier, $identifier]);
            $user = $stmt->fetch();

            if ($user && $user['locked_until'] && strtotime($user['locked_until']) > time()) {
                $error = 'Account temporarily locked due to repeated failed attempts.';
            } elseif ($user && password_verify($password, $user['password_hash'])) {
                $pdo->prepare('UPDATE admins SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?')->execute([$user['id']]);
                session_regenerate_id(true);
                $_SESSION['user_id'] = (int)$user['id'];
                $_SESSION['role'] = 'admin';
                $_SESSION['full_name'] = $user['full_name'];
                header('Location: ../admin/dashboard.php');
                exit;
            } else {
                if ($user) {
                    $attempts = (int)$user['failed_attempts'] + 1;
                    $lockSql = $attempts >= 5 ? 'DATE_ADD(NOW(), INTERVAL 15 MINUTE)' : 'NULL';
                    $pdo->prepare("UPDATE admins SET failed_attempts = ?, locked_until = {$lockSql} WHERE id = ?")->execute([$attempts, $user['id']]);
                }
                $error = 'Invalid administrator credentials.';
            }
        } else {
            $stmt = $pdo->prepare('SELECT * FROM students WHERE (roll_number = ? OR email = ?) LIMIT 1');
            $stmt->execute([$identifier, $identifier]);
            $student = $stmt->fetch();

            if ($student && $student['account_status'] !== 'ACTIVE') {
                $error = 'Student account is inactive. Contact the Accounts Office.';
            } elseif ($student && $student['locked_until'] && strtotime($student['locked_until']) > time()) {
                $error = 'Account temporarily locked due to repeated failed attempts.';
            } elseif ($student && password_verify($password, $student['password_hash'])) {
                $pdo->prepare('UPDATE students SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?')->execute([$student['id']]);
                session_regenerate_id(true);
                $_SESSION['user_id'] = (int)$student['id'];
                $_SESSION['role'] = 'student';
                $_SESSION['full_name'] = $student['full_name'];
                header('Location: ../student/dashboard.php');
                exit;
            } else {
                $error = 'Invalid student roll number/email or password.';
            }
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign In — BAUST Student Payment Management System</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" rel="stylesheet">
</head>
<body class="bg-light d-flex align-items-center min-vh-100">
  <div class="container">
    <div class="row justify-content-center">
      <div class="col-md-5">
        <div class="card shadow-sm border-0 rounded-3">
          <div class="card-header text-white py-3" style="background:#142B4A;">
            <h5 class="mb-0"><i class="fa-solid fa-building-columns me-2"></i>BAUST Payment Portal</h5>
          </div>
          <div class="card-body p-4">
            <?php if ($error): ?>
              <div class="alert alert-danger py-2"><?= e($error) ?></div>
            <?php endif; ?>
            <form method="post">
              <input type="hidden" name="csrf_token" value="<?= e(csrf_token()) ?>">
              <div class="mb-3">
                <label class="form-label fw-semibold">Portal Role</label>
                <select name="role" class="form-select">
                  <option value="student">Student</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold">Roll Number / Email / Username</label>
                <input type="text" name="identifier" class="form-control" required>
              </div>
              <div class="mb-3">
                <label class="form-label fw-semibold">Password</label>
                <input type="password" name="password" class="form-control" required>
              </div>
              <button type="submit" class="btn btn-primary w-100" style="background:#2563EB;">Sign In</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
