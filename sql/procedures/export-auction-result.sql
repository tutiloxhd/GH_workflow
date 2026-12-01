-- Instalar mediante sql/procedures/install-auction-result-export.sql (MariaDB).
-- Sustituir el identificador admin_new por el esquema externo del ambiente al instalar.
-- Requiere ambos esquemas en la misma instancia y tablas InnoDB.
-- Invocar por task_instance_id, después del commit y en una sesión sin transacción abierta.
DELIMITER //
CREATE OR REPLACE DEFINER = 'workflow_result_exporter'@'localhost'
PROCEDURE export_auction_result(IN p_task_instance_id BIGINT UNSIGNED, IN p_fecha_alta DATE)
SQL SECURITY DEFINER
MODIFIES SQL DATA
BEGIN
  DECLARE v_property_id BIGINT UNSIGNED;
  DECLARE v_locked_property BIGINT UNSIGNED;
  DECLARE v_state_row BIGINT UNSIGNED;
  DECLARE v_outcome TEXT;
  DECLARE v_amount BIGINT UNSIGNED;
  DECLARE v_notes TEXT;
  DECLARE v_bidders INT UNSIGNED;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  IF (SELECT COUNT(*) FROM information_schema.tables
       WHERE table_schema = 'admin_new' AND table_name IN ('propiedad', 'estado_remate')
         AND engine = 'InnoDB') <> 2 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Volcado requiere ambas tablas destino en InnoDB';
  END IF;
  SELECT p.admin_new_id, r.outcome, r.awarded_amount_clp, r.notes, r.bidder_count
    INTO v_property_id, v_outcome, v_amount, v_notes, v_bidders
    FROM auction_results r
    JOIN task_instances t ON t.id = r.task_instance_id
    JOIN workflow_instances w ON w.id = t.workflow_instance_id
    JOIN properties p ON p.id = w.property_id
   WHERE r.task_instance_id = p_task_instance_id
     FOR UPDATE;
  IF v_property_id IS NULL OR v_outcome IS NULL OR
     BINARY v_outcome NOT IN ('AWARDED', 'NOT_AWARDED') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Resultado inexistente o sin equivalencia';
  END IF;

  SELECT id_propiedad INTO v_locked_property FROM admin_new.propiedad
   WHERE id_propiedad = v_property_id FOR UPDATE;
  IF v_locked_property IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Propiedad de destino inexistente';
  END IF;

  SELECT id_er INTO v_state_row FROM admin_new.estado_remate
   WHERE id_r = CAST(v_property_id AS CHAR) ORDER BY id_er DESC LIMIT 1 FOR UPDATE;
  IF v_state_row IS NULL THEN
    IF p_fecha_alta IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Se requiere fecha para crear estado_remate';
    END IF;
    INSERT INTO admin_new.estado_remate (id_r, fecha, estado, monto, motivo, postores)
    VALUES (CAST(v_property_id AS CHAR), p_fecha_alta, IF(v_outcome = 'AWARDED', 'si', 'no'),
            v_amount, v_notes, v_bidders);
  ELSE
    UPDATE admin_new.estado_remate
       SET estado = IF(v_outcome = 'AWARDED', 'si', 'no'),
           monto = v_amount, motivo = v_notes, postores = v_bidders
     WHERE id_er = v_state_row;
  END IF;
  UPDATE admin_new.propiedad
     SET id_clasif = IF(v_outcome = 'AWARDED', 6, 9)
   WHERE id_propiedad = v_property_id;
  COMMIT;
END//
DELIMITER ;
