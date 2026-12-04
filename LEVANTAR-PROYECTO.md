# Cómo levantar el proyecto en local

Guía para poner a andar el MVP «Workflow de Remates» (API, frontend y sincronizador con `admin_new`) en un equipo de desarrollo.

Antes de modificar código, lee [AGENTS.md](./AGENTS.md); cada app tiene además su propio `AGENTS.md`.

## 1. Requisitos

| Herramienta | Versión |
| --- | --- |
| Node.js | 22.22.3 o superior (lo exige Angular 22) |
| npm | el que viene con Node |
| MySQL o MariaDB | compatible con el esquema MySQL 8; cliente `mysql` en el PATH |
| `admin_new` de pruebas | copia con `propiedad`, `dato_propiedad` y `datos_lremate` |

No se usa Docker.

## 2. Estructura

```text
apps/api/    API Express + TypeScript y el sincronizador (proceso aparte)
apps/web/    frontend Angular 22
sql/         workflow_mvp.sql (base lista), migrations/ y seeds/
docs/        modelo de datos, plan de la fase 1 y ADRs
references/  maqueta y prototipo de referencia (solo lectura)
```

## 3. Base de datos

Se usan tres bases:

| Base | Para qué | Acceso de la app |
| --- | --- | --- |
| `workflow` | la del MVP | lectura y escritura |
| `workflow_test` | pruebas automatizadas; se recrea durante las pruebas | lectura y escritura |
| `workflow_test_admin_new` | réplica mínima sintética creada por las pruebas | lectura y escritura |
| tu `admin_new` de pruebas | origen de las propiedades | **solo lectura** |

Las pruebas crean además `workflow_test_admin_new`, una réplica mínima de `admin_new`. Nunca leen tu `admin_new`.

### 3.1 Crear las bases y el usuario

Como root en MySQL (cambia la contraseña y el nombre de tu `admin_new` si es otro):

```sql
CREATE DATABASE workflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE workflow_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE workflow_test_admin_new CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER 'workflow_app'@'localhost' IDENTIFIED BY 'una-clave-local';
GRANT ALL PRIVILEGES ON workflow.* TO 'workflow_app'@'localhost';
GRANT ALL PRIVILEGES ON workflow_test.* TO 'workflow_app'@'localhost';
GRANT ALL PRIVILEGES ON workflow_test_admin_new.* TO 'workflow_app'@'localhost';
GRANT SELECT ON admin_new.* TO 'workflow_app'@'localhost';
```

También puedes usar root en local; el usuario dedicado evita escribir en `admin_new` por error.

### 3.2 Cargar la base del MVP

Hay una sola plantilla de workflow: `REMATE_JUDICIAL` **v1**, que incluye alertas por tarea,
decisiones Participa / No participa, SOS y WhatsApp (ADR 0017 y 0018). Hay dos formas de dejar
`workflow` lista; los comandos funcionan igual en bash y PowerShell desde la raíz del
repositorio.

**Opción A: desde la foto** [sql/workflow_mvp.sql](sql/workflow_mvp.sql). Trae la estructura,
las migraciones `0000`–`0020` registradas, los roles, la plantilla v1 activa con sus reglas y
los usuarios de desarrollo de la sección 3.3.

```bash
mysql --default-character-set=utf8mb4 -u workflow_app -p workflow -e "source sql/workflow_mvp.sql"
```

> Este archivo borra y recrea tablas: cárgalo solo en una base vacía o desechable.

**Opción B: desde migraciones y seeds.** Con `apps/api/.env` configurado (sección 4):

```bash
cd apps/api
npm run db:migrate
mysql --default-character-set=utf8mb4 -u workflow_app -p workflow -e "source ../../sql/seeds/0001_roles.sql"
mysql --default-character-set=utf8mb4 -u workflow_app -p workflow -e "source ../../sql/seeds/0011_workflow_template_remate_v1.sql"
ADMIN_INITIAL_PASSWORD='<contraseña>' npm run users:create-admin -- --email <email> --name "<nombre>"
```

