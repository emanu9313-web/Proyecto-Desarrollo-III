/**
 * PROPÓSITO: Value Object de dinero en pesos colombianos (COP) como entero positivo. Copia propia de este
 *   servicio: los microservicios no comparten código (regla de la guía).
 * CAPA: domain (Entities).
 * SE CONECTA CON: Payment (monto, que SIEMPRE viene del total del pedido, nunca del cliente).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/payments.errors';

export class Money {
  readonly currency = 'COP' as const;

  private constructor(readonly amount: number) {}

  static of(amount: number): Money {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ValidationError('El monto debe ser un número entero mayor que 0 (COP)');
    }
    return new Money(amount);
  }
}
