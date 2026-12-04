# Reinicio local de la plantilla de remate

## Vigente: plantilla única v1 (2026-12-03)

Por decisión del usuario, la plantilla construida como v4 (alertas por tarea, decisiones
Participa / No participa, SOS y WhatsApp; ADR 0017 y 0018) pasó a ser la única plantilla,
`REMATE_JUDICIAL` **v1**. Procedimiento aplicado en la base local `workflow` y en `workflow_test`:

1. Detener API, worker, scheduler y sincronizador, y respaldar la base con `mysqldump`.
2. Aplicar las migraciones hasta la 0020 (`npm run db:migrate`).
3. Ejecutar [reset-workflow-data.sql](../sql/diagnostics/reset-workflow-data.sql) con el cliente
   `mysql --default-character-set=utf8mb4`, sin `--force`.
4. Ejecutar [0001_roles.sql](../sql/seeds/0001_roles.sql) y
   [0011_workflow_template_remate_v1.sql](../sql/seeds/0011_workflow_template_remate_v1.sql). La
   verificación final debe mostrar v1 activa con 12 tareas, 11 dependencias, 19 reglas y 1
   configuración.
5. Volver a levantar los procesos: la siguiente sincronización crea los workflows de las
   propiedades aceptadas con remate de hoy o futuro.

`sql/workflow_mvp.sql` se regeneró desde esa base (sin propiedades, workflows ni usuarios
sincronizados). Los seeds `0002` y `0004`–`0010` y las secciones siguientes son históricos.

## Histórico

La plantilla base usa `REMATE_JUDICIAL` versión 1, con 13 tareas y 12 dependencias lineales. La versión 2 cambia el responsable de **Consignar garantía** a `LEGAL_REVIEWER` y simplifica el nombre de la entrega al tribunal; conserva el código y el formulario de evidencia del paso 10. El paso **Aceptar propiedad** se materializa y completa al iniciar el workflow porque la sincronización solo recibe propiedades aceptadas (`id_clasif = 7`). Los siguientes pasos se activan en orden. Los plazos de tres días hábiles desde la activación son provisorios, según `references/plantilla/plantilla base.md`.

Antes de cualquier limpieza, detener API, worker y sincronizador, respaldar la base local de workflow y comprobar el respaldo. Revisar [reset-workflow-data.sql](../sql/diagnostics/reset-workflow-data.sql). Este script elimina los datos de workflow, tareas, historial, evidencias y notificaciones dentro de una transacción; conserva propiedades, usuarios, roles y feriados. Ejecutarlo solo en desarrollo local con el cliente `mysql` sin `--force`, y comprobar que termine sin errores. Requiere permiso para crear procedimientos almacenados.

Después de la limpieza total, ejecutar [0007_workflow_template_real_process.sql](../sql/seeds/0007_workflow_template_real_process.sql), [0008_workflow_template_legal_guarantee.sql](../sql/seeds/0008_workflow_template_legal_guarantee.sql) y luego [0005_notification_rules.sql](../sql/seeds/0005_notification_rules.sql). No volver a ejecutar los seeds de plantillas antiguas (`0002`, `0004`, `0006`). Los seeds nuevos son idempotentes, pero presuponen que el reinicio quitó las versiones antiguas. La siguiente sincronización crea workflows solo para propiedades aceptadas con remate de hoy o futuro; las de fecha pasada o sin fecha quedan en «Propiedades sin workflow».

Para recrear solamente las instancias existentes al adoptar la versión 2, respaldar la base local, detener los procesos que escriben y ejecutar [reset-workflow-instances.sql](../sql/diagnostics/reset-workflow-instances.sql). Este script conserva las plantillas publicadas y las propiedades, pero elimina tareas, historial, evidencias y notificaciones de los workflows actuales. Ejecutar después el seed 0008, las reglas 0005 y una sincronización única.

`sql/workflow_mvp.sql` es una fotografía anterior y queda pendiente de regeneración cuando se confirme la base resultante. No se modificó ese archivo.

La versión 3 agrega fotos obligatorias en los pasos 8 y 10, notificación a revisión legal al registrar el formulario del paso 8, y cantidad de postores con resultado Adjudicado o No adjudicado en el paso 13. Aplicar la migración 0019 antes del seed 0009. Para los cinco workflows locales, el usuario autorizó reiniciar instancias e historial: respaldar, detener procesos que escriben, ejecutar reset-workflow-instances.sql, aplicar el seed v3 y sincronizar una vez. La versión publicada anterior permanece inmutable.
