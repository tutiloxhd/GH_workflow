# Notificaciones y Panel de control

> Alertas por tarea: [ADR 0018](adr/0018-alertas-por-tarea.md). Canal WhatsApp:
> [ADR 0017](adr/0017-canal-whatsapp-ultramsg.md). Textos y línea de tiempo del remate:
> [alertas-y-mensajes-remate.md](alertas-y-mensajes-remate.md). La alerta, el escalamiento y el
> SOS de cada tarea se configuran en el editor de flujos (sección «Alertas» de la tarea).

## 1. Objetivo

El sistema de notificaciones informa cambios relevantes del workflow y de sus tareas sin depender de correo electrónico. Los avisos se guardan en la base de datos, aparecen en la campana de la aplicación y permanecen en el historial incluso después de que el usuario los marca como leídos.

La configuración se administra desde **Panel de control > Notificaciones**. Solamente los usuarios con rol `ADMIN` pueden consultar o publicar cambios en las reglas.

## 2. Canales disponibles

El canal interno es el canal autoritativo:

- **Notificación interna:** se muestra en la campana de la aplicación.

Web Push está implementado como canal opcional para instalaciones compatibles de
Chrome y Edge. La persona lo activa en **Mi perfil** para cada dispositivo. El
mensaje del sistema es genérico; el detalle permanece en la aplicación y requiere
sesión. Para habilitarlo, se deben revisar y aplicar `sql/migrations/0018_web_push.sql`
y configurar `PUSH_VAPID_SUBJECT`, `PUSH_VAPID_PUBLIC_KEY` y
`PUSH_VAPID_PRIVATE_KEY` en API, worker y scheduler. Si no se configuran, el canal
permanece desactivado y siguen funcionando las notificaciones internas.

Genera las claves una sola vez por ambiente desde `apps/api` con
`node node_modules/web-push/src/cli.js generate-vapid-keys`. Guarda la clave
privada solo en variables de entorno seguras y no la cambies sin planificar la
renovación de las suscripciones. El endpoint del navegador y las claves de
suscripción son datos sensibles; no deben copiarse a logs o fixtures.

El SQL de push se aplicó en la base local de desarrollo el 2026-11-26 con
autorización del usuario. En otros ambientes requiere revisión y aprobación.
El snapshot consolidado de `0018_web_push.sql` se encuentra en
`sql/migrations/meta/0018_snapshot.json`. Reconcilia el esquema Drizzle con las
migraciones manuales 0010–0018. `db:generate` confirma que no quedan cambios de
esquema pendientes; la comprobación se realizó sin aplicar SQL a la base.

Para pruebas desde el túnel HTTPS de VS Code, configura en `apps/api/.env`
`WEB_ADDITIONAL_ORIGIN` con el origen exacto del enlace (sin barra final). La API
mantiene `WEB_ORIGIN=http://localhost:4200` y acepta escrituras únicamente desde
esos dos orígenes explícitos. Reinicia la API cuando cambie el enlace del túnel.

**WhatsApp (UltraMsg)** es un canal adicional para escalamientos y mensajes especiales del
remate. Cada regla del Panel indica si además se envía por WhatsApp (`is_whatsapp_enabled`).
Requiere `ULTRAMSG_INSTANCE_ID` y `ULTRAMSG_TOKEN` en worker y scheduler; sin ellas el canal
queda desactivado. El modo prueba (`WHATSAPP_TEST_MODE=1`, por defecto) redirige todo a
`WHATSAPP_TEST_RECIPIENT` con el prefijo `[PRUEBA → destino original: …]`. El número de cada
persona se guarda normalizado en `users.whatsapp_phone`; sin número, el mensaje queda registrado
como `CANCELLED` con `MISSING_PHONE`. Prueba manual del canal (envío real, requiere autorización):
`npm run whatsapp:send-test`.

No se envían correos todavía. Nodemailer o SMTP no forman parte del flujo activo actual.

## 3. Eventos configurables

Cada versión de plantilla de workflow tiene un conjunto versionado de reglas. Todas las reglas pueden activarse o desactivarse desde el Panel de control.

