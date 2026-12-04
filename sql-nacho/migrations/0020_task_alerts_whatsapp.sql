-- Alertas por tarea, mensajes especiales y canal WhatsApp (ADR 0017 y 0018).
-- Ambiente: desarrollo local primero; QA y producción requieren revisión y aprobación.
-- notification_jobs.workflow_instance_id se agrega nula, se completa desde task_instances y
-- luego pasa a obligatoria, para no fallar con trabajos existentes. Sin efectos destructivos.
CREATE TABLE `notification_award_recipients` (
	`rule_set_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	CONSTRAINT `notification_award_recipients_rule_set_id_user_id_pk` PRIMARY KEY(`rule_set_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `notification_rule_set_settings` (
	`rule_set_id` bigint unsigned NOT NULL,
	`daily_digest_minute_of_day` int unsigned NOT NULL DEFAULT 540,
	`is_daily_digest_business_days_only` int unsigned NOT NULL DEFAULT 1,
	`auction_eve_start_minute` int unsigned NOT NULL DEFAULT 900,
	`auction_eve_end_minute` int unsigned NOT NULL DEFAULT 1080,
	`guarantee_briefing_minute_of_day` int unsigned NOT NULL DEFAULT 480,
	CONSTRAINT `notification_rule_set_settings_rule_set_id` PRIMARY KEY(`rule_set_id`),
	CONSTRAINT `chk_notification_rule_set_settings_minutes` CHECK(`notification_rule_set_settings`.`daily_digest_minute_of_day` < 1440 AND `notification_rule_set_settings`.`guarantee_briefing_minute_of_day` < 1440 AND `notification_rule_set_settings`.`auction_eve_start_minute` < `notification_rule_set_settings`.`auction_eve_end_minute` AND `notification_rule_set_settings`.`auction_eve_end_minute` <= 1440),
	CONSTRAINT `chk_notification_rule_set_settings_business_days` CHECK(`notification_rule_set_settings`.`is_daily_digest_business_days_only` IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE `whatsapp_messages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`notification_id` bigint unsigned,
	`workflow_instance_id` bigint unsigned,
	`event_type` varchar(40) NOT NULL,
	`body` text NOT NULL,
	`document_key` varchar(60),
	`destination` varchar(15),
	`status` varchar(20) NOT NULL DEFAULT 'PENDING',
	`available_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`locked_by` varchar(100),
	`locked_until` datetime(6),
	`attempts` int unsigned NOT NULL DEFAULT 0,
	`provider_message_id` varchar(100),
	`last_error` varchar(100),
	`deduplication_key` varchar(190) NOT NULL,
	`completed_at` datetime(6),
	`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	`updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
	CONSTRAINT `whatsapp_messages_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_whatsapp_messages_deduplication` UNIQUE(`deduplication_key`),
	CONSTRAINT `chk_whatsapp_messages_status` CHECK(`whatsapp_messages`.`status` IN ('PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'FAILED')),
	CONSTRAINT `chk_whatsapp_messages_destination` CHECK(`whatsapp_messages`.`destination` IS NULL OR `whatsapp_messages`.`destination` REGEXP '^[0-9]{8,15}$')
);
--> statement-breakpoint
ALTER TABLE `notification_rules` DROP CONSTRAINT `chk_notification_rules_trigger`;--> statement-breakpoint
ALTER TABLE `task_definitions` DROP CONSTRAINT `chk_task_definitions_due_reference`;--> statement-breakpoint
ALTER TABLE `task_instances` DROP CONSTRAINT `chk_task_instances_due_reference`;--> statement-breakpoint
ALTER TABLE `notification_jobs` MODIFY COLUMN `task_instance_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `notifications` MODIFY COLUMN `workflow_instance_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `properties` ADD `minimum_bid_clp` decimal(18,2);--> statement-breakpoint
ALTER TABLE `properties` ADD `maximum_bid_clp` decimal(18,2);--> statement-breakpoint
ALTER TABLE `properties` ADD `auction_video_url` varchar(500);--> statement-breakpoint
ALTER TABLE `users` ADD `whatsapp_phone` varchar(15);--> statement-breakpoint
ALTER TABLE `notification_jobs` ADD `workflow_instance_id` bigint unsigned;--> statement-breakpoint
UPDATE `notification_jobs` nj JOIN `task_instances` ti ON ti.`id` = nj.`task_instance_id` SET nj.`workflow_instance_id` = ti.`workflow_instance_id`;--> statement-breakpoint
ALTER TABLE `notification_jobs` MODIFY COLUMN `workflow_instance_id` bigint unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `notification_rules` ADD `is_whatsapp_enabled` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `task_definitions` ADD `alert_reference` varchar(30);--> statement-breakpoint
ALTER TABLE `task_definitions` ADD `alert_offset_minutes` int;--> statement-breakpoint
ALTER TABLE `task_definitions` ADD `escalation_reference` varchar(30);--> statement-breakpoint
ALTER TABLE `task_definitions` ADD `escalation_offset_minutes` int;--> statement-breakpoint
ALTER TABLE `task_definitions` ADD `allows_sos` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `task_instances` ADD `alert_reference` varchar(30);--> statement-breakpoint
ALTER TABLE `task_instances` ADD `alert_offset_minutes` int;--> statement-breakpoint
ALTER TABLE `task_instances` ADD `escalation_reference` varchar(30);--> statement-breakpoint
ALTER TABLE `task_instances` ADD `escalation_offset_minutes` int;--> statement-breakpoint
ALTER TABLE `task_instances` ADD `alert_at` datetime(6);--> statement-breakpoint
ALTER TABLE `task_instances` ADD `escalation_at` datetime(6);--> statement-breakpoint
ALTER TABLE `notification_award_recipients` ADD CONSTRAINT `fk_notification_award_recipients_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_award_recipients` ADD CONSTRAINT `fk_notification_award_recipients_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_rule_set_settings` ADD CONSTRAINT `fk_notification_rule_set_settings_set` FOREIGN KEY (`rule_set_id`) REFERENCES `notification_rule_sets`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `fk_whatsapp_messages_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `fk_whatsapp_messages_notification` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD CONSTRAINT `fk_whatsapp_messages_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_whatsapp_messages_due` ON `whatsapp_messages` (`status`,`available_at`);--> statement-breakpoint
CREATE INDEX `idx_whatsapp_messages_lease` ON `whatsapp_messages` (`locked_until`);--> statement-breakpoint
CREATE INDEX `idx_whatsapp_messages_user` ON `whatsapp_messages` (`user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `properties` ADD CONSTRAINT `chk_properties_bids` CHECK ((`properties`.`minimum_bid_clp` IS NULL OR `properties`.`minimum_bid_clp` >= 0) AND (`properties`.`maximum_bid_clp` IS NULL OR `properties`.`maximum_bid_clp` >= 0));--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `chk_users_whatsapp_phone` CHECK (`users`.`whatsapp_phone` IS NULL OR `users`.`whatsapp_phone` REGEXP '^[0-9]{8,15}$');--> statement-breakpoint
ALTER TABLE `notification_rules` ADD CONSTRAINT `chk_notification_rules_whatsapp` CHECK (`notification_rules`.`is_whatsapp_enabled` IN (0, 1));--> statement-breakpoint
ALTER TABLE `notification_rules` ADD CONSTRAINT `chk_notification_rules_trigger` CHECK (`notification_rules`.`event_type` IN ('TASK_ASSIGNED', 'TASK_REMINDER', 'TASK_ESCALATION', 'TASK_OVERDUE', 'TASK_COMPLETED', 'EVIDENCE_SUBMITTED', 'WORKFLOW_SUSPENDED', 'WORKFLOW_RESUMED', 'WORKFLOW_CANCELLED', 'WORKFLOW_REPROGRAMMED', 'DAILY_DIGEST', 'PARTICIPANT_ASSIGNED', 'PARTICIPANT_UNASSIGNED', 'AUCTION_EVE', 'GUARANTEE_BRIEFING', 'PARTICIPATION_DECLINED', 'AUCTION_AWARDED', 'AUCTION_NOT_AWARDED', 'TASK_SOS'));--> statement-breakpoint
ALTER TABLE `task_definitions` ADD CONSTRAINT `chk_task_definitions_alert` CHECK ((`task_definitions`.`alert_reference` IS NULL) = (`task_definitions`.`alert_offset_minutes` IS NULL) AND (`task_definitions`.`alert_reference` IS NULL OR `task_definitions`.`alert_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY')));--> statement-breakpoint
ALTER TABLE `task_definitions` ADD CONSTRAINT `chk_task_definitions_escalation` CHECK ((`task_definitions`.`escalation_reference` IS NULL) = (`task_definitions`.`escalation_offset_minutes` IS NULL) AND (`task_definitions`.`escalation_reference` IS NULL OR `task_definitions`.`escalation_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY')));--> statement-breakpoint
ALTER TABLE `task_definitions` ADD CONSTRAINT `chk_task_definitions_due_reference` CHECK (`task_definitions`.`due_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY'));--> statement-breakpoint
ALTER TABLE `task_instances` ADD CONSTRAINT `chk_task_instances_alert` CHECK ((`task_instances`.`alert_reference` IS NULL) = (`task_instances`.`alert_offset_minutes` IS NULL) AND (`task_instances`.`alert_reference` IS NULL OR `task_instances`.`alert_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY')));--> statement-breakpoint
ALTER TABLE `task_instances` ADD CONSTRAINT `chk_task_instances_escalation` CHECK ((`task_instances`.`escalation_reference` IS NULL) = (`task_instances`.`escalation_offset_minutes` IS NULL) AND (`task_instances`.`escalation_reference` IS NULL OR `task_instances`.`escalation_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY')));--> statement-breakpoint
ALTER TABLE `task_instances` ADD CONSTRAINT `chk_task_instances_due_reference` CHECK (`task_instances`.`due_reference` IN ('TASK_ACTIVATED_AT', 'AUCTION_AT', 'GUARANTEE_PAYMENT_AT', 'GUARANTEE_RETURN_AT', 'BALANCE_PAYMENT_AT', 'GUARANTEE_WINDOW_START', 'GUARANTEE_WINDOW_END', 'AUCTION_DAY'));--> statement-breakpoint
ALTER TABLE `notification_jobs` ADD CONSTRAINT `fk_notification_jobs_workflow` FOREIGN KEY (`workflow_instance_id`) REFERENCES `workflow_instances`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_notification_jobs_workflow` ON `notification_jobs` (`workflow_instance_id`,`status`);