La consulta final del seed `0011` debe mostrar `version 1`, `is_active 1`, `task_count 12`,
`dependency_count 11`, `rule_count 19` y `settings_count 1`. Los seeds `0002` y `0004`–`0010`
son históricos: no los ejecutes.

En PowerShell, ejecuta el comando de creación de usuario así y elimina la variable al terminar:
`$env:ADMIN_INITIAL_PASSWORD='<contraseña>'; npm run users:create-admin -- --email <email> --name "<nombre>"`;
después `Remove-Item Env:ADMIN_INITIAL_PASSWORD`. En Bash, antepone
`ADMIN_INITIAL_PASSWORD='<contraseña>'` al comando como en el ejemplo.

`workflow_test` no se carga: las pruebas aplican las migraciones y los seeds `0001` y `0011`
por su cuenta.

### 3.3 Usuarios de desarrollo

Vienen en `workflow_mvp.sql` (opción A). Con la opción B se crea solo el administrador. Son cuentas de prueba locales: no las reutilices en ningún otro ambiente.

| Rol           | Correo                           | Contraseña          |
| ------------- | -------------------------------- | -------------------- |
| Administrador | `admin@grupohouse.local` | `Ghc20b64e8bafcA7` |
| Gestor | `gestor.demo@grupohouse.local` | `Gestor5001791` |
| Postor | `postor.demo@grupohouse.local` | `Postordc4a511` |
| Legal | `legal.demo@grupohouse.local` | `Legal720b6f1` |

El administrador crea más usuarios desde «Usuarios» en la aplicación (no hay registro abierto).
Para que alguien reciba WhatsApp, registra su número en **Usuarios › WhatsApp** o pídele que lo
cargue en **Mi perfil**.

### 3.4 Actualizar una base local anterior a la plantilla v1

Para quien ya tiene `workflow` con las plantillas v1–v3 antiguas y workflows. **Es destructivo**:
borra workflows, tareas, historial, evidencias, notificaciones y plantillas. Conserva propiedades,
usuarios, roles y feriados. Solo en desarrollo local.

1. Detén API, worker, scheduler y sincronizador (Ctrl+C en `npm run dev`).
2. Respalda la base y verifica el respaldo:
   `mysqldump --single-transaction --routines -u workflow_app -p workflow > respaldo-workflow.sql`
   (en PowerShell usa `--result-file=respaldo-workflow.sql` en lugar de `>`).
3. Aplica las migraciones pendientes: `cd apps/api` y `npm run db:migrate`.
4. Limpia con el cliente `mysql`, sin `--force` (requiere permiso para crear procedimientos):
   `mysql --default-character-set=utf8mb4 -u workflow_app -p workflow -e "source ../../sql/diagnostics/reset-workflow-data.sql"`
5. Ejecuta los seeds `0001_roles.sql` y `0011_workflow_template_remate_v1.sql` como en la
   opción B, y revisa la consulta de verificación.
6. Vuelve a levantar todo (sección 6). La sincronización recrea los workflows de las propiedades
   aceptadas con remate de hoy o futuro.

Detalle e historial: [docs/reinicio-plantilla-remate.md](docs/reinicio-plantilla-remate.md).

## 4. Configurar la API

```bash
cd apps/api
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
npm install
```

Edita `apps/api/.env` (nunca se versiona):

| Variable | Valor |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` | conexión al motor local |
| `DB_NAME` | `workflow` |
| `DB_TEST_NAME` | `workflow_test`, distinta de las otras bases configuradas |
| `ADMIN_NEW_DB_NAME` | nombre de tu `admin_new` de pruebas |
| `ADMIN_NEW_DB_HOST/PORT/USER/PASSWORD` | opcionales si `admin_new` usa otro servidor o usuario; si faltan, se usan los valores `DB_*` |
| `SYNC_INTERVAL_SECONDS` | segundos entre sincronizaciones (60 por defecto) |
| `WEB_ORIGIN` | `http://localhost:4200` |
| `SESSION_TTL_HOURS` | `8` |
| `ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN` | credenciales de UltraMsg; si se omiten ambas, el canal WhatsApp queda apagado y todo lo demás funciona |
| `WHATSAPP_TEST_MODE` | `true` (valor por defecto): todo mensaje se redirige al número de prueba |
| `WHATSAPP_TEST_RECIPIENT` | tu número, solo dígitos con código de país (p. ej. `56912345678`); obligatorio si hay credenciales y el modo prueba está activo |
| `WHATSAPP_SEND_INTERVAL_MIN_MS` / `_MAX_MS` | `3000` / `5000`: pausa entre envíos |

