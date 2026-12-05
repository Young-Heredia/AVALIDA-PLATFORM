# ADR-001 — Un contrato para las reglas económicas

## Contexto

La práctica sugiere registros separados de currículo, escrow, contratación, disputas, recompensas y fondo. También pide no duplicar reglas críticas y no permitir que un administrador cambie la economía de un proceso activo.

## Decisión

`VerifiedIdentityRegistry` acredita wallets con identificadores opacos.

`ProfessionalCertificationPlatform` registra el hash, los tres garantes, los depósitos, la contratación, la controversia, la penalización, la recompensa reservada y el retiro.

## Consecuencias

Hay menos llamadas entre contratos y una sola contabilidad que las pruebas pueden igualar con el balance. El contrato es más grande. Si más adelante conviene partirlo, los procesos ya abiertos permanecen en esta versión.

Las funciones exigidas por el enunciado conservan su nombre en español. El backend usa nombres en inglés y esta tabla los relaciona: `depositarGarantia` es el depósito del postulante, `depositarAval` el de cada garante, `liberarGarantias` la devolución simple y `liberarConRecompensa` la devolución doble.
