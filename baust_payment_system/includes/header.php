<?php
declare(strict_types=1);
$pageTitle = $pageTitle ?? 'BAUST Payment Management System';
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle) ?> — BAUST</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
  <style>
    body { background-color: #F4F6FA; }
    .baust-sidebar { width: 250px; min-height: 100vh; background-color: #142B4A; }
    .baust-sidebar .nav-link { color: rgba(255,255,255,0.82); padding: 10px 16px; border-radius: 6px; margin-bottom: 4px; }
    .baust-sidebar .nav-link:hover, .baust-sidebar .nav-link.active { background-color: #2563EB; color: #FFFFFF; }
  </style>
</head>
<body>
<div class="d-flex">
