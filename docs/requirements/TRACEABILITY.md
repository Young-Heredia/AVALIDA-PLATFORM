# Trazabilidad de requerimientos

| RF | Módulo | Contrato o API | Prueba |
| --- | --- | --- | --- |
| RF01 Autenticación | `auth` | `GET /auth/ciudadania-digital` y callback | Proveedor apagado y simulador rechazado en producción |
| RF02 Billetera | `wallets` | `POST /wallets/challenge` y `/verify` | Firma ajena rechazada |
| RF03 Hoja de vida | `curriculums`, `profiles` | `POST /curriculums/:id/versions` | Versión nueva sin heredar avales, escenario 7 |
| RF04 Integridad | SDK | SHA-256 del JSON canónico | Hash estable ante reorden de claves |
| RF05 Depósito X | Contrato | `depositarGarantia` | Escenario 3 |
| RF06 Tres garantes | Contrato y API | `invitarGarante` | Duplicado y autoaval rechazados |
| RF07 Firma | Contrato | `certificarCompetencias` EIP-712 | Firma de otro proceso inválida |
| RF08 Depósito X/3 | Contrato | `depositarAval` | Monto exacto |
| RF09 Publicación | Contrato y directorio | `validarCertificacion` | Dos garantes no certifican |
| RF10 Buscador | `marketplace` | `GET /professionals` | Solo estado proyectado Certificada |
| RF11 Contratación | Contrato y `hiring` | `contratarProfesional` | Pasa por Contratada y EnEvaluacion |
| RF12 Evaluación | Contrato | `evaluarProfesional` | Satisfactoria y no apta |
| RF13 Controversia | Contrato y `disputes` | `impugnarEvaluacion`, `resolverControversia` | Denuncia falsa |
| RF14 Liquidación | Contrato | `liberarGarantias`, `ejecutarPenalizacion`, `liberarConRecompensa` | Escenarios 8, 9, 10 y 14 |
| RF15 Auditoría | `audit`, eventos | `consultarHistorial` | Historial de estados |
| RF16 Avisos | `notifications` | Invitación y contratación | Registro en MySQL |
| RF17 Vencimiento | Contrato | `liquidarPorVencimiento` | Escenario 17 |

Los escenarios 11 y 12 cubren retiro ajeno y doble retiro. El 15 está en `withFailover`. El 16 está en `interpretTransaction`: el hash solo no confirma.
