/**
 * PROPÓSITO: Entidad Categoría (Ropa, Papelería, Accesorios…). Calcula su slug a partir del nombre
 *   para usarlo en URLs y para detectar nombres repetidos sin importar tildes ni mayúsculas.
 * CAPA: domain (Entities).
 * SE CONECTA CON: los casos de uso de categorías y de productos (que verifican que la categoría exista).
 * LIBRERÍAS: ninguna.
 */
import { ValidationError } from '../errors/catalog.errors';

export interface CategorySnapshot {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

/** "Papelería y Útiles" → "papeleria-y-utiles": sin tildes, en minúsculas y con guiones. */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export class Category {
  private constructor(
    readonly id: string,
    private _name: string,
    private _slug: string,
    private _description?: string,
  ) {}

  static create(input: { id: string; name: string; description?: string }): Category {
    const name = Category.validName(input.name);
    return new Category(input.id, name, slugify(name), input.description?.trim() || undefined);
  }

  static restore(s: CategorySnapshot): Category {
    return new Category(s.id, s.name, s.slug, s.description);
  }

  get name(): string { return this._name; }
  get slug(): string { return this._slug; }
  get description(): string | undefined { return this._description; }

  update(changes: { name?: string; description?: string }): void {
    if (changes.name !== undefined) {
      this._name = Category.validName(changes.name);
      this._slug = slugify(this._name);
    }
    if (changes.description !== undefined) this._description = changes.description.trim() || undefined;
  }

  toSnapshot(): CategorySnapshot {
    return { id: this.id, name: this._name, slug: this._slug, description: this._description };
  }

  private static validName(name: string): string {
    const clean = name.trim();
    if (clean.length < 2 || clean.length > 60 || !slugify(clean)) {
      throw new ValidationError('El nombre de la categoría debe tener entre 2 y 60 caracteres');
    }
    return clean;
  }
}
