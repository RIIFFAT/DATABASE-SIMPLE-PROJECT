<?php
/**
 * BAUST Student Payment Management System
 * Secure PDO MySQL Connection Configuration (XAMPP / PHP 8+)
 */

declare(strict_types=1);

define('DB_HOST', getenv('BAUST_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('BAUST_DB_PORT') ?: '3306');
define('DB_NAME', getenv('BAUST_DB_NAME') ?: 'baust_student_payment');
define('DB_USER', getenv('BAUST_DB_USER') ?: 'root');
define('DB_PASS', getenv('BAUST_DB_PASS') ?: '');

function getPDO(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', DB_HOST, DB_PORT, DB_NAME);
    $options = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        return $pdo;
    } catch (PDOException $e) {
        error_log('Database Connection Error: ' . $e->getMessage());
        http_response_code(500);
        exit('Database connection unavailable. Verify MySQL service in XAMPP.');
    }
}
