# Traspaso: rama `feature/whatsapp-notifications`

Informe para quien continúe el trabajo. Estado al 2026-12-04. **Nada está commiteado**: todos
los cambios están en el árbol de trabajo de la rama (ver `git status`). Las reglas de
[AGENTS.md](../AGENTS.md) siguen vigentes: sin dependencias nuevas, sin escribir en bases
compartidas, sin secretos en archivos versionados.

## 1. Qué se pidió

1. **Alertas por tarea**: alerta al titular, plazo y escalamiento a ADMIN, anclados al horario
   de garantía del tribunal (por propiedad) y a la hora del remate. Configurable por tarea en el
   editor de flujos. Un plazo incumplido **no suspende**: escala y un administrador decide.
2. **Mensajes especiales por WhatsApp (UltraMsg)** a gestor, postor o ambos: asignación y
   reasignación, víspera del remate, día de garantía («Participa»), «No participa» (suspende),
   resultado (adjudicado / no adjudicado), SOS y escalamientos.
3. **Avisos solo en la app**: «Se te ha activado una tarea» y resumen diario (09:00, días
   hábiles, configurable).
4. **Plantilla nueva**: tareas 3 y 11 pasan a «Revisión de garantía» y «Revisión de
   participación» con la decisión Participa / No participa; se unen las tareas 4 y 7; la tarea
   «Preparar participación» admite SOS. Tras limpiar la base, esa plantilla quedó como **v1**.

Especificación funcional y textos de los mensajes: [alertas-y-mensajes-remate.md](alertas-y-mensajes-remate.md).
Decisiones técnicas: [ADR 0017](adr/0017-canal-whatsapp-ultramsg.md) (canal WhatsApp) y
[ADR 0018](adr/0018-alertas-por-tarea.md) (alertas por tarea). Operación:
[notificaciones-y-panel-de-control.md](notificaciones-y-panel-de-control.md).

## 2. Decisiones del usuario que no están en el código

- Teléfono en **una columna normalizada** (`users.whatsapp_phone`, solo dígitos con código de
  país). Lo cargan el administrador y la propia persona.
- Resumen diario en días hábiles, pero configurable. Riesgo de bloqueo de UltraMsg aceptado.
- Escalamientos **solo a ADMIN**. El aviso de «Remate adjudicado» va a los destinatarios que se
  configuren en el Panel (por ahora, el responsable del sistema).
- «Mañana del día de garantía» = 08:00. La ficha del postor sale con la Revisión de garantía; la
  Revisión de participación positiva no envía mensaje.
- El formulario del Poder Judicial es, **por ahora, un Word en blanco** generado en código.
- Los workflows antiguos se podían eliminar; la plantilla construida como «v4» pasó a ser **v1**.
- La notificación del resumen diario abre «Mis tareas».

## 3. Definición de alertas y mensajes

Fuente: [alertas-y-mensajes-remate.md](alertas-y-mensajes-remate.md). Los valores de abajo son
los de la plantilla v1 sembrada (seed 0011). Cada tarea los puede cambiar en el editor de flujos.

### 3.1 Fechas de referencia (por propiedad, desde admin_new)

| Referencia | Código | Origen |
|---|---|---|
| Apertura de garantía | `GUARANTEE_WINDOW_START` | día de pago de garantía + `guarantee_window_start` |
| Cierre de garantía | `GUARANTEE_WINDOW_END` | día de pago de garantía + `guarantee_window_end` |
| Día del remate | `AUCTION_DAY` | fecha del remate a las 00:00 (Santiago) |
| Remate | `AUCTION_AT` | fecha y hora del remate |
| Devolución de garantía | `GUARANTEE_RETURN_AT` | plazo para retirar el Vale Vista si no se adjudica |
| Activación | `TASK_ACTIVATED_AT` | cuando la tarea queda lista |

Los momentos se calculan al activar la tarea y se recalculan si se reprograma el remate. Si falta
una fecha u hora, ese aviso no se programa (la tarea queda sin vencimiento o sin alerta).

### 3.2 Alertas por tarea (plantilla v1)

