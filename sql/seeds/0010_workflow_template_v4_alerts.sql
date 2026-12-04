-- HISTÓRICO: reemplazado por 0011_workflow_template_remate_v1.sql (misma plantilla como v1).
-- Plantilla REMATE_JUDICIAL v4 (ADR 0018, docs/alertas-y-mensajes-remate.md).
-- Ambiente: desarrollo local. Requiere migración 0020 y la v3 (seed 0009). Reejecutable.
-- Cambios respecto de v3:
--   · «Revisión legal» → «Revisión de garantía» y «Revisión legal final» → «Revisión de
--     participación», ambas con la decisión Participa / No participa (No participa suspende).
--   · «Generar carta Vale Vista» y «Generar formulario» se unen en una sola tarea.
--   · Alerta, plazo y escalamiento por tarea, anclados al horario de garantía del tribunal y a
--     la hora del remate. «Preparar participación» admite SOS.
-- Publica v4 como activa sin modificar v1–v3. Minutos negativos = antes de la referencia.

INSERT IGNORE INTO workflow_templates (code, name, version, status, is_active, deadline_day_kind)
SELECT code, name, 4, 'PUBLISHED', FALSE, deadline_day_kind
  FROM workflow_templates WHERE code = 'REMATE_JUDICIAL' AND version = 3;

INSERT IGNORE INTO task_definitions
  (workflow_template_id, code, name, description, responsible_role, display_order,
   requires_evidence, evidence_form, due_reference, due_offset_days, due_offset_minutes,
   alert_reference, alert_offset_minutes, escalation_reference, escalation_offset_minutes,
   allows_sos)
