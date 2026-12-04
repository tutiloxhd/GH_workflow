# SQL de la rama `feature/whatsapp-notifications`

Copia de los archivos SQL nuevos o modificados en esta rama (alertas por tarea y canal WhatsApp).
Se tomó el 2026-12-04. Contexto en
[docs/traspaso-rama-whatsapp-y-alertas.md](../docs/traspaso-rama-whatsapp-y-alertas.md).

> **Carpeta de referencia, no se ejecuta.** Sirve para ubicar el trabajo SQL de esta rama. Los
> originales están en `sql/` y son la fuente de verdad: el migrador lee `sql/migrations` y las
> pruebas leen `sql/seeds`. Estas copias pueden quedar desactualizadas; ante cualquier duda,
> manda `sql/`.

## Contenido

| Archivo | Estado | Qué hace |
|---|---|---|
| `migrations/0019_evidence_photos.sql` | modificado | `DROP CONSTRAINT IF EXISTS` → `DROP CONSTRAINT` (compatible con MySQL 8 y MariaDB) |
| `migrations/0020_task_alerts_whatsapp.sql` | nuevo | Alertas y escalamiento por tarea, SOS, teléfono de WhatsApp, postura y puja, configuración del Panel, destinatarios de adjudicación y cola `whatsapp_messages` |
| `migrations/meta/0020_snapshot.json`, `_journal.json` | nuevo / modificado | Metadatos de drizzle-kit para la 0020 |
| `seeds/0011_workflow_template_remate_v1.sql` | nuevo | Plantilla única `REMATE_JUDICIAL` v1: 12 tareas, alertas, 19 reglas y su configuración. Autónoma |
| `seeds/0010_workflow_template_v4_alerts.sql` | nuevo (histórico) | La misma plantilla como «v4» sobre la v3. Reemplazada por 0011; no ejecutar |
| `diagnostics/reset-workflow-data.sql` | modificado | Limpieza total; ahora también borra las tablas nuevas |
| `diagnostics/reset-workflow-instances.sql` | modificado | Limpieza de instancias; ahora también borra las tablas nuevas |
| `workflow_mvp.sql` | regenerado | Foto de la base de desarrollo: estructura, migraciones 0000–0020, roles, plantilla v1 y usuarios demo |

## Orden para una base local existente (solo desarrollo, con respaldo)

1. Detener la API, el worker, el scheduler y el sincronizador, y respaldar la base.
2. `npm run db:migrate` en `apps/api`. Aplica la 0020 desde `sql/migrations`.
3. `mysql --default-character-set=utf8mb4 … < sql/diagnostics/reset-workflow-data.sql`
4. Seeds `sql/seeds/0001_roles.sql` y `sql/seeds/0011_workflow_template_remate_v1.sql`. La
   verificación final debe mostrar la v1 activa con 12 tareas, 11 dependencias, 19 reglas y 1
   configuración.

Para una base nueva y vacía basta con cargar `workflow_mvp.sql`. Nunca en QA ni en producción.
