-- Base de datos del MVP «Workflow de Remates»
-- Regenerado el 2026-12-03 desde la base de desarrollo con mysqldump (MySQL 8), después de la
-- limpieza que dejó como única plantilla REMATE_JUDICIAL v1 (seed 0011, ADR 0018).
--
-- Contiene: la estructura de las 33 tablas, la tabla __drizzle_migrations (migraciones 0000 a
-- 0020 registradas) y los datos de referencia: roles, plantilla REMATE_JUDICIAL v1 activa con sus
-- 12 tareas y dependencias, reglas de notificación con su configuración, y los cuatro usuarios de
-- desarrollo (@grupohouse.local) con sus roles (contraseñas en LEVANTAR-PROYECTO.md).
-- No contiene: sesiones, propiedades, workflows, notificaciones, usuarios sincronizados desde
-- admin_new ni datos de admin_new; las propiedades llegan con el sincronizador.
--
-- SOLO DESARROLLO: las contraseñas de estos usuarios están documentadas en el repositorio.
-- Nunca cargar este archivo en QA ni producción.
--
-- La fuente de verdad sigue siendo el esquema Drizzle y sql/migrations; este archivo
-- es una foto para levantar una base nueva rápido. Borra y recrea las tablas:
-- cárgalo solo en una base vacía o desechable.
--
-- Uso:
--   CREATE DATABASE workflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--   mysql --default-character-set=utf8mb4 -u <usuario> -p workflow < sql/workflow_mvp.sql
-- Guía completa: LEVANTAR-PROYECTO.md en la raíz del repositorio.

--
-- ------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `__drizzle_migrations`
--

DROP TABLE IF EXISTS `__drizzle_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `holidays`
--

DROP TABLE IF EXISTS `holidays`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `holidays` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `holiday_date` date NOT NULL,
  `name` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_inalienable` tinyint(1) NOT NULL DEFAULT '0',
  `source` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_holidays_date` (`holiday_date`),
  KEY `fk_holidays_creator` (`created_by`),
  CONSTRAINT `fk_holidays_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_holidays_source` CHECK ((`source` in (_utf8mb4'BOOSTR',_utf8mb4'MANUAL')))
) ENGINE=InnoDB AUTO_INCREMENT=33 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `login_attempts`
--

DROP TABLE IF EXISTS `login_attempts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_attempts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `succeeded` tinyint(1) NOT NULL,
  `attempted_at` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_login_attempts_email` (`email`,`attempted_at`)
) ENGINE=InnoDB AUTO_INCREMENT=62 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_award_recipients`
--

DROP TABLE IF EXISTS `notification_award_recipients`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_award_recipients` (
  `rule_set_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`rule_set_id`,`user_id`),
  KEY `fk_notification_award_recipients_user` (`user_id`),
  CONSTRAINT `fk_notification_award_recipients_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets` (`id`),
  CONSTRAINT `fk_notification_award_recipients_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_jobs`
--

DROP TABLE IF EXISTS `notification_jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_jobs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `task_instance_id` bigint unsigned DEFAULT NULL,
  `user_id` bigint unsigned NOT NULL,
  `event_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `occurrence_key` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scheduled_at` datetime(6) NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `locked_by` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `locked_until` datetime(6) DEFAULT NULL,
  `attempts` int unsigned NOT NULL DEFAULT '0',
  `last_error` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `workflow_instance_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_jobs_occurrence` (`occurrence_key`),
  KEY `fk_notification_jobs_user` (`user_id`),
  KEY `idx_notification_jobs_due` (`status`,`scheduled_at`),
  KEY `idx_notification_jobs_task` (`task_instance_id`,`status`),
  KEY `idx_notification_jobs_workflow` (`workflow_instance_id`,`status`),
  CONSTRAINT `fk_notification_jobs_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `fk_notification_jobs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_notification_jobs_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `chk_notification_jobs_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'COMPLETED',_utf8mb4'CANCELLED',_utf8mb4'FAILED')))
) ENGINE=InnoDB AUTO_INCREMENT=599 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_outbox`
--

DROP TABLE IF EXISTS `notification_outbox`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_outbox` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_event_id` bigint unsigned NOT NULL,
  `event_type` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `workflow_instance_id` bigint unsigned NOT NULL,
  `task_instance_id` bigint unsigned DEFAULT NULL,
  `payload` json DEFAULT NULL,
  `available_at` datetime(6) NOT NULL,
  `processed_at` datetime(6) DEFAULT NULL,
  `locked_by` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `locked_until` datetime(6) DEFAULT NULL,
  `attempts` int unsigned NOT NULL DEFAULT '0',
  `last_error` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_outbox_event` (`workflow_event_id`),
  KEY `fk_notification_outbox_workflow` (`workflow_instance_id`),
  KEY `fk_notification_outbox_task` (`task_instance_id`),
  KEY `idx_notification_outbox_pending` (`processed_at`,`available_at`),
  KEY `idx_notification_outbox_lease` (`locked_until`),
  CONSTRAINT `fk_notification_outbox_event` FOREIGN KEY (`workflow_event_id`) REFERENCES `workflow_events` (`id`),
  CONSTRAINT `fk_notification_outbox_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `fk_notification_outbox_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `notification_outbox_chk_1` CHECK (json_valid(`payload`))
) ENGINE=InnoDB AUTO_INCREMENT=592 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_rule_set_settings`
--

DROP TABLE IF EXISTS `notification_rule_set_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_rule_set_settings` (
  `rule_set_id` bigint unsigned NOT NULL,
  `daily_digest_minute_of_day` int unsigned NOT NULL DEFAULT '540',
  `is_daily_digest_business_days_only` int unsigned NOT NULL DEFAULT '1',
  `auction_eve_start_minute` int unsigned NOT NULL DEFAULT '900',
  `auction_eve_end_minute` int unsigned NOT NULL DEFAULT '1080',
  `guarantee_briefing_minute_of_day` int unsigned NOT NULL DEFAULT '480',
  PRIMARY KEY (`rule_set_id`),
  CONSTRAINT `fk_notification_rule_set_settings_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets` (`id`),
  CONSTRAINT `chk_notification_rule_set_settings_business_days` CHECK ((`is_daily_digest_business_days_only` in (0,1))),
  CONSTRAINT `chk_notification_rule_set_settings_minutes` CHECK (((`daily_digest_minute_of_day` < 1440) and (`guarantee_briefing_minute_of_day` < 1440) and (`auction_eve_start_minute` < `auction_eve_end_minute`) and (`auction_eve_end_minute` <= 1440)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_rule_sets`
--

