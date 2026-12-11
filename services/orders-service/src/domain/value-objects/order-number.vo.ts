/**
 * PROPÓSITO: Value Object del número de pedido que ve el usuario: "UV-" + 8 caracteres alfanuméricos
 *   en mayúscula (por ejemplo UV-7K3Q9XZA). El valor aleatorio lo genera el puerto IdGenerator.
 * CAPA: domain (Entities).
 * SE CONECTA CON: Order y el adaptador UuidIdGenerator (Fase 5).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/orders.errors';

const ORDER_NUMBER = /^UV-[A-Z0-9]{8}$/;

export class OrderNumber {
  private constructor(readonly value: string) {}

  static create(raw: string): OrderNumber {
    const value = raw.trim().toUpperCase();
    if (!ORDER_NUMBER.test(value)) throw new ValidationError('El número de pedido debe tener el formato UV-XXXXXXXX');
    return new OrderNumber(value);
  }
}
