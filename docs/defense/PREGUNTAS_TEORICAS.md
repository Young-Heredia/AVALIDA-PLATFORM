# Preguntas de la práctica

## 1. Ciudadanía Digital y billetera

Ciudadanía Digital autentica a una persona mediante un proveedor de identidad. La billetera demuestra el control de una clave privada y no dice quién es el titular civil.

Se vinculan dentro de una sesión ya autenticada. El servidor crea un nonce, arma un mensaje con dominio, dirección, identificador opaco, cadena y vencimiento, y MetaMask lo firma. El servidor recupera la dirección desde la firma, comprueba que coincida con la declarada y quema el nonce. Así una persona no usa la billetera de otra, y una clave suelta no se hace pasar por un ciudadano.

## 2. Custodia sin banco

El contrato retiene el Ether y aplica reglas replicadas por los validadores. Ningún administrador tiene una función para llevarse las garantías. La limitación es que el contrato no conoce el mundo exterior, no recupera una clave perdida, no revierte un error de programación ya desplegado y cobra gas por cada paso. El tiempo, por sí solo, no ejecuta funciones: alguien debe llamar al vencimiento.

## 3. Base de datos y Ethereum

La API puede caer, una transacción puede quedar pendiente, un proveedor RPC puede mentir o reorganizarse un bloque. Si el backend marcara confirmado al recibir el hash, mostraría dinero que todavía no está custodiado. Por eso la proyección espera recibo, confirmaciones e identificador único de evento. La cadena manda en los saldos. MySQL se puede reconstruir desde los eventos, no al revés.

## 4. Oráculos

El contrato no observa si alguien sabe programar o si trabajó en una empresa. Ese dato nace fuera de la cadena. Quien lo introduce es un oráculo: el contratante, los garantes o el árbitro. Pueden equivocarse o mentir. El diseño no les deja decidir el monto ni cobrar la penalización. Solo el procedimiento y la máscara de responsabilidad, limitados al depósito de cada uno, entran al contrato.

## 5. Recompensas solventes

Con `X` divisible entre 3, el contrato siempre tiene `2X` para devolver exactamente lo depositado. Las penalizaciones trasladan ese depósito al fondo y nunca exceden lo aportado. El doble exige una reserva previa, separada y asignada a ese proceso, de otros `2X`. Si no está, la llamada revierte. No se usan fondos de otro proceso ni depósitos futuros. Un pacto entre las partes no alcanza para extraer el fondo ni la reserva de un tercero.
