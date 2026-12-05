# Modelo económico

Todos los cálculos usan enteros en wei.

- El postulante deposita `P = X`.
- Cada garante deposita `G = X / 3`.
- `X` tiene que ser positivo y divisible entre 3 wei. Si no, el registro se revierte.
- La custodia del proceso es `T = X + 3(X / 3) = 2X`.

Ejemplo con `X = 0.30 ETH`:

| Participante | Depósito |
| --- | ---: |
| Postulante | 0.30 |
| Garante 1 | 0.10 |
| Garante 2 | 0.10 |
| Garante 3 | 0.10 |
| Total | 0.60 |

## Resultados

| Escenario | Efecto |
| --- | --- |
| Contratación satisfactoria | Cada uno recupera su depósito después de la ventana de impugnación. |
| No apto, sin fraude | Igual devolución. No hay castigo por no superar la evaluación. |
| Fraude demostrado | Solo el depósito de cada responsable pasa al fondo. El árbitro no elige un monto mayor. |
| Controversia | El capital sigue bloqueado. |
| Cancelación o vencimiento | Se devuelve lo depositado. El vencimiento lo puede llamar cualquier cuenta: el contrato no corre solo con el paso del tiempo. |
| Devolución del doble | Cada participante recibe el doble solo si ese proceso tiene reservado al menos `2X` de recompensa. |

## De dónde sale el doble

El contrato no acuña Ether. Alguien tiene que enviar antes la recompensa con `financiarRecompensas` y reservarla para ese proceso con `reservarRecompensa`.

Para devolver el doble de un proceso de `0.60 ETH` hace falta una reserva adicional de `0.60 ETH`. El total a distribuir es `1.20 ETH`. Si la reserva no alcanza, la operación se revierte y el capital sigue bloqueado.

La reserva de un proceso no paga a otro. El capital de un proceso no financia la recompensa de otro. Los depósitos nuevos no cubren obligaciones viejas.

## Solvencia

En cada movimiento se actualizan cinco cubetas: capital custodiado, pendiente de retiro, fondo de compensación, recompensas disponibles y recompensas reservadas. Su suma debe coincidir con el balance del contrato. Los envíos directos de Ether se rechazan.

El contratante no aparece en ninguna cubeta de cobro. El fondo no puede retirar capital de garantías.

## Incentivos

Un acuerdo entre postulante, garantes y contratante no les permite tomar fondos de otros procesos ni del fondo. Una denuncia falsa abre controversia, pero no penaliza hasta la resolución. El árbitro en conflicto con el caso no puede resolverlo.
