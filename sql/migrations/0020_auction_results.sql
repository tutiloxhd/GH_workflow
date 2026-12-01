CREATE TABLE `auction_results` (
	`task_instance_id` bigint unsigned NOT NULL,
	`bidder_count` int unsigned,
	`outcome` text,
	`awarded_amount_clp` bigint unsigned,
	`notes` text,
	CONSTRAINT `auction_results_task_instance_id` PRIMARY KEY(`task_instance_id`)
);
--> statement-breakpoint
ALTER TABLE `auction_results` ADD CONSTRAINT `fk_auction_results_evidence` FOREIGN KEY (`task_instance_id`) REFERENCES `task_evidence_submissions`(`task_instance_id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Recupera resultados previos sin completar campos ausentes en plantillas anteriores.
INSERT INTO auction_results (task_instance_id, bidder_count, outcome, awarded_amount_clp, notes)
SELECT evidence.task_instance_id,
       CASE WHEN JSON_TYPE(JSON_EXTRACT(form_data, '$.bidderCount')) = 'INTEGER'
            THEN JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.bidderCount')) END,
       CASE WHEN JSON_TYPE(JSON_EXTRACT(form_data, '$.outcome')) = 'STRING'
            THEN JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.outcome')) END,
       CASE WHEN JSON_TYPE(JSON_EXTRACT(form_data, '$.awardedAmountClp')) = 'INTEGER'
            THEN JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.awardedAmountClp')) END,
       CASE WHEN JSON_TYPE(JSON_EXTRACT(form_data, '$.notes')) = 'STRING'
            THEN JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.notes')) END
FROM task_evidence_submissions evidence
JOIN task_instances task ON task.id = evidence.task_instance_id
JOIN task_definitions definition ON definition.id = task.task_definition_id
WHERE definition.code = 'PARTICIPATE_AND_RECORD_RESULT';
