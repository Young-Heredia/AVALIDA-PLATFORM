# Seguridad

## Contrato

- ReentrancyGuard y efectos antes de la llamada en los retiros.
- El árbitro no recibe un monto: la penalización es el depósito del responsable.
- No hay función de retiro administrativo del capital.
- No se usa `tx.origin` ni proxies que cambien las reglas de un proceso activo.
- Las firmas EIP-712 incluyen proceso, hash, garante, nonce, vencimiento, cadena y contrato.
- El nonce de cada garante se consume una vez.

## Aplicación

- Helmet, CORS con origen explícito, límite de tasa y encabezado `X-DPC-Request` en las mutaciones.
- Cookies de sesión HttpOnly y SameSite Lax. Secure solo en producción.
- El proveedor simulado no puede activarse si `NODE_ENV=production`.
- Zod valida las entradas. Prisma parametriza las consultas.
- Los documentos se guardan con nombre generado por el sistema, tipo permitido y tope de 2 MB.
- Los secretos van en `.env`, que está ignorado.

## Límites conocidos

El registrador de identidad es un puente de confianza: acredita que una wallet pasó por la verificación off-chain. No puede mover Ether, pero una clave registradora comprometida podría acreditar una wallet falsa. Debe vivir aparte de las claves de los usuarios.

Una reorganización más profunda que las confirmaciones exigidas marca los eventos para reconciliación. No reconstruye sola toda la proyección financiera: esa reconstrucción queda pendiente de operación asistida.

El beneficiario del fondo es inmutable. Si su contrato revierte al recibir Ether, el retiro del fondo también revierte y los fondos permanecen contabilizados.