| # | Código | Tarea | Responsable | Alerta (app, al titular) | Vence (app, al titular) | Escala a ADMIN (app + WhatsApp) |
|---|---|---|---|---|---|---|
| 1 | `ACCEPT_PROPERTY` | Aceptar propiedad | ADMIN | — | activación + 3 d hábiles | — |
| 2 | `ASSIGN_MANAGER_AND_BIDDER` | Asignar gestor y postor | ADMIN | — | activación + 3 d hábiles | — |
| 3 | `GUARANTEE_REVIEW` | Revisión de garantía · Participa / No participa | Revisor legal | apertura | apertura + 30 min | apertura + 30 min |
| 4 | `GENERATE_VALE_VISTA_LETTER_AND_FORM` | Generar carta Vale Vista y formulario | ADMIN | — | cierre | — |
| 5 | `SEND_LETTER_TO_GENERAL_MANAGER` | Enviar carta al gerente general | ADMIN | — | cierre | — |
| 6 | `SEND_LETTER_TO_BANK` | Gerente general envía carta al banco | ADMIN | — | cierre − 60 min | cierre − 30 min |
| 7 | `COLLECT_VALE_VISTA` | Retirar Vale Vista | Gestor | — | cierre − 30 min | cierre − 10 min |
| 8 | `CONSIGN_GUARANTEE` | Consignar garantía | Revisor legal | cierre − 30 min | cierre | cierre |
| 9 | `DELIVER_TO_COURT_AND_RECORD_EVIDENCE` | Entregar Vale Vista y formulario al tribunal | Gestor | — | cierre | cierre + 10 min |
| 10 | `PARTICIPATION_REVIEW` | Revisión de participación · Participa / No participa | Revisor legal | día del remate 09:00 | día del remate 09:30 | día del remate 09:30 |
| 11 | `PREPARE_PARTICIPATION_AND_ALERTS` | Preparar participación · permite SOS | Postor | remate − 60 min | remate − 50 min | remate − 50 min, o de inmediato con SOS |
| 12 | `PARTICIPATE_AND_RECORD_RESULT` | Ingresar, participar y registrar resultado | Postor | — | remate − 20 min | remate − 20 min |

Ejemplo con horario de tribunal 09:00–11:30: la tarea 3 avisa a las 09:00 y escala a las 09:30;
la 6 vence a las 10:30 y escala a las 11:00; la 7 vence a las 11:00 y escala a las 11:20; la 8
avisa a las 11:00 y escala a las 11:30; la 9 vence a las 11:30 y escala a las 11:40.

Reglas:

- Un plazo incumplido **no suspende**: se escala y un administrador decide.
- Si el escalamiento ya pasó cuando la tarea se activa, sale de inmediato.
- Elegir **«No participa»** en las tareas 3 o 10 y completar la tarea **suspende el workflow**
  (efecto `SUSPEND_WORKFLOW` de la opción) y cancela los avisos pendientes.
- **SOS** (tarea 11): escala de inmediato con el motivo. La tarea sigue abierta y un
  administrador puede cambiar al postor.

### 3.3 Avisos solo en la app

| Aviso | Evento | Destinatario | Momento |
|---|---|---|---|
| Se te ha activado una tarea | `TASK_ASSIGNED` | Titular | Al activarse o asignarse |
| Resumen diario de tareas pendientes | `DAILY_DIGEST` | Cada persona con tareas abiertas | 09:00, solo días hábiles (configurable) |
| Alerta de tarea | `TASK_REMINDER` | Titular | Columna «Alerta» de §3.2 |
| Tarea vencida | `TASK_OVERDUE` | Titular | Columna «Vence» de §3.2 |
| Tarea completada, evidencia, cambios del workflow | `TASK_COMPLETED`, `EVIDENCE_SUBMITTED`, `WORKFLOW_*` | Según la regla | Al ocurrir |

### 3.4 Mensajes especiales (app + WhatsApp)

El rol se calcula por workflow: **gestor**, **postor** o **ambos**. Si una persona tiene los dos
roles, recibe un solo mensaje que reúne ambos contenidos.

