# Alertas y mensajes del remate

Especificación funcional de las alertas por tarea y los mensajes especiales (app y WhatsApp).
Decisiones técnicas en [ADR 0017](adr/0017-canal-whatsapp-ultramsg.md) y
[ADR 0018](adr/0018-alertas-por-tarea.md).

> **Estado:** backend e interfaz implementados (2026-12-03). Los textos de la sección 4 están en
> `apps/api/src/modules/notifications/domain/auction-messages.ts`; un cambio aquí debe
> reflejarse allí. La plantilla es `REMATE_JUDICIAL` v1 (seed 0011) desde la limpieza del
> 2026-12-03. Pendiente: leer postura mínima, puja máxima y link desde admin_new (sincronizador).

## 1. Fechas de referencia

Todo se calcula desde dos fechas que trae admin_new por propiedad:

| Referencia | Origen | Uso |
|---|---|---|
| Apertura de garantía | día de pago de garantía + `hora_garantia_desde` | inicio del día crítico de garantía |
| Cierre de garantía | día de pago de garantía + `hora_garantia_hasta` | hora límite para entregar la garantía |
| Día del remate | fecha del remate, 00:00 (Santiago) | horas fijas del día del remate |
| Remate | fecha y hora del remate | tareas del postor |
| Devolución de garantía | `guarantee_return_at` | plazo para retirar el Vale Vista si no se adjudica |

La garantía normalmente se paga uno o más días antes del remate. Si falta una fecha u hora,
el aviso que depende de ella no se programa y se informa como dato faltante.

## 2. Plantilla v1

| # | Tarea | Responsable | Alerta (app) | Vence (app) | Escala a ADMIN (app + WhatsApp) |
|---|---|---|---|---|---|
| 1 | Aceptar propiedad | ADMIN | — | — | — |
| 2 | Asignar gestor y postor | ADMIN | — | — | — |
| 3 | Revisión de garantía · Participa / No participa | Revisor legal | apertura | — | apertura + 30 min |
| 4 | Generar carta Vale Vista y formulario | ADMIN | — | cierre | — |
| 5 | Enviar carta al gerente general | ADMIN | — | cierre | — |
| 6 | Gerente envía carta al banco | ADMIN | — | cierre − 60 min | cierre − 30 min |
| 7 | Retirar Vale Vista | Gestor | — | cierre − 30 min | cierre − 10 min |
| 8 | Consignar garantía | Revisor legal | cierre − 30 min | — | cierre |
| 9 | Entregar Vale Vista y formulario al tribunal | Gestor | — | cierre | cierre + 10 min |
| 10 | Revisión de participación · Participa / No participa | Revisor legal | día del remate 09:00 | — | día del remate 09:30 |
| 11 | Preparar participación · OK / SOS | Postor | remate − 60 min | — | remate − 50 min, o de inmediato con SOS |
| 12 | Participar y registrar resultado | Postor | — | remate − 20 min | remate − 20 min |

Ejemplo con horario de tribunal 09:00–11:30: tarea 3 alerta 09:00 y escala 09:30; tarea 6
vence 10:30 y escala 11:00; tarea 7 vence 11:00 y escala 11:20; tarea 8 alerta 11:00 y escala
11:30; tarea 9 vence 11:30 y escala 11:40.

Reglas:

- Un plazo incumplido **no suspende**: escala y un administrador decide.
- "No participa" en las tareas 3 o 10 **suspende el workflow** al completar la tarea.
- SOS en la tarea 11 escala de inmediato; la tarea sigue abierta y un administrador puede
  cambiar al postor.
- Las tareas 4 y 5 se podrán automatizar en otro sprint; los documentos de la tarea 4 se
  descargan desde la tarea y se adjuntan en el mensaje al gestor (por ahora, un Word en blanco).

## 3. Avisos de la aplicación

| Aviso | Destinatario | Momento | Canal |
|---|---|---|---|
| Se te ha activado una tarea | Titular | Al activarse o asignarse | App |
| Resumen diario de tareas pendientes | Cada persona con tareas abiertas | 09:00, días hábiles (configurable) | App |
| Alerta de tarea | Titular | Según la tabla de la sección 2 | App |
| Tarea vencida | Titular | Según la tabla de la sección 2 | App |
| Escalamiento | ADMIN activos | Según la tabla o SOS | App + WhatsApp |

## 4. Mensajes especiales (app + WhatsApp)

Rol del destinatario en el workflow: **Gestor**, **Postor** o **Ambos** (la misma persona).
Cuando es Ambos, recibe un solo mensaje con los dos contenidos.