La API valida estas variables al arrancar y se detiene con un mensaje claro si falta alguna. La
validación es la misma en todos los procesos, incluida la migración: con credenciales de
UltraMsg y modo prueba, sin `WHATSAPP_TEST_RECIPIENT` no arranca ninguno.

## 5. Configurar el frontend

```bash
cd apps/web
npm install
```

No necesita `.env`: en desarrollo reenvía `/api` a `localhost:3000` (`proxy.conf.json`).

## 6. Levantar todo

Con las dependencias ya instaladas en `apps/api` y `apps/web`, y `apps/api/.env`
configurado, ejecuta desde la raíz:

```bash
npm run dev
```

El comando comprueba que los puertos 3000 y 4200 estén libres, inicia la API y
espera a que responda con conexión a la base. Después inicia Angular, el
sincronizador, el worker y el scheduler en la misma terminal. Abre el enlace
cuando Angular termine de compilar. Presiona Ctrl+C para detenerlos. Si uno termina inesperadamente, el
lanzador detiene los demás. No ejecuta instalaciones ni migraciones; prepara la
base previamente según las secciones anteriores. No inicies una segunda copia
del comando mientras la primera siga activa.

En un servidor, la API, el sincronizador, el worker y el scheduler se ejecutan como procesos
independientes bajo el supervisor nativo del sistema operativo. Todos aceptan `SIGINT` y `SIGTERM`
para cierre ordenado. No se debe ejecutar más de una instancia del sincronizador; worker y scheduler
sí toleran concurrencia mediante bloqueos y leases en MariaDB.

Abre **`http://localhost:4200`** (no `127.0.0.1`: la API solo acepta escrituras desde `WEB_ORIGIN`) e inicia sesión con un usuario de la sección 3.3.

Para una sola sincronización: `npm run sync -- --once`.

Para probar el envío real de WhatsApp (solo con autorización, porque envía un mensaje de verdad):
`npm run whatsapp:send-test` desde `apps/api`. Revisa que la sesión de UltraMsg esté
`authenticated` y envía un mensaje fijo al número de prueba. Si la sesión no está conectada, no
envía. Operación de las notificaciones:
[docs/notificaciones-y-panel-de-control.md](docs/notificaciones-y-panel-de-control.md).

### Probar la PWA en el emulador de Android

La PWA usa la misma interfaz adaptable del frontend. Para probar la instalación y el
service worker se necesita la configuración de producción; `npm start` solo sirve
para revisar la vista móvil durante el desarrollo.

1. Inicia la API desde `apps/api` con `npm run dev`.
2. Inicia el frontend desde `apps/web` con `npm start -- --configuration production`.
   El servidor conserva el proxy de `/api` hacia `localhost:3000`.
3. Con el emulador abierto, ejecuta `adb reverse tcp:4200 tcp:4200` en el equipo.
4. En Chrome del emulador, abre `http://localhost:4200` e instala la aplicación desde
   el menú del navegador.

Usa `localhost` en el emulador, no `10.0.2.2`: así el navegador reconoce un contexto
seguro para el service worker y la API recibe el origen configurado en `WEB_ORIGIN`.
La caché contiene archivos de la interfaz, no respuestas de `/api`. El inicio de
sesión y las operaciones del workflow requieren conexión con la API. Para comprobar
una actualización, recompila y vuelve a abrir la aplicación; puede requerir una
segunda apertura porque Angular activa la versión nueva después de descargarla.

### Qué esperar de la primera sincronización

