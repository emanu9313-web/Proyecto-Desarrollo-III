/**
 * PROPÓSITO: Value Object que representa dinero en pesos colombianos (COP) como entero positivo.
 *   Garantiza que nunca exista un precio con decimales, en cero o negativo.
 * CAPA: domain (Entities).
 * SE CONECTA CON: Product (precio) y los casos de uso que crean o editan productos.
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/catalog.errors';

export class Money {
  readonly currency = 'COP' as const;

  private constructor(readonly amount: number) {}

  /** Crea un monto válido o lanza ValidationError (CA-C05). */
  static of(amount: number): Money {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ValidationError('El precio debe ser un número entero mayor que 0 (COP)');
    }
    return new Money(amount);
  }

  /** Precio × cantidad (por ejemplo, el subtotal de una línea). */
  multiply(quantity: number): Money {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new ValidationError('La cantidad debe ser un número entero mayor que 0');
    }
    return new Money(this.amount * quantity);
  }

  add(other: Money): Money {
    return new Money(this.amount + other.amount);
  }

  equals(other: Money): boolean {
    return this.amount === other.amount;
  }
}
