/**
 * PROPÓSITO: Value Object del código de referencia del producto (SKU). Lo normaliza a mayúsculas
 *   y garantiza el formato ^[A-Z0-9-]{3,30}$. La unicidad la revisan el caso de uso y el índice de Mongo.
 * CAPA: domain (Entities).
 * SE CONECTA CON: Product y los casos de uso CreateProduct / UpdateProduct (CA-C04).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/catalog.errors';

const SKU_FORMAT = /^[A-Z0-9-]{3,30}$/;

export class Sku {
  private constructor(readonly value: string) {}

  static create(raw: string): Sku {
    const normalized = raw.trim().toUpperCase();
    if (!SKU_FORMAT.test(normalized)) {
      throw new ValidationError('El SKU debe tener de 3 a 30 caracteres: letras, números o guiones');
    }
    return new Sku(normalized);
  }

  equals(other: Sku): boolean {
    return this.value === other.value;
  }
}