- Copia todas las propiedades aceptadas (`id_clasif = 7`) de tu `admin_new`.
- Inicia un workflow solo si el remate es hoy o después, o si no tiene fecha. Las de remates ya pasados quedan en «Propiedades sin workflow» del Inicio, donde el administrador puede iniciarlas a mano.
- Los datos que no se pueden interpretar (por ejemplo, sin hora de remate) quedan como avisos en la pantalla «Sincronización» (solo administrador).
- Las siguientes ejecuciones solo procesan lo que cambió.

Reglas completas: [docs/adr/0007-sincronizacion-admin-new.md](docs/adr/0007-sincronizacion-admin-new.md).

Si tu `admin_new` no tiene remates futuros, puedes cargar propiedades sintéticas: `sql/seeds/0003_dev_synthetic_properties.sql`.

## 7. Verificar

Desde `apps/api` (la primera vez, asegúrate de tener `workflow_test` y `workflow_test_admin_new` creadas):

```bash
npm run typecheck
npm run lint
npm test          # usa workflow_test; MySQL debe estar arriba
npm run build
```

En Windows, ejecuta `npm test` desde PowerShell: bajo Git Bash, vitest puede fallar de forma
espuria.

Desde `apps/web`:

```bash
npm test -- --watch=false
npm run build
```

## 8. Problemas frecuentes

| Síntoma | Causa probable |
| --- | --- |
| La API no arranca y lista variables | falta o es inválida una variable de `apps/api/.env` |
| `403` al guardar algo | entraste por `127.0.0.1:4200`; usa `localhost:4200` |
| `404` en `/api/...` recién agregadas | la API corre sin recarga; reinicia con `npm run dev` |
| El sincronizador queda `FAILED` | revisa `ADMIN_NEW_DB_*` y que el usuario tenga SELECT sobre `admin_new` |
| El sincronizador registra `sync.skipped` | otro proceso `npm run sync` está corriendo; el candado se libera solo a los 15 minutos si un proceso murió |
| Pruebas fallan con *Access denied* | el usuario no tiene permisos sobre `workflow_test` o `workflow_test_admin_new` |
| Muchas pruebas del motor fallan con códigos como `LEGAL_REVIEW` o `PREPARE_SUBMISSION_FORM` | `workflow_test` conserva plantillas antiguas: aplica los pasos 4 y 5 de la sección 3.4 sobre `workflow_test` |
| Ningún proceso arranca y menciona `WHATSAPP_TEST_RECIPIENT` | hay credenciales de UltraMsg y modo prueba, pero falta el número de prueba |
| No llegan WhatsApp y el worker registra `whatsapp.instance_not_ready` | la sesión de UltraMsg no está conectada; vincúlala desde su panel. Los mensajes esperan en `whatsapp_messages` |
| Un mensaje queda `CANCELLED` con `MISSING_PHONE` | la persona no tiene número de WhatsApp registrado |
| Asignar gestor o postor responde `INVALID_PARTICIPANT` | el usuario no tiene el rol o no es de la región de la propiedad (el postor puede ser de otra región si el remate es por videollamada) |

## 9. Cambios de esquema

1. Editar el esquema Drizzle en `apps/api/src/platform/database/schema/`.
2. `npm run db:generate -- --name <descripcion>` y revisar el SQL en `sql/migrations/`.
3. `npm run db:migrate`.
4. Regenerar `sql/workflow_mvp.sql` con `mysqldump` (estructura y datos de referencia, sin propiedades, workflows, sesiones, notificaciones ni datos de `admin_new`) y actualizar esta guía y `apps/api/AGENTS.md` para reflejar el alcance y el estado real del dump. Revisa y elimina del dump cualquier dato sensible antes de versionarlo. Hasta entonces, usa la opción B de la sección 3.2.

`sql/schema.sql` es el modelo completo futuro: es referencia y no se aplica a ninguna base.

## Más documentación

- [docs/roadmap.md](docs/roadmap.md): estado, camino al MVP definitivo y backlog de la semana.
- [docs/modelo-datos-mvp.md](docs/modelo-datos-mvp.md): tablas y relaciones.
- [docs/adr/](docs/adr/): decisiones técnicas.
- [apps/api/openapi.yaml](apps/api/openapi.yaml): contrato de la API.
