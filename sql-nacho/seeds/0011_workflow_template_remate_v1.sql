-- Plantilla base REMATE_JUDICIAL v1 (ADR 0018, docs/alertas-y-mensajes-remate.md).
-- Ambiente: desarrollo local. Requiere las migraciones hasta la 0020 y el seed 0001 (roles).
-- Es la plantilla construida como «v4» (seed 0010), renumerada como v1 tras la limpieza de la
-- base del 2026-12-03 (decisión del usuario). Es autónoma: no depende de los seeds 0002–0010,
-- que quedan como históricos y no se vuelven a ejecutar.
-- Presupone una base sin plantillas REMATE_JUDICIAL (sql/diagnostics/reset-workflow-data.sql):
-- si ya existe una v1 distinta, INSERT IGNORE la conserva y la verificación final lo muestra.
-- Reejecutable. Minutos negativos = antes de la referencia.
--   · 12 tareas lineales. «Revisión de garantía» y «Revisión de participación» deciden
--     Participa / No participa; «No participa» suspende el workflow.
--   · Alerta, plazo y escalamiento por tarea, anclados al horario de garantía del tribunal y a
--     la hora del remate. «Preparar participación» admite SOS.
--   · Reglas de notificación con WhatsApp en escalamientos y mensajes del remate, y horarios
--     por defecto (resumen 09:00 en días hábiles, víspera 15:00–18:00, garantía 08:00).

INSERT IGNORE INTO workflow_templates (code, name, version, status, is_active, deadline_day_kind)
VALUES ('REMATE_JUDICIAL', 'Remate judicial', 1, 'PUBLISHED', FALSE, 'BUSINESS');

INSERT IGNORE INTO task_definitions
  (workflow_template_id, display_order, code, name, description, responsible_role,
   requires_evidence, evidence_form, due_reference, due_offset_days, due_offset_minutes,
   alert_reference, alert_offset_minutes, escalation_reference, escalation_offset_minutes,
   allows_sos)