| Mensaje | Evento | Destinatario | Cuándo |
|---|---|---|---|
| Asignación | `PARTICIPANT_ASSIGNED` | Gestor y postor | Al completarse la tarea 2 (manual o por sincronización) o al reasignar; quien entra recibe los mensajes vigentes |
| Ya no eres gestor/postor | `PARTICIPANT_UNASSIGNED` | Quien deja el rol | Al reasignar |
| Víspera del remate | `AUCTION_EVE` | Gestor y postor | Día anterior al remate, repartido entre 15:00 y 18:00; no se envía de forma retroactiva |
| Día de garantía: se participa | `GUARANTEE_BRIEFING` | Gestor: hora límite (cierre) + Word adjunto. Postor: causa, tribunal, corte, fecha y hora, postura mínima, puja máxima y link si es videollamada | 08:00 del día de garantía, o de inmediato si «Participa» se registra después |
| No participa | `PARTICIPATION_DECLINED` | Gestor y postor | Al completar la tarea 3 o 10 con «No participa»: «se suspendió, no vayas» |
| Remate adjudicado | `AUCTION_AWARDED` | Destinatarios configurados en el Panel | Al registrar el resultado |
| Remate no adjudicado | `AUCTION_NOT_AWARDED` | Gestor | Al registrar el resultado: retirar el Vale Vista antes de la devolución de garantía |
| Escalamiento | `TASK_ESCALATION` | ADMIN activos | Columna «Escala» de §3.2 |
| SOS | `TASK_SOS` | ADMIN activos | Al pulsar SOS en la tarea 11 |

Los textos están en `apps/api/src/modules/notifications/domain/auction-messages.ts`. Si falta
un dato de la propiedad (puja máxima, link), esa línea se omite.

### 3.5 Configuración (Panel de control)

Se versiona con cada conjunto de reglas. Valores por defecto:

- Cada aviso se puede activar en la app y, aparte, por WhatsApp. WhatsApp viene activo en los
  escalamientos y en los mensajes especiales; el resumen diario es solo de la app.
- Resumen diario: 09:00, solo días hábiles.
- Mensaje del día de garantía: 08:00.
- Ventana de la víspera: 15:00–18:00.
- Destinatarios de «Remate adjudicado»: ninguno hasta que se configuren.

## 4. Qué se implementó

### 4.1 Base de datos

- [0019_evidence_photos.sql](../sql/migrations/0019_evidence_photos.sql): `DROP CONSTRAINT IF EXISTS`
  → `DROP CONSTRAINT` (lo primero no existe en MySQL 8). Autorizado por el usuario.
- [0020_task_alerts_whatsapp.sql](../sql/migrations/0020_task_alerts_whatsapp.sql) (+ snapshot y
  journal): columnas de alerta y escalamiento en `task_definitions` y `task_instances`
  (`alert_*`, `escalation_*`, `alert_at`, `escalation_at`, `allows_sos`),
  `users.whatsapp_phone`, `properties.minimum_bid_clp` / `maximum_bid_clp` / `auction_video_url`,
  `notification_rules.is_whatsapp_enabled`, `notifications.workflow_instance_id` nulable,
  `notification_jobs.workflow_instance_id` (con back-fill), y las tablas
  `notification_rule_set_settings`, `notification_award_recipients` y `whatsapp_messages`.
- [0011_workflow_template_remate_v1.sql](../sql/seeds/0011_workflow_template_remate_v1.sql):
  plantilla única `REMATE_JUDICIAL` v1, **autónoma** (12 tareas, 11 dependencias, 19 reglas y su
  configuración). Los seeds `0002` y `0004`–`0010` son históricos.
- [reset-workflow-data.sql](../sql/diagnostics/reset-workflow-data.sql) y
  `reset-workflow-instances.sql` borran también las tablas nuevas.
- [workflow_mvp.sql](../sql/workflow_mvp.sql) regenerado: estructura, migraciones 0000–0020,
  roles, plantilla v1 y los 4 usuarios demo. Sin usuarios sincronizados ni propiedades.
- [sql-nacho/](../sql-nacho/README.md): copia de referencia de todos los SQL que esta rama creó o
  modificó (migraciones 0019 y 0020 con su metadata, seeds 0010 y 0011, scripts de limpieza y
  `workflow_mvp.sql`). **Solo sirve para ubicar el trabajo: no se ejecuta.** La fuente de
  verdad sigue siendo `sql/`, porque el migrador y las pruebas leen desde allí.

### 4.2 Backend (`apps/api`)

**Dominio del workflow**

- `due-date.ts`: referencias nuevas `GUARANTEE_WINDOW_START`, `GUARANTEE_WINDOW_END`,
  `AUCTION_DAY` y `computeTaskSchedule` (alerta y escalamiento).
- `evidence-forms.ts`: una opción de lista puede tener `effect: 'SUSPEND_WORKFLOW'`.
- `task-commands.ts`: completar con una opción que suspende registra `PARTICIPATION_DECLINED` y
  suspende el workflow. Comando nuevo `raiseTaskSos`.