SELECT next_template.id, step.code, step.name, COALESCE(step.description, previous_task.description),
       step.responsible_role, step.display_order,
       CASE WHEN step.decision_form THEN TRUE ELSE COALESCE(previous_task.requires_evidence, FALSE) END,
       CASE WHEN step.decision_form THEN CAST('{"fields":[{"name":"decision","label":"Decisión","type":"CHOICE","isRequired":true,"options":[{"value":"PARTICIPATE","label":"Participa"},{"value":"DO_NOT_PARTICIPATE","label":"No participa","effect":"SUSPEND_WORKFLOW"}]},{"name":"reason","label":"Motivo (si no participa)","type":"LONG_TEXT","isRequired":false}]}' AS JSON)
            ELSE previous_task.evidence_form END,
       step.due_reference, step.due_offset_days, step.due_offset_minutes,
       step.alert_reference, step.alert_offset_minutes,
       step.escalation_reference, step.escalation_offset_minutes, step.allows_sos
  FROM workflow_templates AS next_template
  JOIN (
    SELECT 1 AS display_order, 'ACCEPT_PROPERTY' AS code, 'Aceptar propiedad' AS name,
      'ACCEPT_PROPERTY' AS source_code, NULL AS description, 'ADMIN' AS responsible_role,
      FALSE AS decision_form, 'TASK_ACTIVATED_AT' AS due_reference, 3 AS due_offset_days,
      0 AS due_offset_minutes, NULL AS alert_reference, NULL AS alert_offset_minutes,
      NULL AS escalation_reference, NULL AS escalation_offset_minutes, FALSE AS allows_sos
    UNION ALL SELECT 2, 'ASSIGN_MANAGER_AND_BIDDER', 'Asignar gestor y postor',
      'ASSIGN_MANAGER_AND_BIDDER', NULL, 'ADMIN', FALSE, 'TASK_ACTIVATED_AT', 3, 0,
      NULL, NULL, NULL, NULL, FALSE
    UNION ALL SELECT 3, 'GUARANTEE_REVIEW', 'Revisión de garantía', 'LEGAL_REVIEW',
      'Revisar los antecedentes y decidir si se participa del remate antes de pagar la garantía.',
      'LEGAL_REVIEWER', TRUE, 'GUARANTEE_WINDOW_START', 0, 30,
      'GUARANTEE_WINDOW_START', 0, 'GUARANTEE_WINDOW_START', 30, FALSE
    UNION ALL SELECT 4, 'GENERATE_VALE_VISTA_LETTER_AND_FORM', 'Generar carta Vale Vista y formulario',
      'GENERATE_VALE_VISTA_LETTER',
      'Preparar la carta para solicitar el Vale Vista y el formulario para presentar la garantía.',
      'ADMIN', FALSE, 'GUARANTEE_WINDOW_END', 0, 0, NULL, NULL, NULL, NULL, FALSE
    UNION ALL SELECT 5, 'SEND_LETTER_TO_GENERAL_MANAGER', 'Enviar carta al gerente general',
      'SEND_LETTER_TO_GENERAL_MANAGER', NULL, 'ADMIN', FALSE, 'GUARANTEE_WINDOW_END', 0, 0,
      NULL, NULL, NULL, NULL, FALSE
    UNION ALL SELECT 6, 'SEND_LETTER_TO_BANK', 'Gerente general envía carta al banco',
      'SEND_LETTER_TO_BANK', NULL, 'ADMIN', FALSE, 'GUARANTEE_WINDOW_END', 0, -60,
      NULL, NULL, 'GUARANTEE_WINDOW_END', -30, FALSE
    UNION ALL SELECT 7, 'COLLECT_VALE_VISTA', 'Retirar Vale Vista', 'COLLECT_VALE_VISTA', NULL,
      'MANAGER', FALSE, 'GUARANTEE_WINDOW_END', 0, -30,
      NULL, NULL, 'GUARANTEE_WINDOW_END', -10, FALSE
    UNION ALL SELECT 8, 'CONSIGN_GUARANTEE', 'Consignar garantía', 'CONSIGN_GUARANTEE', NULL,
      'LEGAL_REVIEWER', FALSE, 'GUARANTEE_WINDOW_END', 0, 0,
      'GUARANTEE_WINDOW_END', -30, 'GUARANTEE_WINDOW_END', 0, FALSE
    UNION ALL SELECT 9, 'DELIVER_TO_COURT_AND_RECORD_EVIDENCE',
      'Entregar Vale Vista y Formulario al tribunal', 'DELIVER_TO_COURT_AND_RECORD_EVIDENCE', NULL,
      'MANAGER', FALSE, 'GUARANTEE_WINDOW_END', 0, 0,
      NULL, NULL, 'GUARANTEE_WINDOW_END', 10, FALSE
    UNION ALL SELECT 10, 'PARTICIPATION_REVIEW', 'Revisión de participación', 'FINAL_LEGAL_REVIEW',
      'Confirmar el día del remate si se participa.', 'LEGAL_REVIEWER', TRUE, 'AUCTION_DAY', 0, 570,
      'AUCTION_DAY', 540, 'AUCTION_DAY', 570, FALSE
    UNION ALL SELECT 11, 'PREPARE_PARTICIPATION_AND_ALERTS', 'Preparar participación',
      'PREPARE_PARTICIPATION_AND_ALERTS',
      'Confirmar que todo está listo para participar o informar un problema (SOS).',
      'BIDDER', FALSE, 'AUCTION_AT', 0, -50, 'AUCTION_AT', -60, 'AUCTION_AT', -50, TRUE
    UNION ALL SELECT 12, 'PARTICIPATE_AND_RECORD_RESULT', 'Ingresar, participar y registrar remate',
      'PARTICIPATE_AND_RECORD_RESULT', NULL, 'BIDDER', FALSE, 'AUCTION_AT', 0, -20,
      NULL, NULL, 'AUCTION_AT', -20, FALSE
  ) AS step
  JOIN workflow_templates AS previous_template
    ON previous_template.code = next_template.code AND previous_template.version = 3
  LEFT JOIN task_definitions AS previous_task
    ON previous_task.workflow_template_id = previous_template.id
   AND previous_task.code = step.source_code
 WHERE next_template.code = 'REMATE_JUDICIAL' AND next_template.version = 4;