SELECT template.id, step.*
  FROM workflow_templates AS template
  JOIN (
    SELECT 1 AS display_order,
           'ACCEPT_PROPERTY' AS code,
           'Aceptar propiedad' AS name,
           'Confirmar la aceptación de la propiedad en admin_new.' AS description,
           'ADMIN' AS responsible_role,
           FALSE AS requires_evidence,
           NULL AS evidence_form,
           'TASK_ACTIVATED_AT' AS due_reference,
           3 AS due_offset_days,
           0 AS due_offset_minutes,
           NULL AS alert_reference,
           NULL AS alert_offset_minutes,
           NULL AS escalation_reference,
           NULL AS escalation_offset_minutes,
           FALSE AS allows_sos
    UNION ALL SELECT 2,
           'ASSIGN_MANAGER_AND_BIDDER',
           'Asignar gestor y postor',
           'Definir el gestor y el postor responsables del remate.',
           'ADMIN',
           FALSE,
           NULL,
           'TASK_ACTIVATED_AT',
           3,
           0,
           NULL,
           NULL,
           NULL,
           NULL,
           FALSE
    UNION ALL SELECT 3,
           'GUARANTEE_REVIEW',
           'Revisión de garantía',
           'Revisar los antecedentes y decidir si se participa del remate antes de pagar la garantía.',
           'LEGAL_REVIEWER',
           TRUE,
           CAST('{"fields":[{"name":"decision","type":"CHOICE","label":"Decisión","options":[{"label":"Participa","value":"PARTICIPATE"},{"label":"No participa","value":"DO_NOT_PARTICIPATE","effect":"SUSPEND_WORKFLOW"}],"isRequired":true},{"name":"reason","type":"LONG_TEXT","label":"Motivo (si no participa)","isRequired":false}]}' AS JSON),
           'GUARANTEE_WINDOW_START',
           0,
           30,
           'GUARANTEE_WINDOW_START',
           0,
           'GUARANTEE_WINDOW_START',
           30,
           FALSE
    UNION ALL SELECT 4,
           'GENERATE_VALE_VISTA_LETTER_AND_FORM',
           'Generar carta Vale Vista y formulario',
           'Preparar la carta para solicitar el Vale Vista y el formulario para presentar la garantía.',
           'ADMIN',
           FALSE,
           NULL,
           'GUARANTEE_WINDOW_END',
           0,
           0,
           NULL,
           NULL,
           NULL,
           NULL,
           FALSE
    UNION ALL SELECT 5,
           'SEND_LETTER_TO_GENERAL_MANAGER',
           'Enviar carta al gerente general',
           'Enviar la carta al gerente general.',
           'ADMIN',
           FALSE,
           NULL,
           'GUARANTEE_WINDOW_END',
           0,
           0,
           NULL,
           NULL,
           NULL,
           NULL,
           FALSE
    UNION ALL SELECT 6,
           'SEND_LETTER_TO_BANK',
           'Gerente general envía carta al banco',
           'Confirmar el envío de la carta al banco.',
           'ADMIN',
           FALSE,
           NULL,
           'GUARANTEE_WINDOW_END',
           0,
           -60,
           NULL,
           NULL,
           'GUARANTEE_WINDOW_END',
           -30,
           FALSE
    UNION ALL SELECT 7,
           'COLLECT_VALE_VISTA',
           'Retirar Vale Vista',
           'Retirar el Vale Vista y registrar sus datos.',
           'MANAGER',
           TRUE,
           CAST('{"fields":[{"name":"bank","type":"TEXT","label":"Banco","isRequired":true},{"name":"valeVistaNumber","type":"TEXT","label":"N° de Vale Vista","isRequired":true},{"name":"amountClp","type":"AMOUNT_CLP","label":"Monto (pesos)","isRequired":true}],"requiresPhoto":true,"notifyLegalOnSubmit":true}' AS JSON),
           'GUARANTEE_WINDOW_END',
           0,
           -30,
           NULL,
           NULL,
           'GUARANTEE_WINDOW_END',
           -10,
           FALSE
    UNION ALL SELECT 8,
           'CONSIGN_GUARANTEE',
           'Consignar garantía',
           'Consignar la garantía para participar en el remate.',
           'LEGAL_REVIEWER',
           FALSE,
           NULL,
           'GUARANTEE_WINDOW_END',
           0,
           0,
           'GUARANTEE_WINDOW_END',
           -30,
           'GUARANTEE_WINDOW_END',
           0,
           FALSE
    UNION ALL SELECT 9,
           'DELIVER_TO_COURT_AND_RECORD_EVIDENCE',
           'Entregar Vale Vista y Formulario al tribunal',
           'Entregar el Vale Vista y el formulario al tribunal y registrar la recepción.',
           'MANAGER',
           TRUE,
           CAST('{"fields":[{"name":"deliveredOn","type":"DATE","label":"Fecha de entrega","isRequired":true},{"name":"receivedBy","type":"TEXT","label":"Recibido por","isRequired":true},{"name":"notes","type":"LONG_TEXT","label":"Observaciones","isRequired":false}],"requiresPhoto":true}' AS JSON),
           'GUARANTEE_WINDOW_END',
           0,
           0,
           NULL,
           NULL,
           'GUARANTEE_WINDOW_END',
           10,
           FALSE
    UNION ALL SELECT 10,
           'PARTICIPATION_REVIEW',
           'Revisión de participación',
           'Confirmar el día del remate si se participa.',
           'LEGAL_REVIEWER',
           TRUE,
           CAST('{"fields":[{"name":"decision","type":"CHOICE","label":"Decisión","options":[{"label":"Participa","value":"PARTICIPATE"},{"label":"No participa","value":"DO_NOT_PARTICIPATE","effect":"SUSPEND_WORKFLOW"}],"isRequired":true},{"name":"reason","type":"LONG_TEXT","label":"Motivo (si no participa)","isRequired":false}]}' AS JSON),
           'AUCTION_DAY',
           0,
           570,
           'AUCTION_DAY',
           540,
           'AUCTION_DAY',
           570,
           FALSE
    UNION ALL SELECT 11,
           'PREPARE_PARTICIPATION_AND_ALERTS',
           'Preparar participación',
           'Confirmar que todo está listo para participar o informar un problema (SOS).',
           'BIDDER',
           FALSE,
           NULL,
           'AUCTION_AT',
           0,
           -50,
           'AUCTION_AT',
           -60,
           'AUCTION_AT',
           -50,
           TRUE
    UNION ALL SELECT 12,
           'PARTICIPATE_AND_RECORD_RESULT',
           'Ingresar, participar y registrar remate',
           'Participar en el remate y registrar su resultado.',
           'BIDDER',
           TRUE,
           CAST('{"fields":[{"name":"bidderCount","type":"INTEGER","label":"Cantidad de postores","isRequired":true},{"name":"outcome","type":"CHOICE","label":"Resultado","options":[{"label":"Adjudicado","value":"AWARDED"},{"label":"No adjudicado","value":"NOT_AWARDED"}],"isRequired":true},{"name":"awardedAmountClp","type":"AMOUNT_CLP","label":"Monto adjudicado (pesos)","isRequired":false},{"name":"notes","type":"LONG_TEXT","label":"Observaciones","isRequired":false}]}' AS JSON),
           'AUCTION_AT',
           0,
           -20,
           NULL,
           NULL,
           'AUCTION_AT',
           -20,
           FALSE
  ) AS step
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 1;

INSERT IGNORE INTO task_dependencies (task_definition_id, depends_on_task_definition_id)
SELECT successor.id, predecessor.id
  FROM workflow_templates AS template
  JOIN task_definitions AS successor ON successor.workflow_template_id = template.id
  JOIN task_definitions AS predecessor ON predecessor.workflow_template_id = template.id
    AND predecessor.display_order = successor.display_order - 1
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 1;

INSERT IGNORE INTO notification_rule_sets (workflow_template_id, version, is_published)
SELECT id, 1, 1 FROM workflow_templates WHERE code = 'REMATE_JUDICIAL' AND version = 1;

INSERT IGNORE INTO notification_rules
  (rule_set_id, event_type, offset_minutes, is_enabled, is_whatsapp_enabled)
SELECT rules.id, rule.*
  FROM notification_rule_sets AS rules
  JOIN workflow_templates AS template ON template.id = rules.workflow_template_id
  JOIN (
    SELECT 'EVIDENCE_SUBMITTED' AS event_type, 0 AS offset_minutes, 1 AS is_enabled, 0 AS is_whatsapp_enabled
    UNION ALL SELECT 'TASK_ASSIGNED', 0, 1, 0
    UNION ALL SELECT 'TASK_COMPLETED', 0, 1, 0
    UNION ALL SELECT 'TASK_ESCALATION', 1440, 1, 1
    UNION ALL SELECT 'TASK_OVERDUE', 0, 1, 0
    UNION ALL SELECT 'TASK_REMINDER', 2880, 1, 0
    UNION ALL SELECT 'WORKFLOW_CANCELLED', 0, 1, 0
    UNION ALL SELECT 'WORKFLOW_REPROGRAMMED', 0, 1, 0
    UNION ALL SELECT 'WORKFLOW_RESUMED', 0, 1, 0
    UNION ALL SELECT 'WORKFLOW_SUSPENDED', 0, 1, 0
    UNION ALL SELECT 'DAILY_DIGEST', 0, 1, 0
    UNION ALL SELECT 'PARTICIPANT_ASSIGNED', 0, 1, 1
    UNION ALL SELECT 'PARTICIPANT_UNASSIGNED', 0, 1, 1
    UNION ALL SELECT 'AUCTION_EVE', 0, 1, 1
    UNION ALL SELECT 'GUARANTEE_BRIEFING', 0, 1, 1
    UNION ALL SELECT 'PARTICIPATION_DECLINED', 0, 1, 1
    UNION ALL SELECT 'AUCTION_AWARDED', 0, 1, 1
    UNION ALL SELECT 'AUCTION_NOT_AWARDED', 0, 1, 1
    UNION ALL SELECT 'TASK_SOS', 0, 1, 1
  ) AS rule
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 1 AND rules.version = 1;

INSERT IGNORE INTO notification_rule_set_settings (rule_set_id)
SELECT rules.id
  FROM notification_rule_sets AS rules
  JOIN workflow_templates AS template ON template.id = rules.workflow_template_id
 WHERE template.code = 'REMATE_JUDICIAL' AND template.version = 1 AND rules.version = 1;

UPDATE workflow_templates SET is_active = (version = 1) WHERE code = 'REMATE_JUDICIAL';

-- Verificación: v1 activa con 12 tareas, 11 dependencias, 19 reglas y su configuración.
SELECT template.version, template.is_active,
       (SELECT COUNT(*) FROM task_definitions task
         WHERE task.workflow_template_id = template.id) AS task_count,
       (SELECT COUNT(*) FROM task_dependencies dependency
          JOIN task_definitions task ON task.id = dependency.task_definition_id
         WHERE task.workflow_template_id = template.id) AS dependency_count,
       (SELECT COUNT(*) FROM notification_rules rule
          JOIN notification_rule_sets rule_set ON rule_set.id = rule.rule_set_id
         WHERE rule_set.workflow_template_id = template.id) AS rule_count,
       (SELECT COUNT(*) FROM notification_rule_set_settings settings
          JOIN notification_rule_sets rule_set ON rule_set.id = settings.rule_set_id
         WHERE rule_set.workflow_template_id = template.id) AS settings_count
  FROM workflow_templates AS template
 WHERE template.code = 'REMATE_JUDICIAL'
 ORDER BY template.version;