- `workflow-administration.ts`: `PARTICIPANT_UNASSIGNED` al reasignar; al reanudar se activan
  las tareas listas.
- Documentos por tarea (`task-documents.ts`, `platform/documents/blank-docx.ts`): Word en blanco
  generado con un ZIP mínimo, sin dependencias.

**Notificaciones**

- `notification-processor.ts` (reescrito): alerta, vencimiento y escalamiento por tarea según la
  configuración de la tarea. Escalamientos solo a ADMIN. Se eliminó el esquema global 48 h / 24 h.
- `auction-notices.ts`: mensajes especiales del remate y jobs de workflow (víspera y día de
  garantía).
- `notice-delivery.ts`: crea la notificación de la app, encola push y, si la regla lo permite,
  WhatsApp. Sin teléfono, el mensaje queda `CANCELLED` con `MISSING_PHONE`.
- `daily-digest.ts`: resumen diario desde el scheduler.
- `whatsapp-deliveries.ts`: cola en `whatsapp_messages`, de a un mensaje con 3–5 s entre envíos,
  hasta 3 intentos solo ante errores de red o 5xx, y modo prueba que redirige todo a
  `WHATSAPP_TEST_RECIPIENT`. **Antes de cada lote consulta el estado de la sesión y solo envía
  si está `authenticated`** (ver §7).
- `whatsapp/ultramsg-client.ts`: `sendText`, `sendDocument` e `instanceStatus` con `fetch`
  nativo.
- `rule-set-configuration.ts`: horarios y destinatarios de adjudicación. Se copian al publicar
  reglas en el Panel y al publicar una plantilla.
- Textos de los mensajes: `notifications/domain/auction-messages.ts` (mantener en sincronía con
  la sección 4 de la especificación).

**API** (documentada en [openapi.yaml](../apps/api/openapi.yaml))

- `POST /api/tasks/:taskId/sos` y `GET /api/tasks/:taskId/documents/:documentKey`.
- La vista de tarea incluye `alertAt`, `escalationAt`, `allowsSos` y `documents`.
- Plantillas: `alert`, `escalation` (`{ reference, offsetMinutes }` o null) y `allowsSos` por
  tarea. El catálogo agrega `choiceOptionEffects`.
- Panel: `PUT /api/notification-rules/:id` acepta `isWhatsappEnabled` por regla, `settings` y
  `awardRecipientIds`. Si un cliente los omite, se conservan los de la versión anterior.
- Teléfono: `PATCH /api/users/:id/contact`, `whatsappPhone` en `POST /api/users` y en
  `PUT /api/auth/me`. Se normaliza al guardar (`+56 9 1234 5678` → `56912345678`).

**Configuración**: `ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN`, `WHATSAPP_TEST_MODE` (true por
defecto), `WHATSAPP_TEST_RECIPIENT` y `WHATSAPP_SEND_INTERVAL_MIN_MS` / `_MAX_MS`. Ver
`.env.example`. **Si hay credenciales y el modo prueba está activo sin destinatario, ningún
proceso arranca**, ni siquiera la migración.

**Script manual**: `npm run whatsapp:send-test` revisa la sesión y envía un mensaje fijo solo al
destinatario de prueba. Es un envío real: requiere autorización.

### 4.3 Frontend (`apps/web`)

- **Editor de flujos**: sección «Alertas» por tarea (nuevo componente
  `shared/deadline/schedule-rule-editor.ts`), casilla «Permite SOS» y, en las listas del
  formulario, la marca «suspende el workflow» por opción. El diagrama muestra las etiquetas
  Alerta, Escala y SOS.
- **Panel de control** (rehecho): avisos agrupados, interruptor de WhatsApp por aviso, horarios
  (resumen, día de garantía, ventana de víspera) y destinatarios de adjudicación. Se quitó la
  anticipación en horas, que ya no se usa.
- **Usuarios**: el teléfono se ingresa al crear y en el diálogo «WhatsApp» (`edit-contact-dialog.ts`).
  **Mi perfil**: campo WhatsApp.
- **Diálogo de tarea**: horas de alerta y escalamiento, descarga del documento, botón SOS con
  motivo y aviso de que la decisión «No participa» suspende el workflow.
- **Campana**: un aviso de tarea abre la tarea; uno de remate abre el workflow; el resumen
  diario abre «Mis tareas».

## 5. Estado de las bases locales

