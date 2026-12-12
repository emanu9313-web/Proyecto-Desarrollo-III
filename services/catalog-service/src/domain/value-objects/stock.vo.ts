/**
 * PROPÓSITO: Value Object del inventario disponible de un producto. Nunca puede ser negativo:
 *   restar más de lo que hay lanza InsufficientStockError (CA-C07).
 * CAPA: domain (Entities).
 * SE CONECTA CON: Product (stock). El descuento concurrente real lo hace el repositorio de forma
 *   atómica (Fase 3); este objeto protege la regla dentro del dominio.
 * LIBRERÍAS: ninguna.
 */
import { InsufficientStockError, ValidationError } from '../errors/catalog.errors';

export class Stock {
  private constructor(readonly quantity: number) {}

  static of(quantity: number): Stock {
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new ValidationError('El inventario debe ser un número entero mayor o igual a 0');
    }
    return new Stock(quantity);
  }

  /** Devuelve un nuevo Stock con más unidades (el original no cambia). */
  increase(units: number): Stock {
    Stock.assertPositive(units);
    return new Stock(this.quantity + units);
  }

  /** Devuelve un nuevo Stock con menos unidades, o lanza si no alcanza. */
  decrease(units: number): Stock {
    Stock.assertPositive(units);
    if (units > this.quantity) throw new InsufficientStockError();
    return new Stock(this.quantity - units);
  }

  private static assertPositive(units: number): void {
    if (!Number.isInteger(units) || units <= 0) {
      throw new ValidationError('La cantidad debe ser un número entero mayor que 0');
    }
  }
}