INSERT IGNORE INTO task_dependencies (task_definition_id, depends_on_task_definition_id)
SELECT successor.id, predecessor.id
  FROM workflow_templates AS template
  JOIN task_definitions AS successor ON successor.workflow_template_id = template.id
  JOIN task_definitions AS predecessor ON predecessor.workflow_template_id = template.id
    AND predecessor.display_order = successor.display_order - 1
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 4;

-- Reglas v4: se copian las de v3 y se agregan los avisos nuevos. WhatsApp solo en
-- escalamientos y mensajes especiales del remate.
INSERT IGNORE INTO notification_rule_sets (workflow_template_id, version, is_published)
SELECT id, 1, 1 FROM workflow_templates WHERE code = 'REMATE_JUDICIAL' AND version = 4;

INSERT IGNORE INTO notification_rules
  (rule_set_id, event_type, offset_minutes, is_enabled, is_whatsapp_enabled)
SELECT next_rules.id, previous_rule.event_type, previous_rule.offset_minutes,
       previous_rule.is_enabled, previous_rule.event_type = 'TASK_ESCALATION'
  FROM workflow_templates AS previous_template
  JOIN notification_rule_sets AS previous_rules
    ON previous_rules.workflow_template_id = previous_template.id AND previous_rules.is_published = 1
  JOIN notification_rules AS previous_rule ON previous_rule.rule_set_id = previous_rules.id
  JOIN workflow_templates AS next_template
    ON next_template.code = previous_template.code AND next_template.version = 4
  JOIN notification_rule_sets AS next_rules ON next_rules.workflow_template_id = next_template.id
 WHERE previous_template.code = 'REMATE_JUDICIAL' AND previous_template.version = 3;

INSERT IGNORE INTO notification_rules
  (rule_set_id, event_type, offset_minutes, is_enabled, is_whatsapp_enabled)
SELECT rules.id, new_rule.event_type, 0, 1, new_rule.is_whatsapp_enabled
  FROM notification_rule_sets AS rules
  JOIN workflow_templates AS template ON template.id = rules.workflow_template_id
  JOIN (
    SELECT 'DAILY_DIGEST' AS event_type, 0 AS is_whatsapp_enabled
    UNION ALL SELECT 'PARTICIPANT_ASSIGNED', 1
    UNION ALL SELECT 'PARTICIPANT_UNASSIGNED', 1
    UNION ALL SELECT 'AUCTION_EVE', 1
    UNION ALL SELECT 'GUARANTEE_BRIEFING', 1
    UNION ALL SELECT 'PARTICIPATION_DECLINED', 1
    UNION ALL SELECT 'AUCTION_AWARDED', 1
    UNION ALL SELECT 'AUCTION_NOT_AWARDED', 1
    UNION ALL SELECT 'TASK_SOS', 1
  ) AS new_rule
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 4;

INSERT IGNORE INTO notification_rule_set_settings (rule_set_id)
SELECT rules.id
  FROM notification_rule_sets AS rules
  JOIN workflow_templates AS template ON template.id = rules.workflow_template_id
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 4;

UPDATE workflow_templates SET is_active = (version = 4) WHERE code = 'REMATE_JUDICIAL';

-- Verificación: v4 activa con 12 tareas, 11 dependencias y 19 reglas.
SELECT template.version, template.is_active,
       COUNT(DISTINCT task.id) AS task_count,
       COUNT(DISTINCT dependency.task_definition_id) AS dependency_count,
       (SELECT COUNT(*) FROM notification_rules rule
          JOIN notification_rule_sets rule_set ON rule_set.id = rule.rule_set_id
         WHERE rule_set.workflow_template_id = template.id) AS rule_count
  FROM workflow_templates AS template
  JOIN task_definitions AS task ON task.workflow_template_id = template.id
  LEFT JOIN task_dependencies AS dependency ON dependency.task_definition_id = task.id
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 4
 GROUP BY template.id, template.version, template.is_active;
