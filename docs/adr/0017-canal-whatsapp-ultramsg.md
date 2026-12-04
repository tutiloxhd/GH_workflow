# ADR 0017 — Canal WhatsApp mediante UltraMsg

- **Estado:** Aceptada por el usuario el 2026-12-03. Backend e interfaz (teléfonos y Panel)
  implementados en la rama `feature/whatsapp-notifications`; pendientes la migración 0020 en
  desarrollo y la prueba real de envío, que requiere autorización.
- **Fecha:** 2026-12-03.
- **Ámbito:** módulo de notificaciones, worker, configuración de usuarios y MariaDB.

## Contexto

Los avisos críticos del remate (día de pago de garantía, día del remate, adjudicación y
escalamientos) deben llegar al equipo interno aunque no tenga la aplicación abierta. Web Push
(ADR 0015) depende del navegador y del permiso del dispositivo, y su texto es genérico. El
equipo ya usa WhatsApp para coordinarse. Los destinatarios son solo usuarios internos.

## Decisión

1. WhatsApp es un **canal adicional**. La notificación interna (`notifications`) sigue siendo
   la fuente autoritativa; los mensajes de WhatsApp no cambian estados del workflow.
2. Proveedor: **UltraMsg**, API HTTP sobre una sesión de WhatsApp Web vinculada a un número.
   Se configura con `ULTRAMSG_INSTANCE_ID` y `ULTRAMSG_TOKEN`. Si no están configuradas, el canal
   queda desactivado y el resto de las notificaciones sigue funcionando.
3. Cada envío es una fila de `whatsapp_messages` (cola y registro a la vez): destinatario,
   tipo de mensaje, texto, documento adjunto, estado, intentos, lease, id del proveedor y error
   saneado. Clave de deduplicación única. La llamada de red ocurre después del commit.
4. **Ritmo:** el worker envía de a un mensaje y espera entre 3 y 5 segundos aleatorios entre
   envíos (`WHATSAPP_SEND_INTERVAL_MIN_MS` / `_MAX_MS`) para reducir el riesgo de bloqueo.
5. **Reintentos:** hasta 3 intentos en total con espera creciente, solo ante error de red,
   timeout o 5xx. Nunca ante número inválido o token rechazado.
6. **Éxito real:** solo si la respuesta confirma el envío (`sent` verdadero e `id`). La
   documentación pública no publica los ejemplos de respuesta: el cliente valida la forma en
   tiempo de ejecución y trata cualquier otra respuesta como fallo. Como UltraMsg encola en
   silencio si la sesión no está autenticada, el worker consulta `instance/status` antes de un
   lote y, si no está `authenticated`, pospone los envíos y lo registra. Verificado el
   2026-12-04: con `standby` la API responde `sent` con id, pero `instance/me` indica «instance
   is not connected» y los mensajes quedan en la cola de UltraMsg sin entregarse.
7. **Modo prueba activo por defecto** (`WHATSAPP_TEST_MODE`): todo mensaje se redirige a
   `WHATSAPP_TEST_RECIPIENT` con el prefijo `[PRUEBA → destino original: …]`. Desactivarlo es
   una decisión explícita por ambiente.
8. **Teléfono:** una columna `users.whatsapp_phone` con solo dígitos y código de país
   (8 a 15 dígitos, E.164 sin `+`). Lo ingresan el administrador y la propia persona; se
   normaliza al guardar. Sin teléfono válido no se envía y se registra el motivo.
9. **Seguridad:** el token nunca se registra; los números se enmascaran en logs
   (`5697****919`); `fetch` nativo con TLS validado y timeout de 30 s. No se expone ningún
   endpoint HTTP para enviar mensajes.

## Documentos adjuntos

Por decisión del usuario (2026-12-03) el formulario del Poder Judicial se genera como un Word en
blanco hasta que se automatice la tarea: se descarga desde «Generar carta Vale Vista y
formulario» y se adjunta al mensaje de garantía del gestor. Se genera en código (paquete OOXML
mínimo), sin dependencias ni archivos en el repositorio.

## Dependencias

Ninguna nueva: `fetch` y `AbortSignal.timeout` de Node 22, validación con `zod`.

## Alternativas consideradas

- **WhatsApp Cloud API (Meta):** oficial y sin riesgo de bloqueo por uso no oficial, pero exige
  plantillas aprobadas, verificación de empresa y más trámite. Queda como migración futura; el
  adaptador del proveedor está aislado para permitirlo.
- **Solo Web Push:** no llega con la app cerrada en todos los dispositivos y no admite adjuntos.
- **Cola en memoria:** se pierde ante reinicios; contradice la sección 13 de AGENTS.md.

## Consecuencias y riesgos

- **Riesgo aceptado por el usuario:** UltraMsg usa WhatsApp Web; el número puede ser bloqueado
  por Meta y la sesión cae si se desvincula el teléfono. Se mitiga con ritmo lento, volumen bajo
  (equipo interno, ~20 workflows/semana) y monitoreo del estado de la instancia.
- Los mensajes con detalle del remate (causa, tribunal, postura mínima, puja máxima) pasan por
  UltraMsg y Meta. El usuario lo acepta para el equipo interno.
- La entrega es al menos una vez; un reintento tras timeout podría duplicar un mensaje.