- **`workflow` (desarrollo)**: migraciones hasta la 0020, limpia, con la plantilla v1 de
  0011. Hay respaldo previo a la limpieza en el scratchpad de la sesión (temporal). Quedan tres
  workflows de prueba: 29 completado, 30 suspendido y 31 cancelado. Las propiedades 75 y 80
  tienen datos de garantía sintéticos; la sincronización los sobrescribe. Los 4 usuarios demo
  tienen un número de WhatsApp de prueba, y el gestor y el postor demo, la Región Metropolitana.
- **`workflow_test`**: limpia. El harness siembra solo `0001_roles` y `0011`.
- No se tocó ninguna base compartida ni admin_new.

## 6. Verificación

- API: `npm run typecheck`, `npx eslint .`, `npm run build` y `npm test` (264/264) desde
  PowerShell (bajo Bash, vitest falla de forma espuria).
- `prettier --check` falla en unos 70 archivos que esta rama no tocó (finales de línea CRLF).
  Es previo a esta rama; se formatearon solo los archivos nuevos.
- Web: `npm run build` y `npm test -- --watch=false` (51/51). Los avisos de presupuesto CSS de
  `app-shell` y `home-page` vienen de antes.
- Prueba manual contra la API local: recorrido completo, «No participa», SOS, escalamiento
  automático y mensaje del día de garantía con Word adjunto. Todo se generó y encoló bien en la
  app y en `whatsapp_messages`. **Ningún WhatsApp llegó** (ver §7).

## 7. Problema abierto: la sesión de UltraMsg no está conectada

`instance/status` responde `standby`; `instance/me` responde «instance is not connected». En
ese estado UltraMsg contesta `sent: true` con un id, pero deja el mensaje en su cola sin
entregarlo. Los 15 mensajes de prueba (ids 8690–8704) quedaron en estado `queue`. El worker ya
se corrigió para enviar solo con `authenticated`.

Pendiente:

1. Reconectar la sesión desde el panel de UltraMsg (QR o abrir WhatsApp en el teléfono
   vinculado). Antes de hacerlo, decidir si se vacía la cola: al reconectar, UltraMsg podría
   enviar de golpe los mensajes de prueba.
2. **Confirmar si la instancia es compartida.** Tiene 431 envíos anteriores y un mensaje en cola
   a un número ajeno a estas pruebas; parece que la usa otro sistema. Si es así, vaciar la cola
   afecta a ese sistema y conviene una instancia propia para el Workflow.
3. Con la sesión `authenticated`, repetir `npm run whatsapp:send-test` (con autorización) y
   después el flujo.

## 8. Pendientes

- **Etapa 6, sincronizador**: leer postura mínima, puja máxima y link de videollamada desde
  admin_new. Las columnas ya existen en `properties`. Falta saber cómo se llaman en admin_new,
  algo que definen los agentes del proyecto `sistema`. Hay que agregarlas a `SourceDetail`,
  `PropertySnapshot`, `hashSource`, `SNAPSHOT_FIELDS` y `snapshotColumns`, y evaluar incluir el
  horario de garantía en `REFERENCE_DATE_FIELDS`. Mientras no existan, los mensajes omiten esas
  líneas.
- **Texto del día de garantía enviado tarde**: dice «a las 11:30 de hoy» aunque se envíe después
  del día de garantía (pasa si «Participa» se registra tarde). Propuesta: indicar la fecha
  cuando no es el mismo día. Pendiente de aprobación.
- **Word real** del Poder Judicial (hoy en blanco) y automatización de las tareas 4 y 5.
- **Propiedades 64 y 74**: tienen remate futuro y no se les creó workflow en la sincronización.
  Probablemente ya no están aceptadas en admin_new; no se verificó.
- **Lockfiles**: `package-lock.json` de la raíz (sin seguimiento) y los de `apps/api` y `apps/web`
  ya aparecían modificados al empezar el trabajo. Esta rama no instaló dependencias; revisar si
  esos cambios deben entrar o descartarse.
- Commits y PR: los hace el usuario. Al revisar, separar los cambios de formato que dejó una
  pasada de Prettier dentro de archivos ya editados.

## 9. Cómo retomar: levantar y migrar en local

La guía general [LEVANTAR-PROYECTO.md](../LEVANTAR-PROYECTO.md) ya está actualizada con todo
esto (secciones 3.2, 3.4, 4 y 8). Requisitos y creación de las bases: sus secciones 1, 3.1, 4 y 5 (Node ≥ 22.22.3, MySQL 8 o MariaDB, bases
`workflow` y `workflow_test`, `npm install` en `apps/api` y `apps/web`). Lo que cambia con esta
rama está abajo.