DROP TABLE IF EXISTS `notification_rule_sets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_rule_sets` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_template_id` bigint unsigned NOT NULL,
  `version` int unsigned NOT NULL,
  `is_published` int unsigned NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `created_by` bigint unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_rule_sets_template_version` (`workflow_template_id`,`version`),
  KEY `fk_notification_rule_sets_creator` (`created_by`),
  CONSTRAINT `fk_notification_rule_sets_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_notification_rule_sets_template` FOREIGN KEY (`workflow_template_id`) REFERENCES `workflow_templates` (`id`),
  CONSTRAINT `chk_notification_rule_sets_published` CHECK ((`is_published` in (0,1)))
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notification_rules`
--

DROP TABLE IF EXISTS `notification_rules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_rules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `rule_set_id` bigint unsigned NOT NULL,
  `event_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `offset_minutes` int NOT NULL DEFAULT '0',
  `is_enabled` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `is_whatsapp_enabled` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_rules_set_trigger` (`rule_set_id`,`event_type`),
  CONSTRAINT `fk_notification_rules_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets` (`id`),
  CONSTRAINT `chk_notification_rules_enabled` CHECK ((`is_enabled` in (0,1))),
  CONSTRAINT `chk_notification_rules_trigger` CHECK ((`event_type` in (_utf8mb4'TASK_ASSIGNED',_utf8mb4'TASK_REMINDER',_utf8mb4'TASK_ESCALATION',_utf8mb4'TASK_OVERDUE',_utf8mb4'TASK_COMPLETED',_utf8mb4'EVIDENCE_SUBMITTED',_utf8mb4'WORKFLOW_SUSPENDED',_utf8mb4'WORKFLOW_RESUMED',_utf8mb4'WORKFLOW_CANCELLED',_utf8mb4'WORKFLOW_REPROGRAMMED',_utf8mb4'DAILY_DIGEST',_utf8mb4'PARTICIPANT_ASSIGNED',_utf8mb4'PARTICIPANT_UNASSIGNED',_utf8mb4'AUCTION_EVE',_utf8mb4'GUARANTEE_BRIEFING',_utf8mb4'PARTICIPATION_DECLINED',_utf8mb4'AUCTION_AWARDED',_utf8mb4'AUCTION_NOT_AWARDED',_utf8mb4'TASK_SOS'))),
  CONSTRAINT `chk_notification_rules_whatsapp` CHECK ((`is_whatsapp_enabled` in (0,1)))
) ENGINE=InnoDB AUTO_INCREMENT=173 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `event_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `workflow_instance_id` bigint unsigned DEFAULT NULL,
  `task_instance_id` bigint unsigned DEFAULT NULL,
  `deduplication_key` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `read_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notifications_deduplication` (`deduplication_key`),
  KEY `fk_notifications_workflow` (`workflow_instance_id`),
  KEY `idx_notifications_user` (`user_id`,`read_at`,`created_at`),
  KEY `idx_notifications_task` (`task_instance_id`),
  CONSTRAINT `fk_notifications_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_notifications_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=364 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `properties`
--

DROP TABLE IF EXISTS `properties`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `properties` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `admin_new_id` bigint unsigned NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commune` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `region` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `court` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tribunal` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `case_reference` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `auction_at` datetime(6) DEFAULT NULL,
  `guarantee_amount` decimal(18,2) DEFAULT NULL,
  `guarantee_payment_at` datetime(6) DEFAULT NULL,
  `guarantee_window_start` time DEFAULT NULL,
  `guarantee_window_end` time DEFAULT NULL,
  `guarantee_return_at` datetime(6) DEFAULT NULL,
  `balance_payment_at` datetime(6) DEFAULT NULL,
  `source_updated_at` datetime(6) DEFAULT NULL,
  `source_hash` char(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `last_synced_at` datetime(6) NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `auction_bidder_name` text COLLATE utf8mb4_unicode_ci,
  `auction_payer_name` text COLLATE utf8mb4_unicode_ci,
  `assignment_region` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `auction_mode` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `minimum_bid_clp` decimal(18,2) DEFAULT NULL,
  `maximum_bid_clp` decimal(18,2) DEFAULT NULL,
  `auction_video_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_properties_admin_new_id` (`admin_new_id`),
  KEY `idx_properties_auction_at` (`auction_at`),
  CONSTRAINT `chk_properties_bids` CHECK ((((`minimum_bid_clp` is null) or (`minimum_bid_clp` >= 0)) and ((`maximum_bid_clp` is null) or (`maximum_bid_clp` >= 0)))),
  CONSTRAINT `chk_properties_guarantee_amount` CHECK (((`guarantee_amount` is null) or (`guarantee_amount` >= 0)))
) ENGINE=InnoDB AUTO_INCREMENT=133 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `property_source_changes`
--

DROP TABLE IF EXISTS `property_source_changes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `property_source_changes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `property_id` bigint unsigned NOT NULL,
  `change_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `previous_values` json DEFAULT NULL,
  `current_values` json DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `error_message` text COLLATE utf8mb4_unicode_ci,
  `detected_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `processed_at` datetime(6) DEFAULT NULL,
  `processed_by` bigint unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_property_changes_property` (`property_id`,`detected_at`),
  KEY `idx_property_changes_status` (`status`,`detected_at`),
  KEY `fk_property_changes_processed_by` (`processed_by`),
  CONSTRAINT `fk_property_changes_processed_by` FOREIGN KEY (`processed_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_property_changes_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`),
  CONSTRAINT `chk_property_changes_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'PROCESSED',_utf8mb4'FAILED',_utf8mb4'IGNORED'))),
  CONSTRAINT `chk_property_changes_type` CHECK ((`change_type` in (_utf8mb4'PROPERTY_ACCEPTED',_utf8mb4'AUCTION_DATE_CHANGED',_utf8mb4'PROPERTY_DATA_CHANGED',_utf8mb4'NO_LONGER_ACCEPTED'))),
  CONSTRAINT `property_source_changes_chk_1` CHECK (json_valid(`previous_values`)),
  CONSTRAINT `property_source_changes_chk_2` CHECK (json_valid(`current_values`))
) ENGINE=InnoDB AUTO_INCREMENT=375 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `push_deliveries`
--

