# Arquitectura

Avalida es un sistema híbrido. No es una aplicación totalmente descentralizada.

## Responsabilidades

| Capa | Tecnología | Fuente de verdad de |
| --- | --- | --- |
| Portal | Next.js | Presentación y firmas en el navegador |
| API | Express | Identidad, perfiles, invitaciones, autorización |
| Datos | MySQL 8.4 | Información privada y proyecciones reconstruibles |
| Identidad | Ciudadanía Digital | Autenticación de la persona |
| Cadena | Ethereum | Hashes, garantías, estados financieros y liquidación |
| Sincronizador | Worker | Eventos, confirmaciones, checkpoints e idempotencia |

Dependencias centralizadas: AGETIC, la API, MySQL, el almacenamiento de documentos, los proveedores RPC y los árbitros. Ethereum descentraliza el registro y la custodia de lo que el contrato implementa.

## Decisión de contratos

La identidad verificada vive en `VerifiedIdentityRegistry`. Todo el dinero y la máquina de estados viven en `ProfessionalCertificationPlatform`.

Separar el escrow, la contratación y las controversias en varios contratos obligaría a repartir el mismo capital y duplicaría las reglas. La práctica pide no duplicar las reglas económicas. Un proceso activo no se migra a un contrato nuevo: un cambio de reglas se despliega aparte y los procesos viejos conservan el contrato original.

El registro de identidad no recibe Ether. Su administrador no puede mover garantías. El beneficiario del fondo de compensación solo retira ese fondo, fijado en el despliegue, y no el capital de los procesos.

## Identidad

Ciudadanía Digital responde quién es la persona. Una billetera demuestra quién controla una clave. Se vinculan con un mensaje que incluye dominio, dirección, identificador opaco, nonce, cadena y vencimiento. El backend recupera el firmante y consume el nonce.

El sujeto (`sub`) del proveedor es la identidad única. El correo no basta. El número de documento no se publica y, si llega, solo se conserva su hash cuando existe un pepper de servidor.

Si faltan `CD_CLIENT_ID` o el emisor, el inicio oficial responde que falta configuración. No se redirige a una URL inventada.

El discovery verificado del entorno de pruebas es:

`https://proveedor.ciudadania.demo.agetic.gob.bo/.well-known/openid-configuration`

Ahí constan `code`, PKCE `S256`, el token, `/me` y JWKS. El Aprobador y el Notificador quedan como adaptadores que exigen `CD_APPROVAL_URL` y `CD_NOTIFIER_URL`. Esos endpoints no estaban publicados de forma verificable, así que no se codificaron.

## Consistencia

Un hash devuelto por MetaMask crea una transacción `SUBMITTED`. Pasa a confirmada solo con recibo exitoso y las confirmaciones configuradas. Los eventos se guardan una vez por cadena, transacción e índice de log. Si el hash del bloque deja de coincidir, el evento queda para reconciliación en lugar de reescribir saldos a ciegas.

## Privacidad del hash

El JSON canónico incluye el perfil profesional público. Excluye teléfono, domicilio y credenciales. El PDF o JSON completo, si se adjunta, se guarda en disco privado y no entra al contrato.
