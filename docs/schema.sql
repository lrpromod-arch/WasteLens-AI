-- =============================================================================
-- WasteLense0.1 Raw MySQL 8.0 Schema Definition
-- Database: wastelense0_1
-- Generated for Presidency University, Bengaluru - BCA Mini Project
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `wastelense0_1`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `wastelense0_1`;

-- -----------------------------------------------------------------------------
-- 1. Table: users
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `email` VARCHAR(120) NOT NULL UNIQUE,
  `hashed_password` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(100) NULL,
  `role` VARCHAR(20) NOT NULL DEFAULT 'citizen',
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_users_username` (`username`),
  INDEX `ix_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 2. Table: waste_reports
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `waste_reports` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `report_uid` VARCHAR(36) NOT NULL UNIQUE,
  `user_id` INT NULL,
  `image_path` VARCHAR(255) NOT NULL,
  `quantity_kg` DECIMAL(8, 2) NOT NULL DEFAULT 1.00,
  `latitude` DECIMAL(10, 7) NOT NULL,
  `longitude` DECIMAL(10, 7) NOT NULL,
  `recorded_at` DATETIME NOT NULL,
  `status` ENUM('PENDING', 'PROCESSED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  `notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_waste_reports_uid` (`report_uid`),
  INDEX `ix_waste_reports_user_id` (`user_id`),
  INDEX `ix_waste_reports_recorded_at` (`recorded_at`),
  INDEX `ix_waste_reports_lat_lng` (`latitude`, `longitude`),
  CONSTRAINT `fk_waste_reports_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 3. Table: detections
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `detections` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `report_id` INT NOT NULL UNIQUE,
  `material_type` VARCHAR(50) NOT NULL,
  `confidence` DECIMAL(5, 4) NOT NULL,
  `condition_grade` VARCHAR(20) NOT NULL,
  `contamination_level` ENUM('LOW', 'MEDIUM', 'HIGH') NOT NULL DEFAULT 'LOW',
  `contamination_pct` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `bounding_boxes` JSON NULL,
  `model_version` VARCHAR(50) NOT NULL DEFAULT 'yolov8n-waste-v1',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_detections_material` (`material_type`),
  CONSTRAINT `fk_detections_report`
    FOREIGN KEY (`report_id`) REFERENCES `waste_reports` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 4. Table: recovery_assessments
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `recovery_assessments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `report_id` INT NOT NULL UNIQUE,
  `recoverability_level` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL,
  `reference_value_min` DECIMAL(10, 2) NOT NULL,
  `reference_value_max` DECIMAL(10, 2) NOT NULL,
  `circularity_score` DECIMAL(5, 2) NOT NULL,
  `recommended_pathway` VARCHAR(100) NOT NULL,
  `calculation_breakdown` JSON NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_recovery_circularity` (`circularity_score`),
  INDEX `ix_recovery_level` (`recoverability_level`),
  CONSTRAINT `fk_recovery_report`
    FOREIGN KEY (`report_id`) REFERENCES `waste_reports` (`id`)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Table: material_reference
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `material_reference` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `material_code` VARCHAR(30) NOT NULL UNIQUE,
  `material_name` VARCHAR(60) NOT NULL,
  `recyclability_level` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'HIGH',
  `base_recyclability` DECIMAL(5, 2) NOT NULL,
  `default_value_min_per_kg` DECIMAL(8, 2) NOT NULL,
  `default_value_max_per_kg` DECIMAL(8, 2) NOT NULL,
  `standard_pathway` VARCHAR(100) NOT NULL,
  `description` TEXT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_material_code` (`material_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. Table: hotspots
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `hotspots` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `cluster_identifier` VARCHAR(50) NOT NULL,
  `centroid_lat` DECIMAL(10, 7) NOT NULL,
  `centroid_lng` DECIMAL(10, 7) NOT NULL,
  `report_count` INT NOT NULL DEFAULT 0,
  `total_quantity_kg` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `primary_waste_type` VARCHAR(50) NOT NULL,
  `severity_score` DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  `radius_meters` DECIMAL(8, 2) NULL,
  `generated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_hotspots_identifier` (`cluster_identifier`),
  INDEX `ix_hotspots_lat_lng` (`centroid_lat`, `centroid_lng`),
  INDEX `ix_hotspots_generated_at` (`generated_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 7. Table: forecasts
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `forecasts` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `target_metric` VARCHAR(50) NOT NULL,
  `horizon_label` VARCHAR(30) NOT NULL,
  `forecast_date` DATE NOT NULL,
  `predicted_value` DECIMAL(10, 2) NOT NULL,
  `lower_bound` DECIMAL(10, 2) NOT NULL,
  `upper_bound` DECIMAL(10, 2) NOT NULL,
  `mae_score` DECIMAL(8, 4) NULL,
  `rmse_score` DECIMAL(8, 4) NULL,
  `model_type` VARCHAR(50) NOT NULL DEFAULT 'ridge_regression',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_forecasts_metric` (`target_metric`),
  INDEX `ix_forecasts_date` (`forecast_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 8. Table: recommendations
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `recommendations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(100) NOT NULL,
  `category` VARCHAR(50) NOT NULL,
  `description` TEXT NOT NULL,
  `impact_level` ENUM('HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'MEDIUM',
  `target_audience` VARCHAR(50) NOT NULL DEFAULT 'Facility Manager',
  `is_active` BOOLEAN NOT NULL DEFAULT TRUE,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `ix_recommendations_category` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