### 4.1 Asignación

Cuándo: al completarse la tarea 2 (manual o automáticamente), o cuando se reasigna al gestor o
al postor. A quien entra por reasignación también le llegan los mensajes vigentes según el
punto en que está el flujo.

> Hola {nombre}, se te asignó como **{rol}** el remate de **{propiedad}**, programado para el
> **{fecha remate}** a las **{hora remate}**. Revisa el detalle en la app de Workflow.

### 4.2 Ya no eres gestor o postor

Cuándo: al reasignar, a la persona que deja el rol.

> Hola {nombre}, ya no eres **{rol}** del remate de **{propiedad}** ({fecha remate}). No
> necesitas realizar más acciones en este remate.

### 4.3 Víspera del remate

Cuándo: el día anterior al remate, entre 15:00 y 18:00, repartido por persona.

> Hola {nombre}, te recordamos que **mañana {fecha remate} a las {hora remate}** tienes el
> remate de **{propiedad}** ({tribunal}). Mantente atento a las tareas en la app.

### 4.4 Revisión de garantía: Participa

Cuándo: la mañana del día de garantía (08:00), o al completarse la tarea si ya es ese día.

**Gestor** (con el formulario adjunto):

> Hola {nombre}, la revisión de garantía de **{propiedad}** está aprobada: **se participa**.
> Debes entregar la garantía en el **{tribunal}** a más tardar a las **{hora cierre garantía}**
> de hoy. Te adjuntamos el formulario del Poder Judicial; el Vale Vista está en preparación.

**Postor:**

> Hola {nombre}, se confirmó la participación en el remate de **{propiedad}**:
> • Causa: {causa}
> • Tribunal: {tribunal} · Corte: {corte}
> • Fecha y hora: {fecha remate} a las {hora remate}
> • Postura mínima: {postura mínima}
> • Puja máxima: {puja máxima}
> • Link del remate: {link} *(solo si es por videollamada)*
> Recuerda registrar el resultado en la app de Workflow apenas termine el remate.

**Ambos:** el texto del gestor seguido de la ficha del postor.

### 4.5 No participa (tareas 3 o 10)

Cuándo: al completar la revisión con "No participa".

> Hola {nombre}, te informamos que se **suspendió** la participación en el remate de
> **{propiedad}** ({fecha remate}). **No vayas a gestionar el remate.** Cualquier cambio te lo
> avisaremos por este medio.

### 4.6 Resultado del remate (tarea 12)

**Adjudicado** — a los destinatarios configurados en el Panel de control (por ahora, solo el
responsable del sistema), con 3 a 5 segundos entre cada mensaje:

> 🎉 ¡Remate adjudicado! **{propiedad}** se adjudicó por **{monto adjudicado}** en el
> {tribunal}.

**No adjudicado** — al gestor:

> Hola {nombre}, el remate de **{propiedad}** no se adjudicó. Debes **retirar el Vale Vista**
> de la garantía en el {tribunal} antes del **{fecha devolución garantía}**.

**Ambos** (gestor que también es postor), antes del remate se le recuerda además: "Después del
remate, registra el resultado en la app y, si no se adjudica, retira el Vale Vista".

### 4.7 Escalamientos (a ADMIN)

> ⚠️ Escalamiento: la tarea **{tarea}** del remate de **{propiedad}** ({fecha remate}) no se
> completó a tiempo. Responsable: {titular}. Revisa y decide en la app.

**SOS:**

> 🆘 SOS del postor en **{propiedad}** (remate {fecha remate} {hora remate}). {titular}
> informó: "{motivo}". Puedes cambiar al postor desde la app.

## 5. Configuración

- **Editor de flujos (por tarea):** alerta, plazo, escalamiento, permite SOS y efecto de cada
  opción de elección (suspende el workflow).
- **Panel de control:** activación de cada aviso, resumen diario (hora, solo días hábiles),
  ventana de la víspera, destinatarios del mensaje de adjudicación y activación de WhatsApp
  por tipo de mensaje.
- **Usuarios y Mi perfil:** número de WhatsApp.

## 6. Supuestos confirmados por el usuario (2026-12-03)

- La "mañana del día de garantía" es a las 08:00.
- La ficha del postor se envía con la Revisión de garantía; la Revisión de participación
  positiva no envía un mensaje adicional.
- La puja máxima y el link de videollamada vendrán de admin_new (trabajo en el proyecto
  `sistema`); mientras no existan, esas líneas se omiten del mensaje.