DROP TABLE IF EXISTS `push_deliveries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `push_deliveries` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `notification_id` bigint unsigned NOT NULL,
  `subscription_id` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `available_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `locked_by` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `locked_until` datetime(6) DEFAULT NULL,
  `attempts` int unsigned NOT NULL DEFAULT '0',
  `last_error` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_push_deliveries_notification_subscription` (`notification_id`,`subscription_id`),
  KEY `idx_push_deliveries_due` (`status`,`available_at`),
  KEY `idx_push_deliveries_lease` (`locked_until`),
  KEY `fk_push_deliveries_subscription` (`subscription_id`),
  CONSTRAINT `fk_push_deliveries_notification` FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`),
  CONSTRAINT `fk_push_deliveries_subscription` FOREIGN KEY (`subscription_id`) REFERENCES `push_subscriptions` (`id`),
  CONSTRAINT `chk_push_deliveries_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'COMPLETED',_utf8mb4'CANCELLED',_utf8mb4'FAILED')))
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `push_subscriptions`
--

DROP TABLE IF EXISTS `push_subscriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `push_subscriptions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `endpoint` varchar(2048) COLLATE utf8mb4_unicode_ci NOT NULL,
  `endpoint_hash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `p256dh` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `auth` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `revoked_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_push_subscriptions_endpoint_hash` (`endpoint_hash`),
  KEY `idx_push_subscriptions_user` (`user_id`,`revoked_at`),
  CONSTRAINT `fk_push_subscriptions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `regions`
--

DROP TABLE IF EXISTS `regions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `regions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_regions_canonical_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_cursors`
--

DROP TABLE IF EXISTS `sync_cursors`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_cursors` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `source_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `last_source_updated_at` datetime(6) DEFAULT NULL,
  `last_source_id` bigint unsigned DEFAULT NULL,
  `last_started_at` datetime(6) DEFAULT NULL,
  `last_completed_at` datetime(6) DEFAULT NULL,
  `last_status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NEVER_RUN',
  `last_error` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sync_cursors_source` (`source_code`),
  CONSTRAINT `chk_sync_cursors_status` CHECK ((`last_status` in (_utf8mb4'NEVER_RUN',_utf8mb4'RUNNING',_utf8mb4'SUCCEEDED',_utf8mb4'FAILED')))
) ENGINE=InnoDB AUTO_INCREMENT=17392 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_executions`
--

DROP TABLE IF EXISTS `sync_executions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_executions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `source_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `started_at` datetime(6) NOT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `records_read` int unsigned NOT NULL DEFAULT '0',
  `records_created` int unsigned NOT NULL DEFAULT '0',
  `records_updated` int unsigned NOT NULL DEFAULT '0',
  `warning_count` int unsigned NOT NULL DEFAULT '0',
  `error_count` int unsigned NOT NULL DEFAULT '0',
  `error_message` text COLLATE utf8mb4_unicode_ci,
  `workflows_started` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idx_sync_executions_source_started` (`source_code`,`started_at`),
  CONSTRAINT `chk_sync_executions_status` CHECK ((`status` in (_utf8mb4'RUNNING',_utf8mb4'SUCCEEDED',_utf8mb4'PARTIAL',_utf8mb4'FAILED')))
) ENGINE=InnoDB AUTO_INCREMENT=17392 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `sync_issues`
--

DROP TABLE IF EXISTS `sync_issues`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sync_issues` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `sync_execution_id` bigint unsigned NOT NULL,
  `admin_new_id` bigint unsigned DEFAULT NULL,
  `severity` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_sync_issues_execution` (`sync_execution_id`),
  CONSTRAINT `fk_sync_issues_execution` FOREIGN KEY (`sync_execution_id`) REFERENCES `sync_executions` (`id`),
  CONSTRAINT `chk_sync_issues_severity` CHECK ((`severity` in (_utf8mb4'WARNING',_utf8mb4'ERROR')))
) ENGINE=InnoDB AUTO_INCREMENT=1233 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `task_definitions`
--

DROP TABLE IF EXISTS `task_definitions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_definitions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_template_id` bigint unsigned NOT NULL,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `responsible_role` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `display_order` int NOT NULL DEFAULT '0',
  `requires_evidence` tinyint(1) NOT NULL DEFAULT '0',
  `due_reference` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TASK_ACTIVATED_AT',
  `due_offset_minutes` int NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `due_offset_days` int NOT NULL DEFAULT '3',
  `diagram_x` int DEFAULT NULL,
  `diagram_y` int DEFAULT NULL,
  `evidence_form` json DEFAULT NULL,
  `alert_reference` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `alert_offset_minutes` int DEFAULT NULL,
  `escalation_reference` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `escalation_offset_minutes` int DEFAULT NULL,
  `allows_sos` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_task_definitions_code` (`workflow_template_id`,`code`),
  CONSTRAINT `fk_task_definitions_template` FOREIGN KEY (`workflow_template_id`) REFERENCES `workflow_templates` (`id`),
  CONSTRAINT `chk_task_definitions_alert` CHECK ((((`alert_reference` is null) = (`alert_offset_minutes` is null)) and ((`alert_reference` is null) or (`alert_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))))),
  CONSTRAINT `chk_task_definitions_due_reference` CHECK ((`due_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))),
  CONSTRAINT `chk_task_definitions_escalation` CHECK ((((`escalation_reference` is null) = (`escalation_offset_minutes` is null)) and ((`escalation_reference` is null) or (`escalation_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))))),
  CONSTRAINT `chk_task_definitions_role` CHECK ((`responsible_role` in (_utf8mb4'ADMIN',_utf8mb4'MANAGER',_utf8mb4'BIDDER',_utf8mb4'LEGAL_REVIEWER'))),
  CONSTRAINT `task_definitions_chk_1` CHECK (json_valid(`evidence_form`))
) ENGINE=InnoDB AUTO_INCREMENT=107 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `task_dependencies`
--

