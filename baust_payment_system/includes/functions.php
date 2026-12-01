<?php
/**
 * Security, Session, CSRF, Audit, and Formatting Helpers
 */

declare(strict_types=1);

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function e(?string $value): string
{
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf(?string $token): void
{
    if (!$token || empty($_SESSION['csrf_token']) || !hash_equals($_SESSION['csrf_token'], $token)) {
        http_response_code(403);
        exit('Invalid CSRF security token.');
    }
}

function require_role(string $role): void
{
    if (empty($_SESSION['user_id']) || ($_SESSION['role'] ?? '') !== $role) {
        header('Location: ../auth/login.php');
        exit;
    }
}

function format_bdt(float|int|string $amount): string
{
    return 'BDT ' . number_format((float)$amount, 2);
}

function generate_unique_code(string $prefix): string
{
    return $prefix . '-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
}

function log_payment_audit(
    PDO $pdo,
    int $paymentId,
    int $invoiceId,
    string $actionType,
    ?string $oldStatus,
    ?string $newStatus,
    ?float $oldAmount,
    ?float $newAmount,
    int $adminId,
    string $details
): void {
    $stmt = $pdo->prepare('
        INSERT INTO payment_audit_logs
          (payment_id, invoice_id, action_type, old_status, new_status, old_amount, new_amount, actor_admin_id, details)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([$paymentId, $invoiceId, $actionType, $oldStatus, $newStatus, $oldAmount, $newAmount, $adminId, $details]);
}