### 9.1 Configurar `apps/api/.env`

Partir de `.env.example`. Además de las variables de base y `admin_new`, esta rama agrega seis
variables, todas del canal WhatsApp (ADR 0017). Se validan en
[env.ts](../apps/api/src/config/env.ts) al arrancar cualquier proceso, incluida la migración.

**Credenciales de UltraMsg**

| Variable | Formato | Para qué |
|---|---|---|
| `ULTRAMSG_INSTANCE_ID` | Dígitos, con o sin el prefijo `instance` (`1234` o `instance1234`) | Identifica la instancia: una sesión de WhatsApp Web vinculada a un número |
| `ULTRAMSG_TOKEN` | 8 a 100 caracteres alfanuméricos | Autoriza las llamadas a la API de UltraMsg |

- **Van juntas:** si se pone una sin la otra, la configuración falla.
- **Sin ninguna de las dos,** el canal WhatsApp queda apagado: nada se envía por WhatsApp y el
  resto de las notificaciones (app y push) sigue funcionando. Es lo normal para quien no
  trabaja en este canal.
- **Son secretas:** van solo en `.env`, que no se versiona, y nunca aparecen en los logs.

**Modo prueba**

| Variable | Valores | Por defecto |
|---|---|---|
| `WHATSAPP_TEST_MODE` | `true`/`false` o `1`/`0` | `true` |
| `WHATSAPP_TEST_RECIPIENT` | Solo dígitos con código de país, 8 a 15 (ej. `56912345678`, sin `+` ni espacios) | — |

- **Con el modo prueba activo,** todos los mensajes van a `WHATSAPP_TEST_RECIPIENT`, sin
  importar a quién estaban dirigidos.
- **Cada mensaje lleva un prefijo** con el destino real enmascarado:
  `[PRUEBA → destino original: 5697****919]`. Así se ve a quién habría llegado.
- **Viene activo por defecto** para que en desarrollo nunca se escriba a gestores o postores
  reales. Desactivarlo (`false`) es una decisión explícita, solo en el ambiente que deba enviar
  de verdad.
- **Si hay credenciales y el modo prueba está activo,** el número de prueba es obligatorio. Sin
  él no arranca ningún proceso.

**Ritmo de envío**

| Variable | Por defecto | Mínimo |
|---|---|---|
| `WHATSAPP_SEND_INTERVAL_MIN_MS` | `3000` (3 s) | `1000` |
| `WHATSAPP_SEND_INTERVAL_MAX_MS` | `5000` (5 s) | `1000` y ≥ el mínimo |

- **El worker envía de a un mensaje** y antes de cada uno espera un tiempo aleatorio entre ambos
  valores.
- **Sirve para no parecer un bot:** UltraMsg usa WhatsApp Web y Meta podría bloquear el número
  si recibe ráfagas.
- **Son opcionales:** si se omiten, quedan los valores por defecto. Si el máximo es menor que
  el mínimo, la configuración falla.

**Ejemplos**

Desarrollo, sin WhatsApp: no agregar ninguna.

Desarrollo, probando WhatsApp:

```
ULTRAMSG_INSTANCE_ID=<id de la instancia>
ULTRAMSG_TOKEN=<token>
WHATSAPP_TEST_MODE=true
WHATSAPP_TEST_RECIPIENT=<tu número, ej. 56912345678>
```

Producción, con envíos reales:

```
ULTRAMSG_INSTANCE_ID=<id>
ULTRAMSG_TOKEN=<token>
WHATSAPP_TEST_MODE=false
```

Aparte de estas variables, se necesitan dos cosas para que un WhatsApp llegue:

- **La persona tiene su número registrado** en **Usuarios › WhatsApp** o en **Mi perfil**. Si no,
  el mensaje queda `CANCELLED` con `MISSING_PHONE`.
- **La sesión de UltraMsg está conectada** (`authenticated`). Mientras no lo esté, el worker
  pospone los envíos (§7).

El `.env` nunca se versiona y no se comparten credenciales por el repositorio.

### 9.2 Opción A: base nueva desde la foto

En una base `workflow` **vacía** (el archivo borra y recrea tablas):

```bash
mysql --default-character-set=utf8mb4 -u <usuario> -p workflow -e "source sql/workflow_mvp.sql"
```