DROP TABLE IF EXISTS `task_dependencies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_dependencies` (
  `task_definition_id` bigint unsigned NOT NULL,
  `depends_on_task_definition_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`task_definition_id`,`depends_on_task_definition_id`),
  KEY `idx_task_dependencies_parent` (`depends_on_task_definition_id`),
  CONSTRAINT `fk_task_dependencies_parent` FOREIGN KEY (`depends_on_task_definition_id`) REFERENCES `task_definitions` (`id`),
  CONSTRAINT `fk_task_dependencies_task` FOREIGN KEY (`task_definition_id`) REFERENCES `task_definitions` (`id`),
  CONSTRAINT `chk_task_dependencies_not_self` CHECK ((`task_definition_id` <> `depends_on_task_definition_id`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `task_evidence_photos`
--

DROP TABLE IF EXISTS `task_evidence_photos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_evidence_photos` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `task_instance_id` bigint unsigned NOT NULL,
  `uploaded_by` bigint unsigned NOT NULL,
  `mime_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_bytes` int unsigned NOT NULL,
  `bytes` mediumblob NOT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `idx_task_evidence_photos_task` (`task_instance_id`),
  KEY `fk_task_evidence_photos_uploader` (`uploaded_by`),
  CONSTRAINT `fk_task_evidence_photos_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `fk_task_evidence_photos_uploader` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_task_evidence_photos_mime` CHECK ((`mime_type` in (_utf8mb4'image/jpeg',_utf8mb4'image/png',_utf8mb4'image/webp'))),
  CONSTRAINT `chk_task_evidence_photos_size` CHECK ((`size_bytes` between 1 and 5242880))
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `task_evidence_submissions`
--

DROP TABLE IF EXISTS `task_evidence_submissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_evidence_submissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `task_instance_id` bigint unsigned NOT NULL,
  `submitted_by` bigint unsigned NOT NULL,
  `form_data` json NOT NULL,
  `submitted_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_task_evidence_task` (`task_instance_id`),
  KEY `fk_task_evidence_submitter` (`submitted_by`),
  CONSTRAINT `fk_task_evidence_submitter` FOREIGN KEY (`submitted_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_task_evidence_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `task_evidence_submissions_chk_1` CHECK (json_valid(`form_data`))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `task_instances`
--

DROP TABLE IF EXISTS `task_instances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `task_instances` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_instance_id` bigint unsigned NOT NULL,
  `task_definition_id` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'BLOCKED',
  `assigned_user_id` bigint unsigned DEFAULT NULL,
  `backup_user_id` bigint unsigned DEFAULT NULL,
  `due_at` datetime(6) DEFAULT NULL,
  `due_reference_at` datetime(6) DEFAULT NULL,
  `activated_at` datetime(6) DEFAULT NULL,
  `started_at` datetime(6) DEFAULT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `completed_by` bigint unsigned DEFAULT NULL,
  `lock_version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `status_before_suspension` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `due_reference` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'TASK_ACTIVATED_AT',
  `due_offset_days` int NOT NULL DEFAULT '3',
  `due_offset_minutes` int NOT NULL DEFAULT '0',
  `alert_reference` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `alert_offset_minutes` int DEFAULT NULL,
  `escalation_reference` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `escalation_offset_minutes` int DEFAULT NULL,
  `alert_at` datetime(6) DEFAULT NULL,
  `escalation_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_task_instances_definition` (`workflow_instance_id`,`task_definition_id`),
  KEY `fk_task_instances_definition` (`task_definition_id`),
  KEY `fk_task_instances_completed_by` (`completed_by`),
  KEY `idx_task_instances_assignee` (`assigned_user_id`,`status`,`due_at`),
  KEY `idx_task_instances_backup` (`backup_user_id`,`status`,`due_at`),
  KEY `idx_task_instances_workflow` (`workflow_instance_id`,`status`),
  CONSTRAINT `fk_task_instances_assignee` FOREIGN KEY (`assigned_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_task_instances_backup` FOREIGN KEY (`backup_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_task_instances_completed_by` FOREIGN KEY (`completed_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_task_instances_definition` FOREIGN KEY (`task_definition_id`) REFERENCES `task_definitions` (`id`),
  CONSTRAINT `fk_task_instances_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `chk_task_instances_alert` CHECK ((((`alert_reference` is null) = (`alert_offset_minutes` is null)) and ((`alert_reference` is null) or (`alert_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))))),
  CONSTRAINT `chk_task_instances_due_reference` CHECK ((`due_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))),
  CONSTRAINT `chk_task_instances_escalation` CHECK ((((`escalation_reference` is null) = (`escalation_offset_minutes` is null)) and ((`escalation_reference` is null) or (`escalation_reference` in (_utf8mb4'TASK_ACTIVATED_AT',_utf8mb4'AUCTION_AT',_utf8mb4'GUARANTEE_PAYMENT_AT',_utf8mb4'GUARANTEE_RETURN_AT',_utf8mb4'BALANCE_PAYMENT_AT',_utf8mb4'GUARANTEE_WINDOW_START',_utf8mb4'GUARANTEE_WINDOW_END',_utf8mb4'AUCTION_DAY'))))),
  CONSTRAINT `chk_task_instances_status` CHECK ((`status` in (_utf8mb4'BLOCKED',_utf8mb4'READY',_utf8mb4'IN_PROGRESS',_utf8mb4'SUSPENDED',_utf8mb4'COMPLETED',_utf8mb4'CANCELLED'))),
  CONSTRAINT `chk_task_instances_suspension` CHECK (((`status` = _utf8mb4'SUSPENDED') = (`status_before_suspension` is not null)))
) ENGINE=InnoDB AUTO_INCREMENT=421 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `user_id` bigint unsigned NOT NULL,
  `role_id` bigint unsigned NOT NULL,
  `assigned_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `assigned_by` bigint unsigned DEFAULT NULL,
  PRIMARY KEY (`user_id`,`role_id`),
  KEY `fk_user_roles_assigned_by` (`assigned_by`),
  KEY `idx_user_roles_role` (`role_id`),
  CONSTRAINT `fk_user_roles_assigned_by` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `user_sessions`
--

DROP TABLE IF EXISTS `user_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_sessions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `token_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expires_at` datetime(6) NOT NULL,
  `revoked_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_sessions_token_hash` (`token_hash`),
  KEY `idx_user_sessions_user` (`user_id`,`expires_at`),
  CONSTRAINT `fk_user_sessions_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=48 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `rut` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `admin_new_user_id` int unsigned DEFAULT NULL,
  `region_id` bigint unsigned DEFAULT NULL,
  `whatsapp_phone` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_admin_new_user_id` (`admin_new_user_id`),
  KEY `idx_users_region` (`region_id`),
  CONSTRAINT `fk_users_region` FOREIGN KEY (`region_id`) REFERENCES `regions` (`id`),
  CONSTRAINT `chk_users_status` CHECK ((`status` in (_utf8mb4'ACTIVE',_utf8mb4'INACTIVE',_utf8mb4'BLOCKED'))),
  CONSTRAINT `chk_users_whatsapp_phone` CHECK (((`whatsapp_phone` is null) or regexp_like(`whatsapp_phone`,_utf8mb4'^[0-9]{8,15}$')))
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `whatsapp_messages`
--

DROP TABLE IF EXISTS `whatsapp_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `whatsapp_messages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `notification_id` bigint unsigned DEFAULT NULL,
  `workflow_instance_id` bigint unsigned DEFAULT NULL,
  `event_type` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `document_key` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `destination` varchar(15) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `available_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `locked_by` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `locked_until` datetime(6) DEFAULT NULL,
  `attempts` int unsigned NOT NULL DEFAULT '0',
  `provider_message_id` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `last_error` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deduplication_key` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_whatsapp_messages_deduplication` (`deduplication_key`),
  KEY `fk_whatsapp_messages_notification` (`notification_id`),
  KEY `fk_whatsapp_messages_workflow` (`workflow_instance_id`),
  KEY `idx_whatsapp_messages_due` (`status`,`available_at`),
  KEY `idx_whatsapp_messages_lease` (`locked_until`),
  KEY `idx_whatsapp_messages_user` (`user_id`,`created_at`),
  CONSTRAINT `fk_whatsapp_messages_notification` FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`),
  CONSTRAINT `fk_whatsapp_messages_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_whatsapp_messages_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `chk_whatsapp_messages_destination` CHECK (((`destination` is null) or regexp_like(`destination`,_utf8mb4'^[0-9]{8,15}$'))),
  CONSTRAINT `chk_whatsapp_messages_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'COMPLETED',_utf8mb4'CANCELLED',_utf8mb4'FAILED')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_events`
--

DROP TABLE IF EXISTS `workflow_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_instance_id` bigint unsigned NOT NULL,
  `task_instance_id` bigint unsigned DEFAULT NULL,
  `actor_user_id` bigint unsigned DEFAULT NULL,
  `event_type` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `event_source` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` json DEFAULT NULL,
  `occurred_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `occurrence_key` varchar(190) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_workflow_events_occurrence` (`occurrence_key`),
  KEY `idx_workflow_events_instance` (`workflow_instance_id`,`occurred_at`),
  KEY `idx_workflow_events_task` (`task_instance_id`,`occurred_at`),
  KEY `idx_workflow_events_actor` (`actor_user_id`,`occurred_at`),
  CONSTRAINT `fk_workflow_events_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_workflow_events_instance` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `fk_workflow_events_task` FOREIGN KEY (`task_instance_id`) REFERENCES `task_instances` (`id`),
  CONSTRAINT `chk_workflow_events_source` CHECK ((`event_source` in (_utf8mb4'USER',_utf8mb4'SYSTEM',_utf8mb4'SYNC'))),
  CONSTRAINT `workflow_events_chk_1` CHECK (json_valid(`details`))
) ENGINE=InnoDB AUTO_INCREMENT=731 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_instances`
--

DROP TABLE IF EXISTS `workflow_instances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_instances` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `property_id` bigint unsigned NOT NULL,
  `workflow_template_id` bigint unsigned NOT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `started_at` datetime(6) NOT NULL,
  `suspended_at` datetime(6) DEFAULT NULL,
  `cancelled_at` datetime(6) DEFAULT NULL,
  `completed_at` datetime(6) DEFAULT NULL,
  `lock_version` int unsigned NOT NULL DEFAULT '1',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_workflow_instances_property` (`property_id`),
  KEY `fk_workflow_instances_template` (`workflow_template_id`),
  KEY `idx_workflow_instances_status` (`status`,`started_at`),
  CONSTRAINT `fk_workflow_instances_property` FOREIGN KEY (`property_id`) REFERENCES `properties` (`id`),
  CONSTRAINT `fk_workflow_instances_template` FOREIGN KEY (`workflow_template_id`) REFERENCES `workflow_templates` (`id`),
  CONSTRAINT `chk_workflow_instances_status` CHECK ((`status` in (_utf8mb4'ACTIVE',_utf8mb4'SUSPENDED',_utf8mb4'CANCELLED',_utf8mb4'COMPLETED')))
) ENGINE=InnoDB AUTO_INCREMENT=29 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_notification_rule_sets`
--

DROP TABLE IF EXISTS `workflow_notification_rule_sets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_notification_rule_sets` (
  `workflow_instance_id` bigint unsigned NOT NULL,
  `rule_set_id` bigint unsigned NOT NULL,
  `assigned_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`workflow_instance_id`),
  KEY `fk_workflow_notification_rules_set` (`rule_set_id`),
  CONSTRAINT `fk_workflow_notification_rules_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets` (`id`),
  CONSTRAINT `fk_workflow_notification_rules_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_participants`
--

DROP TABLE IF EXISTS `workflow_participants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_participants` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_instance_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `participant_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assignment_type` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `valid_from` datetime(6) NOT NULL,
  `valid_to` datetime(6) DEFAULT NULL,
  `assigned_by` bigint unsigned DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`id`),
  KEY `fk_workflow_participants_assigner` (`assigned_by`),
  KEY `idx_workflow_participants_current` (`workflow_instance_id`,`participant_type`,`assignment_type`,`valid_to`),
  KEY `idx_workflow_participants_user` (`user_id`,`valid_to`),
  CONSTRAINT `fk_workflow_participants_assigner` FOREIGN KEY (`assigned_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_workflow_participants_instance` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `fk_workflow_participants_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_workflow_participants_assignment` CHECK ((`assignment_type` in (_utf8mb4'PRIMARY',_utf8mb4'BACKUP'))),
  CONSTRAINT `chk_workflow_participants_dates` CHECK (((`valid_to` is null) or (`valid_to` >= `valid_from`))),
  CONSTRAINT `chk_workflow_participants_type` CHECK ((`participant_type` in (_utf8mb4'MANAGER',_utf8mb4'BIDDER',_utf8mb4'LEGAL_REVIEWER')))
) ENGINE=InnoDB AUTO_INCREMENT=70 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_reprogrammings`
--

DROP TABLE IF EXISTS `workflow_reprogrammings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_reprogrammings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `workflow_instance_id` bigint unsigned NOT NULL,
  `source_change_id` bigint unsigned DEFAULT NULL,
  `previous_auction_at` datetime(6) DEFAULT NULL,
  `new_auction_at` datetime(6) DEFAULT NULL,
  `origin` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` text COLLATE utf8mb4_unicode_ci,
  `requested_by` bigint unsigned DEFAULT NULL,
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `error_message` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `applied_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_workflow_reprogrammings_change` (`source_change_id`),
  KEY `fk_workflow_reprogrammings_requester` (`requested_by`),
  KEY `idx_workflow_reprogrammings_instance` (`workflow_instance_id`,`created_at`),
  KEY `idx_workflow_reprogrammings_status` (`status`,`created_at`),
  CONSTRAINT `fk_workflow_reprogrammings_change` FOREIGN KEY (`source_change_id`) REFERENCES `property_source_changes` (`id`),
  CONSTRAINT `fk_workflow_reprogrammings_instance` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances` (`id`),
  CONSTRAINT `fk_workflow_reprogrammings_requester` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_workflow_reprogrammings_origin` CHECK ((`origin` in (_utf8mb4'SYNC',_utf8mb4'USER'))),
  CONSTRAINT `chk_workflow_reprogrammings_status` CHECK ((`status` in (_utf8mb4'PENDING',_utf8mb4'APPLIED',_utf8mb4'FAILED',_utf8mb4'CANCELLED')))
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `workflow_templates`
--

DROP TABLE IF EXISTS `workflow_templates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_templates` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `version` int unsigned NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `status` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PUBLISHED',
  `created_by` bigint unsigned DEFAULT NULL,
  `published_by` bigint unsigned DEFAULT NULL,
  `published_at` datetime(6) DEFAULT NULL,
  `archived_by` bigint unsigned DEFAULT NULL,
  `archived_at` datetime(6) DEFAULT NULL,
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `deadline_day_kind` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CALENDAR',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_workflow_templates_code_version` (`code`,`version`),
  KEY `fk_workflow_templates_creator` (`created_by`),
  KEY `fk_workflow_templates_publisher` (`published_by`),
  KEY `fk_workflow_templates_archiver` (`archived_by`),
  CONSTRAINT `fk_workflow_templates_archiver` FOREIGN KEY (`archived_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_workflow_templates_creator` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_workflow_templates_publisher` FOREIGN KEY (`published_by`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_workflow_templates_active_published` CHECK (((`is_active` = 0) or (`status` = _utf8mb4'PUBLISHED'))),
  CONSTRAINT `chk_workflow_templates_day_kind` CHECK ((`deadline_day_kind` in (_utf8mb4'CALENDAR',_utf8mb4'BUSINESS'))),
  CONSTRAINT `chk_workflow_templates_status` CHECK ((`status` in (_utf8mb4'DRAFT',_utf8mb4'PUBLISHED',_utf8mb4'ARCHIVED')))
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed

--
-- ------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Dumping data for table `__drizzle_migrations`
--

LOCK TABLES `__drizzle_migrations` WRITE;
/*!40000 ALTER TABLE `__drizzle_migrations` DISABLE KEYS */;
INSERT INTO `__drizzle_migrations` VALUES (1,'b485a11d836e879cd458584952ebdf55a40374b77ac6886a00209eecba16a283',1794506362367);
INSERT INTO `__drizzle_migrations` VALUES (2,'2c24fb9c8c7fd4fa92d5ee2fc1b5bbc91e9b8078fac5d64bbf81a51998849305',1794510447031);
INSERT INTO `__drizzle_migrations` VALUES (3,'d261efb18a7ef075952efc5f006f2f6e1641a75afbb6553d9254e5e623558b77',1794513844081);
INSERT INTO `__drizzle_migrations` VALUES (4,'70faa4d8aa2f81c5f6bb1864bffd8ddbd89eef4f56ba0e4134f8002959c2bec7',1794575961615);
INSERT INTO `__drizzle_migrations` VALUES (5,'bae83910ce6f7e1183551252632bfa7fcd0e35c10e0881f348ea25ae8e7642ce',1794585673575);
INSERT INTO `__drizzle_migrations` VALUES (6,'4008a6e17aa47b8b3bd366e7a52c39217ceaa2b52c1935a8c67c2ff9049ee79b',1794938823629);
INSERT INTO `__drizzle_migrations` VALUES (7,'5a79c031ce60584fdbaf8b107a026d06ed237b04855e6e58ce279244a746757b',1795015573789);
INSERT INTO `__drizzle_migrations` VALUES (8,'bb313ad0ea33431e05bea448e06b09a98726cf73306dd040bfa3a498a49e1c6f',1795019000000);
INSERT INTO `__drizzle_migrations` VALUES (9,'04495b45e133e341f33ca91f5630696f69cb330c2fc0bc66e879ede64f118e9f',1795183850000);
INSERT INTO `__drizzle_migrations` VALUES (10,'1c1c446827e1e28628b7a50f45395e3df0d1e49351ac9d32188e71df97811417',1795192800000);
INSERT INTO `__drizzle_migrations` VALUES (11,'ae6bd925a1a6e1834bea760b32d4871e586fc73bb3ddc7d868f76192cbd9fecb',1795196400000);
INSERT INTO `__drizzle_migrations` VALUES (12,'f86136e066cf7e0c50907c7992ae57176a95da52f75979ab17b819e8e7db75c3',1795200000000);
INSERT INTO `__drizzle_migrations` VALUES (13,'b94077e9d2a947190d7c39550a79d228c1231b02ae95a0cd6ce9dee1084ae96c',1795445956000);
INSERT INTO `__drizzle_migrations` VALUES (14,'940871ac59850dcd9a075e4bac4f4bb3f7ddb26062c1c5e04fc59a0cdd92cd34',1795452000000);
INSERT INTO `__drizzle_migrations` VALUES (15,'4c7429f18a1c25fdcdeccf68aba12155a456a0426573100b6538c2c34ced7450',1795950000000);
INSERT INTO `__drizzle_migrations` VALUES (16,'03571cda33ce51677654cdc1f8ef18deb2dd01f37e4199b3a3f03e9b8ada5fbe',1796000000000);
INSERT INTO `__drizzle_migrations` VALUES (17,'45372f6bcd6e44b7b59a45ada8d830198e8840eaf4b98e90b308e14401ad56f5',1796000100000);
INSERT INTO `__drizzle_migrations` VALUES (18,'16f6251fd45c970493f36891612987a755672de80d3a45cafc59a5fca22c1947',1796000200000);
INSERT INTO `__drizzle_migrations` VALUES (19,'a2bb95d4c78587b80590966c65352009193880adf5b20e9ff9cc14fa1c1c93f3',1796000300000);
INSERT INTO `__drizzle_migrations` VALUES (20,'08ea579ea8d8e843e5254f8bc1283e898784aff9fba1cc138053efc1ed75d523',1796000400000);
INSERT INTO `__drizzle_migrations` VALUES (21,'05b16353c9b9e278d087db66ac631025ae1dd4b6b84f101a46dab53d54a90886',1796000500000);
/*!40000 ALTER TABLE `__drizzle_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'ADMIN','Administrador','2026-11-12 15:01:14.325016');
INSERT INTO `roles` VALUES (2,'MANAGER','Gestor de remates','2026-11-12 15:01:14.325016');
INSERT INTO `roles` VALUES (3,'BIDDER','Responsable de participación','2026-11-12 15:01:14.325016');
INSERT INTO `roles` VALUES (4,'LEGAL_REVIEWER','Responsable de revisión legal','2026-11-12 15:01:14.325016');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `workflow_templates`
--

LOCK TABLES `workflow_templates` WRITE;
/*!40000 ALTER TABLE `workflow_templates` DISABLE KEYS */;
INSERT INTO `workflow_templates` VALUES (8,'REMATE_JUDICIAL','Remate judicial',1,1,'2026-12-03 23:17:22.805979','PUBLISHED',NULL,NULL,NULL,NULL,NULL,'2026-12-03 23:17:22.805979','BUSINESS');
/*!40000 ALTER TABLE `workflow_templates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `task_definitions`
--

LOCK TABLES `task_definitions` WRITE;
/*!40000 ALTER TABLE `task_definitions` DISABLE KEYS */;
INSERT INTO `task_definitions` VALUES (92,8,'ACCEPT_PROPERTY','Aceptar propiedad','Confirmar la aceptación de la propiedad en admin_new.','ADMIN',1,0,'TASK_ACTIVATED_AT',0,'2026-12-03 23:17:22.808909',3,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0);
INSERT INTO `task_definitions` VALUES (93,8,'ASSIGN_MANAGER_AND_BIDDER','Asignar gestor y postor','Definir el gestor y el postor responsables del remate.','ADMIN',2,0,'TASK_ACTIVATED_AT',0,'2026-12-03 23:17:22.808909',3,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0);
INSERT INTO `task_definitions` VALUES (94,8,'GUARANTEE_REVIEW','Revisión de garantía','Revisar los antecedentes y decidir si se participa del remate antes de pagar la garantía.','LEGAL_REVIEWER',3,1,'GUARANTEE_WINDOW_START',30,'2026-12-03 23:17:22.808909',0,NULL,NULL,'{\"fields\": [{\"name\": \"decision\", \"type\": \"CHOICE\", \"label\": \"Decisión\", \"options\": [{\"label\": \"Participa\", \"value\": \"PARTICIPATE\"}, {\"label\": \"No participa\", \"value\": \"DO_NOT_PARTICIPATE\", \"effect\": \"SUSPEND_WORKFLOW\"}], \"isRequired\": true}, {\"name\": \"reason\", \"type\": \"LONG_TEXT\", \"label\": \"Motivo (si no participa)\", \"isRequired\": false}]}','GUARANTEE_WINDOW_START',0,'GUARANTEE_WINDOW_START',30,0);
INSERT INTO `task_definitions` VALUES (95,8,'GENERATE_VALE_VISTA_LETTER_AND_FORM','Generar carta Vale Vista y formulario','Preparar la carta para solicitar el Vale Vista y el formulario para presentar la garantía.','ADMIN',4,0,'GUARANTEE_WINDOW_END',0,'2026-12-03 23:17:22.808909',0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0);
INSERT INTO `task_definitions` VALUES (96,8,'SEND_LETTER_TO_GENERAL_MANAGER','Enviar carta al gerente general','Enviar la carta al gerente general.','ADMIN',5,0,'GUARANTEE_WINDOW_END',0,'2026-12-03 23:17:22.808909',0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,0);
INSERT INTO `task_definitions` VALUES (97,8,'SEND_LETTER_TO_BANK','Gerente general envía carta al banco','Confirmar el envío de la carta al banco.','ADMIN',6,0,'GUARANTEE_WINDOW_END',-60,'2026-12-03 23:17:22.808909',0,NULL,NULL,NULL,NULL,NULL,'GUARANTEE_WINDOW_END',-30,0);
INSERT INTO `task_definitions` VALUES (98,8,'COLLECT_VALE_VISTA','Retirar Vale Vista','Retirar el Vale Vista y registrar sus datos.','MANAGER',7,1,'GUARANTEE_WINDOW_END',-30,'2026-12-03 23:17:22.808909',0,NULL,NULL,'{\"fields\": [{\"name\": \"bank\", \"type\": \"TEXT\", \"label\": \"Banco\", \"isRequired\": true}, {\"name\": \"valeVistaNumber\", \"type\": \"TEXT\", \"label\": \"N° de Vale Vista\", \"isRequired\": true}, {\"name\": \"amountClp\", \"type\": \"AMOUNT_CLP\", \"label\": \"Monto (pesos)\", \"isRequired\": true}], \"requiresPhoto\": true, \"notifyLegalOnSubmit\": true}',NULL,NULL,'GUARANTEE_WINDOW_END',-10,0);
INSERT INTO `task_definitions` VALUES (99,8,'CONSIGN_GUARANTEE','Consignar garantía','Consignar la garantía para participar en el remate.','LEGAL_REVIEWER',8,0,'GUARANTEE_WINDOW_END',0,'2026-12-03 23:17:22.808909',0,NULL,NULL,NULL,'GUARANTEE_WINDOW_END',-30,'GUARANTEE_WINDOW_END',0,0);
INSERT INTO `task_definitions` VALUES (100,8,'DELIVER_TO_COURT_AND_RECORD_EVIDENCE','Entregar Vale Vista y Formulario al tribunal','Entregar el Vale Vista y el formulario al tribunal y registrar la recepción.','MANAGER',9,1,'GUARANTEE_WINDOW_END',0,'2026-12-03 23:17:22.808909',0,NULL,NULL,'{\"fields\": [{\"name\": \"deliveredOn\", \"type\": \"DATE\", \"label\": \"Fecha de entrega\", \"isRequired\": true}, {\"name\": \"receivedBy\", \"type\": \"TEXT\", \"label\": \"Recibido por\", \"isRequired\": true}, {\"name\": \"notes\", \"type\": \"LONG_TEXT\", \"label\": \"Observaciones\", \"isRequired\": false}], \"requiresPhoto\": true}',NULL,NULL,'GUARANTEE_WINDOW_END',10,0);
INSERT INTO `task_definitions` VALUES (101,8,'PARTICIPATION_REVIEW','Revisión de participación','Confirmar el día del remate si se participa.','LEGAL_REVIEWER',10,1,'AUCTION_DAY',570,'2026-12-03 23:17:22.808909',0,NULL,NULL,'{\"fields\": [{\"name\": \"decision\", \"type\": \"CHOICE\", \"label\": \"Decisión\", \"options\": [{\"label\": \"Participa\", \"value\": \"PARTICIPATE\"}, {\"label\": \"No participa\", \"value\": \"DO_NOT_PARTICIPATE\", \"effect\": \"SUSPEND_WORKFLOW\"}], \"isRequired\": true}, {\"name\": \"reason\", \"type\": \"LONG_TEXT\", \"label\": \"Motivo (si no participa)\", \"isRequired\": false}]}','AUCTION_DAY',540,'AUCTION_DAY',570,0);
INSERT INTO `task_definitions` VALUES (102,8,'PREPARE_PARTICIPATION_AND_ALERTS','Preparar participación','Confirmar que todo está listo para participar o informar un problema (SOS).','BIDDER',11,0,'AUCTION_AT',-50,'2026-12-03 23:17:22.808909',0,NULL,NULL,NULL,'AUCTION_AT',-60,'AUCTION_AT',-50,1);
INSERT INTO `task_definitions` VALUES (103,8,'PARTICIPATE_AND_RECORD_RESULT','Ingresar, participar y registrar remate','Participar en el remate y registrar su resultado.','BIDDER',12,1,'AUCTION_AT',-20,'2026-12-03 23:17:22.808909',0,NULL,NULL,'{\"fields\": [{\"name\": \"bidderCount\", \"type\": \"INTEGER\", \"label\": \"Cantidad de postores\", \"isRequired\": true}, {\"name\": \"outcome\", \"type\": \"CHOICE\", \"label\": \"Resultado\", \"options\": [{\"label\": \"Adjudicado\", \"value\": \"AWARDED\"}, {\"label\": \"No adjudicado\", \"value\": \"NOT_AWARDED\"}], \"isRequired\": true}, {\"name\": \"awardedAmountClp\", \"type\": \"AMOUNT_CLP\", \"label\": \"Monto adjudicado (pesos)\", \"isRequired\": false}, {\"name\": \"notes\", \"type\": \"LONG_TEXT\", \"label\": \"Observaciones\", \"isRequired\": false}]}',NULL,NULL,'AUCTION_AT',-20,0);
/*!40000 ALTER TABLE `task_definitions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `task_dependencies`
--

LOCK TABLES `task_dependencies` WRITE;
/*!40000 ALTER TABLE `task_dependencies` DISABLE KEYS */;
INSERT INTO `task_dependencies` VALUES (93,92);
INSERT INTO `task_dependencies` VALUES (94,93);
INSERT INTO `task_dependencies` VALUES (95,94);
INSERT INTO `task_dependencies` VALUES (96,95);
INSERT INTO `task_dependencies` VALUES (97,96);
INSERT INTO `task_dependencies` VALUES (98,97);
INSERT INTO `task_dependencies` VALUES (99,98);
INSERT INTO `task_dependencies` VALUES (100,99);
INSERT INTO `task_dependencies` VALUES (101,100);
INSERT INTO `task_dependencies` VALUES (102,101);
INSERT INTO `task_dependencies` VALUES (103,102);
/*!40000 ALTER TABLE `task_dependencies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `notification_rule_sets`
--

LOCK TABLES `notification_rule_sets` WRITE;
/*!40000 ALTER TABLE `notification_rule_sets` DISABLE KEYS */;
INSERT INTO `notification_rule_sets` VALUES (13,8,1,1,'2026-12-03 23:17:22.816690',NULL);
/*!40000 ALTER TABLE `notification_rule_sets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `notification_rules`
--

LOCK TABLES `notification_rules` WRITE;
/*!40000 ALTER TABLE `notification_rules` DISABLE KEYS */;
INSERT INTO `notification_rules` VALUES (142,13,'EVIDENCE_SUBMITTED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (143,13,'TASK_ASSIGNED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (144,13,'TASK_COMPLETED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (145,13,'TASK_ESCALATION',1440,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (146,13,'TASK_OVERDUE',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (147,13,'TASK_REMINDER',2880,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (148,13,'WORKFLOW_CANCELLED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (149,13,'WORKFLOW_REPROGRAMMED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (150,13,'WORKFLOW_RESUMED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (151,13,'WORKFLOW_SUSPENDED',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (152,13,'DAILY_DIGEST',0,1,'2026-12-03 23:17:22.819253',0);
INSERT INTO `notification_rules` VALUES (153,13,'PARTICIPANT_ASSIGNED',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (154,13,'PARTICIPANT_UNASSIGNED',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (155,13,'AUCTION_EVE',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (156,13,'GUARANTEE_BRIEFING',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (157,13,'PARTICIPATION_DECLINED',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (158,13,'AUCTION_AWARDED',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (159,13,'AUCTION_NOT_AWARDED',0,1,'2026-12-03 23:17:22.819253',1);
INSERT INTO `notification_rules` VALUES (160,13,'TASK_SOS',0,1,'2026-12-03 23:17:22.819253',1);
/*!40000 ALTER TABLE `notification_rules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping data for table `notification_rule_set_settings`
--

LOCK TABLES `notification_rule_set_settings` WRITE;
/*!40000 ALTER TABLE `notification_rule_set_settings` DISABLE KEYS */;
INSERT INTO `notification_rule_set_settings` VALUES (13,540,1,900,1080,480);
/*!40000 ALTER TABLE `notification_rule_set_settings` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed

--
-- ------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Dumping data for table `users`
--
-- WHERE:  email LIKE '%@grupohouse.local'

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Administrador','admin@grupohouse.local','$2b$12$MCcMQnTVj1T1mKNh/67yo.i97ssC3zhiutsWg9YmdpCIKfEcQWBI.','ACTIVE','2026-11-12 19:24:51.333257','2026-11-12 19:24:51.333257',NULL,NULL,NULL,NULL);
INSERT INTO `users` VALUES (4,'Gestor Demo','gestor.demo@grupohouse.local','$2b$12$PaWO2xVsjNQgc0qGma20/OjbkeOFnoKct.eqOc3G0NBneGwZEyhiK','ACTIVE','2026-11-13 12:59:18.066770','2026-11-18 20:52:22.237000',NULL,NULL,NULL,NULL);
INSERT INTO `users` VALUES (5,'Postor Demo','postor.demo@grupohouse.local','$2b$12$RsEcJwVLtCyABcjoGxe5Guu1WCPlXxinJWo6tk0bI/nW41C6RGa4m','ACTIVE','2026-11-13 12:59:18.839865','2026-11-13 12:59:18.839865',NULL,NULL,NULL,NULL);
INSERT INTO `users` VALUES (6,'Legal Demo','legal.demo@grupohouse.local','$2b$12$BfinWUi0ERRC2VhAjoTsYemLoo/QB.PSSis8UgNbUM9Ynybi.Jbri','ACTIVE','2026-11-13 12:59:19.599264','2026-11-18 19:42:16.807000',NULL,NULL,NULL,NULL);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed

--
-- ------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Dumping data for table `user_roles`
--
-- WHERE:  user_id IN (1,4,5,6)

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES (1,1,'2026-11-12 19:24:51.343000',NULL);
INSERT INTO `user_roles` VALUES (4,2,'2026-11-13 12:59:18.070000',1);
INSERT INTO `user_roles` VALUES (5,3,'2026-11-13 12:59:18.841000',1);
INSERT INTO `user_roles` VALUES (6,4,'2026-11-13 12:59:19.601000',1);
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed
