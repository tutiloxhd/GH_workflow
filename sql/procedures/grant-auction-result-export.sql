-- MariaDB local. Ejecutar como DBA. Requiere la migración 0020.
-- Cuenta dedicada al SP, sin inicio de sesión. Después ejecutar export-auction-result.sql.
CREATE USER IF NOT EXISTS 'workflow_result_exporter'@'localhost' ACCOUNT LOCK;

GRANT SELECT ON workflow.auction_results TO 'workflow_result_exporter'@'localhost';
GRANT SELECT (id, workflow_instance_id) ON workflow.task_instances TO 'workflow_result_exporter'@'localhost';
GRANT SELECT (id, property_id) ON workflow.workflow_instances TO 'workflow_result_exporter'@'localhost';
GRANT SELECT (id, admin_new_id) ON workflow.properties TO 'workflow_result_exporter'@'localhost';

GRANT SELECT (id_r, id_er), UPDATE (estado, monto, motivo, postores)
  ON admin_new.estado_remate TO 'workflow_result_exporter'@'localhost';
GRANT SELECT (id_propiedad), UPDATE (id_clasif)
  ON admin_new.propiedad TO 'workflow_result_exporter'@'localhost';