Queda con las migraciones 0000–0020 registradas, roles, plantilla v1 activa, reglas y los 4
usuarios demo. Contraseñas en la sección 3.3 de LEVANTAR-PROYECTO.md.

### 9.3 Opción B: base nueva desde migraciones y seeds

```bash
cd apps/api
npm run db:migrate
mysql --default-character-set=utf8mb4 -u <usuario> -p workflow -e "source ../../sql/seeds/0001_roles.sql"
mysql --default-character-set=utf8mb4 -u <usuario> -p workflow -e "source ../../sql/seeds/0011_workflow_template_remate_v1.sql"
```

Después, el primer administrador:

```bash
ADMIN_INITIAL_PASSWORD='<contraseña>' npm run users:create-admin -- --email <email> --name "<nombre>"
```

En PowerShell: `$env:ADMIN_INITIAL_PASSWORD='<contraseña>'; npm run users:create-admin -- …` y
luego `Remove-Item Env:ADMIN_INITIAL_PASSWORD`.

No ejecutar los seeds `0002` ni `0004`–`0010`: son históricos.

### 9.4 Opción C: actualizar una base local de antes de esta rama

Para quien ya tiene `workflow` con las plantillas v1–v3 y workflows. **Destructivo**: borra
workflows, tareas, historial, evidencias, notificaciones y plantillas. Conserva propiedades,
usuarios, roles y feriados.

1. Detener API, worker, scheduler y sincronizador (Ctrl+C en `npm run dev`).
2. Respaldar y verificar el respaldo:
   `mysqldump --single-transaction --routines -u <usuario> -p workflow > respaldo-workflow.sql`
   (en PowerShell, `--result-file=respaldo-workflow.sql` en lugar de `>`).
3. Aplicar las migraciones pendientes: `cd apps/api && npm run db:migrate`. Si la 0019 había
   quedado a medias por `DROP CONSTRAINT IF EXISTS`, revisar la base antes de seguir: el
   migrador intentará aplicarla de nuevo.
4. Limpiar con el cliente `mysql` (sin `--force`; requiere permiso para crear procedimientos):
   `mysql --default-character-set=utf8mb4 -u <usuario> -p workflow -e "source ../../sql/diagnostics/reset-workflow-data.sql"`
5. Sembrar `0001_roles.sql` y `0011_workflow_template_remate_v1.sql` como en la opción B. La
   consulta final del seed debe mostrar `version 1, is_active 1, task_count 12,
   dependency_count 11, rule_count 19, settings_count 1`.
6. Volver a levantar todo. La sincronización recrea los workflows de las propiedades aceptadas
   con remate de hoy o futuro.

Si `workflow_test` arrastra plantillas viejas, las pruebas fallan con códigos de la v3
(`LEGAL_REVIEW`, `PREPARE_SUBMISSION_FORM`). Se corrige con los pasos 4 y 5 sobre
`workflow_test`. Las migraciones de `workflow_test` las aplica el propio harness.

### 9.5 Levantar y comprobar

```bash
npm run dev      # desde la raíz: API, web, sincronizador, worker y scheduler
```

- Abrir http://localhost:4200 e ingresar con un usuario demo.
- En el log del worker debe aparecer `notifications.worker_started` con `isWhatsappEnabled` y
  `isWhatsappTestMode`.
- Si el worker registra `whatsapp.instance_not_ready`, la sesión de UltraMsg no está conectada
  (§7). Los mensajes quedan pendientes en `whatsapp_messages` hasta que se conecte.
- Prueba de envío real, solo con autorización: `npm run whatsapp:send-test` en `apps/api`. No
  envía si la sesión no está `authenticated`.
- Para que una persona reciba WhatsApp debe tener número en **Usuarios › WhatsApp** o en
  **Mi perfil**. Sin número, sus mensajes quedan `CANCELLED` con `MISSING_PHONE`.
- Gestor y postor deben ser de la región de la propiedad (salvo el postor en remates por
  videollamada). Si no, la asignación responde `INVALID_PARTICIPANT`.

### 9.6 Pruebas

Desde **PowerShell** (bajo Bash, vitest falla de forma espuria):

```powershell
cd apps/api; npm run typecheck; npx eslint .; npm test; npm run build
cd ../web;   npm run build; npm test -- --watch=false
```

Resultado esperado al cierre de esta rama: API 264/264 y web 51/51.
