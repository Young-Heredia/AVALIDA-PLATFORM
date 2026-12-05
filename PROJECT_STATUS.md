# Estado del proyecto

## Implementado en código

- Monorepo con portal, API, worker, contratos, SDK y esquema MySQL.
- `VerifiedIdentityRegistry` y `ProfessionalCertificationPlatform`.
- Pruebas Hardhat de los escenarios económicos y de la máquina de estados (18 pruebas en verde).
- Simulador del portal y funciones puras de economía, hash, confirmaciones y failover.
- Adaptador OpenID de Ciudadanía Digital con PKCE, state y validación de ID token cuando hay JWKS.
- Proveedor simulado deshabilitado por defecto y bloqueado en producción.
- Vinculación de billetera por firma, hojas de vida versionadas, invitaciones, contratación, disputas y auditoría off-chain.
- Portal público, ingreso, directorio, panel y simulador.

## Configurado, no ejecutado aquí

- Docker Compose de MySQL 8.4.
- Flujo de migración y seed de roles.
- Despliegue a Sepolia: el script existe y se niega a usar la cuenta desplegadora como fondo si no se define otra dirección.

## Pendiente o bloqueado

- Credenciales de AGETIC: el discovery público está identificado; el client ID no se inventó.
- Migración aplicada contra una base real.
- El worker decodifica el ABI y proyecta el estado del proceso cuando existe una certificación off-chain con el mismo hash y la misma billetera. No consulta el estado del contrato para reconstruir una proyección huérfana después de una reorganización profunda.
- Playwright y despliegue con evidencia de transacciones en Sepolia.
- Video y diapositivas de defensa.

## Verificación

- `npm run test:contracts`: 18 pruebas en verde (escenarios 2 a 14 y 17, más aislamiento, fraude parcial y reentrancy).
- `npm run test:unit`: 13 pruebas del SDK y 3 de la API en verde.
- `tsc --noEmit` de la API en verde.
- Prisma Client generado. La migración contra MySQL todavía no se aplicó en este entorno.
- La interfaz se revisa al levantar `npm run dev:web`. No hay evidencia de navegador en esta corrida.