| Regla                   | Cuándo se activa                                  | Destinatarios                                                 | Momento                                                                                        |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `TASK_ASSIGNED`         | Una tarea se activa o se asigna                   | Titular actual de la tarea                                    | Inmediato, después de confirmar el evento                                                      |
| `TASK_REMINDER`         | La tarea tiene alerta configurada                 | Titular actual de la tarea                                    | A la hora de alerta de la tarea                                                                |
| `TASK_ESCALATION`       | La tarea tiene escalamiento configurado           | Todos los usuarios activos con rol `ADMIN` (app + WhatsApp)   | A la hora de escalamiento de la tarea; de inmediato si ya pasó                                 |
| `TASK_OVERDUE`          | Una tarea abierta alcanza su fecha de vencimiento | Titular actual de la tarea                                    | En el vencimiento; si se recalcula y ya está vencida, se programa para procesamiento inmediato |
| `TASK_COMPLETED`        | Una tarea se completa                             | Titular de la tarea completada                                | Inmediato, después de confirmar la operación                                                   |
| `WORKFLOW_SUSPENDED`    | El workflow se suspende                           | Todos sus participantes activos                               | Inmediato, después de confirmar la suspensión                                                  |
| `WORKFLOW_RESUMED`      | El workflow se reanuda                            | Todos sus participantes activos                               | Inmediato, después de confirmar la reanudación                                                 |
| `WORKFLOW_CANCELLED`    | El workflow se cancela                            | Todos sus participantes activos                               | Inmediato, después de confirmar la cancelación                                                 |
| `WORKFLOW_REPROGRAMMED` | Se aplica una nueva fecha de remate               | Todos sus participantes activos                               | Inmediato, después de confirmar la reprogramación                                              |

Además, en la plantilla v1 actual: `DAILY_DIGEST` (resumen diario, solo app), `PARTICIPANT_ASSIGNED`,
`PARTICIPANT_UNASSIGNED`, `AUCTION_EVE`, `GUARANTEE_BRIEFING`, `PARTICIPATION_DECLINED`,
`AUCTION_AWARDED`, `AUCTION_NOT_AWARDED` y `TASK_SOS`. Destinatarios, momentos y textos en
[alertas-y-mensajes-remate.md](alertas-y-mensajes-remate.md). La suspensión por «No participa»
no repite el aviso genérico `WORKFLOW_SUSPENDED`.

Los destinatarios de eventos de workflow se obtienen con `DISTINCT`, por lo que una persona que ocupe más de una participación recibe un solo aviso por evento.

## 4. Reglas de tiempo

Desde el ADR 0018 los momentos los define **cada tarea** de la plantilla, no el Panel: una
alerta, un plazo y un escalamiento, cada uno como referencia + minutos. Las referencias son las
fechas de la propiedad (`AUCTION_AT`, `GUARANTEE_PAYMENT_AT`, …), la apertura y el cierre del
horario de garantía del tribunal (`GUARANTEE_WINDOW_START` / `_END`) y las 00:00 del día del
remate (`AUCTION_DAY`). Se calculan al activar la tarea y se recalculan al reprogramar. La
anticipación en horas del Panel ya no se usa; el recordatorio de 48 h y el escalamiento de 24 h
se eliminaron.

- **Alerta** (`TASK_REMINDER`): al titular, solo si la hora aún no pasó.
- **Vencimiento** (`TASK_OVERDUE`): al titular; de inmediato si la tarea ya está vencida.
- **Escalamiento** (`TASK_ESCALATION`): a los ADMIN activos, por app y WhatsApp; de inmediato si
  la hora ya pasó. Registra `TASK_ESCALATED` en el historial. Un plazo incumplido nunca
  suspende el workflow: decide un administrador.
- **Resumen diario** (`DAILY_DIGEST`): una vez al día por persona con tareas abiertas, a la hora
  configurada (09:00 por defecto), solo en días hábiles salvo configuración contraria.

Una tarea genera avisos programados solamente si está en `READY` o `IN_PROGRESS`, tiene la hora
correspondiente calculada y la regla está activa. Si falta una fecha de referencia (por ejemplo,
el horario del tribunal), ese aviso no se programa: no se inventa una hora.

## 5. Cambios de estado de una tarea

### Activación o asignación

Se crea la notificación inmediata de asignación y se programan recordatorio, escalamiento y vencimiento según las reglas vigentes.

### Cambio de titular, fecha o reanudación

Los jobs pendientes anteriores se cancelan y se generan otros con el titular, fecha y reglas actuales. Esto evita que un antiguo titular reciba un aviso futuro.

### Suspensión

Se cancelan los jobs pendientes de la tarea. La suspensión no congela ni desplaza el tiempo: al reanudar se vuelve a evaluar la fecha original o la fecha recalculada por la operación de reprogramación.

### Cancelación o finalización

Se cancelan los jobs pendientes. Al completar, además, se crea el aviso `TASK_COMPLETED` cuando su regla está activa.

## 6. Persistencia, lectura y navegación

Las notificaciones creadas se guardan en `notifications`. No desaparecen al cerrar sesión, recargar la página o reiniciar los procesos.

