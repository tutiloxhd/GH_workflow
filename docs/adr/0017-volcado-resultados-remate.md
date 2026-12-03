# 0017. Volcado de resultados del remate

Estado aceptado.

El paso 13 conserva la evidencia configurable. Para consultar y transferir sus cuatro campos, el workflow mantiene una fila en `auction_results` por instancia de la tarea `PARTICIPATE_AND_RECORD_RESULT`. Cada envío válido actualiza evidencia y resultado en la misma transacción. Una corrección reemplaza también los campos opcionales. La migración incorpora la evidencia existente de esta tarea.

La única excepción a la lectura de `admin_new` es el volcado de estos resultados mediante un procedimiento almacenado dedicado. El proceso que lo invoque debe poder reintentar sin duplicar resultados y ejecutarse después del commit local. El adaptador de lectura conserva su sesión de solo lectura. Se descartó escribir directamente desde la API porque ampliaría sus permisos y acoplaría el guardado de evidencia a la disponibilidad del destino.

El procedimiento `export_auction_result(task_instance_id)` obtiene el ID externo desde `properties.admin_new_id`. Busca ese ID en `estado_remate.id_r` y en `propiedad.id_propiedad`. Para adjudicado guarda `estado = 'si'` e `id_clasif = 6`. Para no adjudicado guarda `estado = 'no'` e `id_clasif = 9`. Copia monto, observaciones y cantidad de postores a `monto`, `motivo` y `postores`. Las dos actualizaciones comparten una transacción. Cuando existen varias coincidencias se actualiza la de mayor id_er. Si falta la fila de estado_remate, el procedimiento omite ambas actualizaciones. La fecha existente se conserva. El procedimiento rechaza el volcado si alguna de las dos tablas de destino no usa InnoDB.

Los permisos se preparan con `sql/procedures/grant-auction-result-export.sql`. El procedimiento está en `sql/procedures/export-auction-result.sql`. Se instala en la base del workflow con el identificador del esquema externo del ambiente. Requiere esquemas en la misma instancia, tablas transaccionales y un definidor con acceso acotado a las tablas y columnas utilizadas. El invocador necesita EXECUTE. Aplicar migraciones, instalar el procedimiento, otorgar permisos y ejecutar el volcado requieren autorización del ambiente correspondiente.
