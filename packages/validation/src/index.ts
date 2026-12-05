import { z } from "zod";

export const weiAmountSchema = z.string().regex(/^[1-9]\d*$/, "El monto en wei debe ser un entero positivo.");

export const ethAmountSchema = z.string().regex(/^\d+(\.\d{1,18})?$/, "El monto ETH no es válido.");