Estados visibles:

- **No leída:** incrementa el contador de la campana.
- **Leída:** permanece en el historial, pero deja de incrementar el contador.

El usuario puede marcar una notificación individual o usar **Marcar todas como leídas**.

Al hacer clic:

- Una notificación asociada a una tarea abre directamente el detalle de esa tarea.
- Una notificación general del workflow (por ejemplo, la víspera del remate) abre el workflow.
- El resumen diario no pertenece a un remate: abre **Mis tareas**.
- Antes de navegar, la notificación se marca como leída.

El frontend mantiene el contador mediante Server-Sent Events. La conexión informa cambios aproximadamente cada 15 segundos y existe una consulta de respaldo cada 60 segundos.

## 7. Panel de control

Ruta: `/panel-de-control`

Permiso requerido: `ADMIN`.

El panel permite:

1. Elegir la versión de plantilla de workflow cuando existe más de una (abre la más reciente).
2. Activar o desactivar cada aviso en la aplicación, agrupados en avisos de tareas, mensajes del
   remate y cambios del workflow.
3. Activar el envío por WhatsApp de cada aviso. El resumen diario es solo de la app.
4. Configurar los horarios: hora del resumen diario y si es solo en días hábiles, hora del
   mensaje del día de garantía y ventana de la víspera del remate (desde/hasta).
5. Elegir los destinatarios del aviso «Remate adjudicado» entre los usuarios activos.
6. Publicar los cambios como una nueva versión inmutable de reglas.

Los momentos de alerta, vencimiento y escalamiento de cada tarea ya no se configuran aquí: los
define la tarea en el editor de flujos (ADR 0018). La antigua anticipación en horas no se usa.

El número de WhatsApp de cada persona lo registra el administrador en **Usuarios > WhatsApp** o
la propia persona en **Mi perfil**. Se guarda normalizado (solo dígitos con código de país).

### Publicación de cambios

Al pulsar **Publicar cambios** se ejecuta una operación transaccional:

1. Se bloquea el conjunto publicado actual.
2. Se marca como no publicado.
3. Se crea un conjunto con número de versión incrementado.
4. Se copian las reglas enviadas, los horarios y los destinatarios de adjudicación. Si un
   cliente omite el canal WhatsApp, los horarios o los destinatarios, se conservan los de la
   versión anterior.
5. Los workflows asociados al conjunto anterior pasan al nuevo.
6. Después de confirmar la transacción, se cancelan y regeneran los jobs pendientes de sus tareas abiertas.

Por lo tanto, los cambios afectan:

- Todos los eventos nuevos.
- Los recordatorios, escalamientos y vencimientos todavía pendientes de tareas abiertas existentes.

No afectan:

- Notificaciones ya creadas.
- Avisos previos cuya hora ya pasó.
- Tareas completadas o canceladas.

## 8. Procesamiento técnico

El sistema separa eventos de negocio, jobs técnicos y notificaciones visibles.

### Outbox

Cada evento de workflow se registra dentro de la misma transacción que modifica el workflow. En esa transacción también se inserta una fila en `notification_outbox`. Los efectos se procesan solamente después del commit, por lo que una operación revertida no envía avisos.

El worker consulta hasta 25 filas por ciclo, usa bloqueo con lease de 60 segundos y `FOR UPDATE SKIP LOCKED`. Cuando no hay trabajo espera 5 segundos. Si falla una fila, libera el bloqueo, registra una causa sanitizada y reprograma el intento un minuto después.

### Scheduler

Los avisos con fecha futura viven en `notification_jobs`. El scheduler consulta trabajos vencidos cada 15 segundos y procesa lotes de hasta 25.

Cada job tiene:

- Estado `PENDING`, `PROCESSING`, `COMPLETED`, `CANCELLED` o `FAILED`.
- Lease de 60 segundos para recuperar trabajos abandonados.
- Máximo de 5 intentos.
- Backoff exponencial en minutos antes del siguiente intento.

Antes de materializar un aviso, el scheduler confirma que la tarea siga abierta y que el destinatario siga siendo válido. Si no, cancela el job.

Los avisos del workflow sin tarea (víspera del remate y mensaje de garantía) también son jobs,
con `task_instance_id` nulo. Se replanifican al confirmar participantes, aprobar la garantía,
reasignar, suspender, reanudar o reprogramar: un aviso ya enviado no se repite y uno que dejó de
corresponder se cancela. El scheduler también envía el resumen diario.

### WhatsApp

