# Máquina de estados

```mermaid
stateDiagram-v2
  [*] --> Registrada
  Registrada --> GarantiaDepositada
  Registrada --> Cancelada
  GarantiaDepositada --> PendienteAvales
  GarantiaDepositada --> Cancelada
  PendienteAvales --> Certificada
  PendienteAvales --> Cancelada
  Certificada --> Contratada
  Certificada --> Cancelada
  Contratada --> EnEvaluacion
  EnEvaluacion --> Aprobada
  EnEvaluacion --> NoApta
  EnEvaluacion --> EnControversia
  EnEvaluacion --> Cancelada
  Aprobada --> EnControversia
  Aprobada --> Liquidada
  NoApta --> EnControversia
  NoApta --> Liquidada
  EnControversia --> Aprobada
  EnControversia --> NoApta
  EnControversia --> Fraudulenta
  EnControversia --> Cancelada
  Fraudulenta --> Liquidada
  Cancelada --> Liquidada
```

`contratarProfesional` entra en `Contratada` y, en la misma transacción, pasa a `EnEvaluacion`. El historial conserva ambos pasos. No existe un salto directo de `Certificada` a `EnEvaluacion`.

Una denuncia de fraude del contratante entra en `EnControversia`. No marca `Fraudulenta` ni mueve fondos. `Fraudulenta` solo la escribe el árbitro, y `ejecutarPenalizacion` liquida después.

`Aprobada` y `NoApta` no se liquidan mientras la ventana de impugnación siga abierta.

`Liquidada` no tiene salida. Una segunda liberación o un segundo retiro se revierten.
