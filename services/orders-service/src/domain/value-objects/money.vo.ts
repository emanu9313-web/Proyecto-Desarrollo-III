/**
 * PROPÓSITO: Value Object de dinero en pesos colombianos (COP) como entero positivo. Es una copia propia
 *   de este servicio: los microservicios no comparten código (regla de la guía).
 * CAPA: domain (Entities).
 * SE CONECTA CON: CartItem (precio unitario) y Order (subtotales y total).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/orders.errors';

export class Money {
  readonly currency = 'COP' as const;

  private constructor(readonly amount: number) {}

  static of(amount: number): Money {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ValidationError('El monto debe ser un número entero mayor que 0 (COP)');
    }
    return new Money(amount);
  }

  multiply(quantity: number): Money {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ValidationError('La cantidad debe ser un número entero mayor que 0');
    }
    return new Money(this.amount * quantity);
  }

  add(other: Money): Money {
    return new Money(this.amount + other.amount);
  }
}