El worker envía la cola `whatsapp_messages` de a un mensaje, con una pausa aleatoria entre
`WHATSAPP_SEND_INTERVAL_MIN_MS` y `_MAX_MS` (3 a 5 s) antes de cada envío. Antes de cada lote
consulta el estado de la sesión: si no está `authenticated`, pospone un minuto sin gastar
intentos. Reintenta hasta 3 veces con espera creciente solo ante errores transitorios (red,
timeout, 429, 5xx); un token inválido, un número rechazado o una respuesta que no confirma el
envío quedan `FAILED`. Los documentos (por ahora, un Word en blanco) se envían como un segundo
mensaje.

### Idempotencia

Las notificaciones y jobs usan claves de deduplicación únicas. Un reintento del mismo evento no crea una segunda notificación para el mismo usuario.

## 9. Tablas relacionadas

- `notification_rule_sets`: versiones de reglas por versión de plantilla.
- `notification_rules`: activación de cada evento en la app y por WhatsApp
  (`is_whatsapp_enabled`). `offset_minutes` queda solo por compatibilidad.
- `workflow_notification_rule_sets`: conjunto de reglas asociado a cada instancia.
- `notification_outbox`: eventos pendientes de materialización.
- `notification_jobs`: avisos futuros, reintentos y estado técnico.
- `notifications`: avisos permanentes visibles para usuarios (`workflow_instance_id` nulo en el
  resumen diario).
- `notification_rule_set_settings`: hora del resumen diario, ventana de la víspera y hora del
  mensaje de garantía, por conjunto de reglas.
- `notification_award_recipients`: quiénes reciben el aviso de remate adjudicado.
- `whatsapp_messages`: cola y registro de cada mensaje de WhatsApp (destino, estado, intentos,
  id del proveedor y error saneado).
- `workflow_events`: historial de negocio que origina los efectos.

La columna física del tipo de evento se llama `event_type`; no se utiliza `trigger` como nombre de columna SQL.

## 10. Procesos requeridos

En el servidor deben ejecutarse por separado:

```powershell
cd apps/api
npm run notifications:worker:start
npm run notifications:scheduler:start
```

En desarrollo se pueden ejecutar:

```powershell
cd apps/api
npm run notifications:worker
npm run notifications:scheduler
```

La API por sí sola permite consultar y marcar notificaciones, pero no reemplaza al worker ni al scheduler. Si estos procesos no están activos, los eventos quedan persistidos y se procesan cuando vuelvan a iniciar.

## 11. API

Endpoints para usuarios autenticados:

- `GET /api/notifications`: listado paginado.
- `GET /api/notifications/unread-count`: cantidad no leída.
- `GET /api/notifications/stream`: actualizaciones SSE.
- `POST /api/notifications/:notificationId/read`: marcar una notificación propia.
- `POST /api/notifications/read-all`: marcar todas como leídas.

Endpoints exclusivos para `ADMIN`:

- `GET /api/notification-rules`: conjuntos publicados.
- `PUT /api/notification-rules/:ruleSetId`: publicar una nueva versión (reglas, `settings` y
  `awardRecipientIds`).
- `PATCH /api/users/:userId/contact`: registrar o borrar el número de WhatsApp de un usuario.

`PUT /api/auth/me` acepta además `whatsappPhone` para que cada persona actualice su número.

La actualización exige una regla por cada evento de la primera versión y no acepta eventos
duplicados; los eventos agregados después pueden omitirse y quedan desactivados. Publicar una
plantilla nueva copia las reglas, el canal WhatsApp, los horarios y los destinatarios de la
plantilla que estaba activa.

## 12. Diagnóstico básico

Si no aparecen notificaciones, revisar en este orden:

1. Que el evento esté activo en **Panel de control > Notificaciones**.
2. Que el workflow tenga un conjunto en `workflow_notification_rule_sets`.
3. Que el destinatario esté activo y corresponda a la regla.
4. Que el worker y scheduler estén ejecutándose.
5. Que `notification_outbox` no tenga filas con `last_error`.
6. Que `notification_jobs` no esté en `FAILED` o haya sido cancelado por cambio de estado o titular.
7. Que la notificación no haya sido creada previamente con la misma clave de deduplicación.
8. Para WhatsApp: que la regla tenga WhatsApp activo, que el usuario tenga `whatsapp_phone` y el
   `last_error` de `whatsapp_messages` (`MISSING_PHONE`, `INSTANCE_QR`, `INVALID_TOKEN`, …).

Las reglas de configuración se aplican hacia adelante. Publicar una nueva versión también reconstruye los avisos futuros de tareas abiertas, pero nunca reescribe el historial de notificaciones ya emitidas.
