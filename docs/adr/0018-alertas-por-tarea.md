# ADR 0018 — Alertas, plazos y escalamientos por tarea

- **Estado:** Aceptada por el usuario el 2026-12-03. Backend, editor de flujos y Panel
  implementados. Desde la limpieza local del 2026-12-03 la plantilla es `REMATE_JUDICIAL` v1
  (seed 0011).
- **Fecha:** 2026-12-03.
- **Ámbito:** plantillas de workflow, motor, notificaciones, editor de flujos y Panel de control.
- **Modifica:** la política inicial del ADR 0008 (recordatorio 48 h y escalamiento 24 h antes,
  a ADMIN y LEGAL_REVIEWER).

## Contexto

Los recordatorios de 48 h y el escalamiento de 24 h eran provisorios porque no existían
plazos definitivos. Negocio definió que todo el proceso gira en torno a dos fechas que entrega
admin_new por cada propiedad:

1. **Día de pago de garantía**, con el horario del tribunal para recibirla
   (`hora_garantia_desde` / `hora_garantia_hasta`).
2. **Fecha y hora del remate.**

Cada tarea crítica tiene una hora de alerta, una hora límite y una hora de escalamiento
relativas a esas fechas. Además, dos revisiones deciden si se participa del remate.

## Decisión

1. **Configuración por tarea** en la definición de la plantilla (versionada e inmutable al
   publicarse) y copiada a la instancia, igual que el plazo actual:
   - **Alerta:** aviso al titular (app).
   - **Plazo:** la tarea queda vencida y se avisa al titular (app). Reutiliza
     `due_reference` y `due_offset_*`.
   - **Escalamiento:** aviso a los usuarios activos con rol **ADMIN** por app y WhatsApp.
   Cada una es una referencia más un desfase en minutos (negativo = antes).
2. **Nuevas referencias:** `GUARANTEE_WINDOW_START` y `GUARANTEE_WINDOW_END` (día de pago de
   garantía a la hora de apertura y cierre del tribunal) y `AUCTION_DAY` (00:00 hora de Santiago
   del día del remate, para horas fijas como las 09:00). Se mantienen las existentes.
3. **Un plazo incumplido nunca suspende de forma automática:** escala y un administrador decide.
4. **Decisiones que suspenden:** una opción de un campo de elección del formulario de
   evidencia puede marcarse con el efecto `SUSPEND_WORKFLOW`. Al completar la tarea con esa
   opción, el workflow se suspende en la misma transacción. Se usa en la Revisión de garantía y
   en la Revisión de participación (opción "No participa"). Esto resuelve la regla pendiente de
   AGENTS.md §12 sobre si las revisiones legales bloquean o suspenden: **suspenden**.
5. **SOS:** una tarea puede permitir SOS. El titular informa un problema con un motivo; se
   escala de inmediato a ADMIN, la tarea sigue abierta y el administrador puede reasignarla.
6. **Recordatorio diario:** mientras una persona tenga tareas abiertas, recibe un resumen por
   la app a la hora configurada (por defecto 09:00), solo en días hábiles salvo que se configure
   lo contrario. Reemplaza al recordatorio de 48 h.
7. Las reglas del Panel de control siguen activando o desactivando cada tipo de aviso para
   toda la plantilla; la configuración de cada tarea define cuándo ocurre.
8. Las reasignaciones, reprogramaciones, suspensiones y reanudaciones cancelan y regeneran los
   avisos pendientes, como hoy.

## Alternativas consideradas

- **Mantener anticipaciones globales por plantilla:** no expresa horas distintas por tarea
  ni el horario del tribunal de cada propiedad.
- **Horas fijas en el código:** impide ajustar el proceso sin desplegar.
- **Suspensión automática por plazo incumplido:** descartada por ahora; requiere criterio
  humano (por ejemplo, cambiar al postor).

## Consecuencias

- Esta plantilla reemplaza a las anteriores como `REMATE_JUDICIAL` v1; los workflows existentes se eliminaron en
  desarrollo con aprobación del usuario (2026-12-03).
- Si una propiedad no trae horario de garantía, las referencias de ventana quedan nulas y la
  tarea no programa esos avisos; se informa como dato faltante (no se inventa un horario).
- El editor de flujos expone alerta, plazo, escalamiento, SOS y efecto de las opciones.
