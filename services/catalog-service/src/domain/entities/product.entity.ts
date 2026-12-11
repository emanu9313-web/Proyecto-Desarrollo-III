/**
 * PROPÓSITO: Entidad Producto del catálogo. Reúne sus reglas: nombre de 3 a 120 caracteres,
 *   descripción de hasta 2000, máximo 6 imágenes, precio válido (Money), SKU válido (Sku) e
 *   inventario que nunca es negativo (Stock). Desactivar es un borrado lógico.
 * CAPA: domain (Entities) — TypeScript puro, sin NestJS ni Mongoose.
 * SE CONECTA CON: los casos de uso de productos e inventario, y el mapper de persistencia
 *   (Fase 3), que usa toSnapshot() / restore() para guardar y reconstruir la entidad.
 * LIBRERÍAS: ninguna.
 */
import { TooManyImagesError, ValidationError } from '../errors/catalog.errors';
import { Money } from '../value-objects/money.vo';
import { Sku } from '../value-objects/sku.vo';
import { Stock } from '../value-objects/stock.vo';

export const MAX_PRODUCT_IMAGES = 6;

/** Forma plana del producto: la usan la persistencia y los DTOs de salida. */
export interface ProductSnapshot {
  id: string;
  sku: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
  imageUrls: string[];
  stock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewProduct {
  id: string;
  sku: string;
  name: string;
  description?: string;
  price: number;
  categoryId: string;
  stock?: number;
}

export interface ProductChanges {
  sku?: string;
  name?: string;
  description?: string;
  price?: number;
  categoryId?: string;
  isActive?: boolean;
}

export class Product {
  private constructor(
    readonly id: string,
    private _sku: Sku,
    private _name: string,
    private _description: string,
    private _price: Money,
    private _categoryId: string,
    private _imageUrls: string[],
    private _stock: Stock,
    private _isActive: boolean,
    readonly createdAt: Date,
    private _updatedAt: Date,
  ) {}

  /** Crea un producto nuevo y activo, validando todos sus datos (CA-C05). */
  static create(input: NewProduct, now: Date): Product {
    return new Product(
      input.id,
      Sku.create(input.sku),
      Product.validName(input.name),
      Product.validDescription(input.description ?? ''),
      Money.of(input.price),
      Product.validCategoryId(input.categoryId),
      [],
      Stock.of(input.stock ?? 0),
      true,
      now,
      now,
    );
  }

  /** Reconstruye la entidad desde la base de datos (los datos ya fueron validados al guardarse). */
  static restore(s: ProductSnapshot): Product {
    return new Product(
      s.id, Sku.create(s.sku), s.name, s.description, Money.of(s.price), s.categoryId,
      [...s.imageUrls], Stock.of(s.stock), s.isActive, s.createdAt, s.updatedAt,
    );
  }

  get sku(): Sku { return this._sku; }
  get name(): string { return this._name; }
  get description(): string { return this._description; }
  get price(): Money { return this._price; }
  get categoryId(): string { return this._categoryId; }
  get imageUrls(): string[] { return [...this._imageUrls]; }
  get stock(): Stock { return this._stock; }
  get isActive(): boolean { return this._isActive; }
  get updatedAt(): Date { return this._updatedAt; }

  /** Cambia solo los campos enviados. El inventario no se edita aquí: usa adjustStock(). */
  update(changes: ProductChanges, now: Date): void {
    if (changes.sku !== undefined) this._sku = Sku.create(changes.sku);
    if (changes.name !== undefined) this._name = Product.validName(changes.name);
    if (changes.description !== undefined) this._description = Product.validDescription(changes.description);
    if (changes.price !== undefined) this._price = Money.of(changes.price);
    if (changes.categoryId !== undefined) this._categoryId = Product.validCategoryId(changes.categoryId);
    if (changes.isActive !== undefined) this._isActive = changes.isActive;
    this._updatedAt = now;
  }

  /** Borrado lógico: el producto deja de verse y de poder reservarse (CA-C08). */
  deactivate(now: Date): void {
    this._isActive = false;
    this._updatedAt = now;
  }

  addImage(url: string, now: Date): void {
    if (this._imageUrls.length >= MAX_PRODUCT_IMAGES) throw new TooManyImagesError(MAX_PRODUCT_IMAGES);
    this._imageUrls.push(url);
    this._updatedAt = now;
  }

  get canAddImage(): boolean {
    return this._imageUrls.length < MAX_PRODUCT_IMAGES;
  }

  /** Suma (delta > 0) o resta (delta < 0) unidades; nunca deja el stock negativo (CA-C07). */
  adjustStock(delta: number, now: Date): void {
    if (!Number.isInteger(delta) || delta === 0) {
      throw new ValidationError('El ajuste de inventario debe ser un entero distinto de 0');
    }
    this._stock = delta > 0 ? this._stock.increase(delta) : this._stock.decrease(-delta);
    this._updatedAt = now;
  }

  toSnapshot(): ProductSnapshot {
    return {
      id: this.id,
      sku: this._sku.value,
      name: this._name,
      description: this._description,
      price: this._price.amount,
      categoryId: this._categoryId,
      imageUrls: [...this._imageUrls],
      stock: this._stock.quantity,
      isActive: this._isActive,
      createdAt: this.createdAt,
      updatedAt: this._updatedAt,
    };
  }

  private static validName(name: string): string {
    const clean = name.trim();
    if (clean.length < 3 || clean.length > 120) {
      throw new ValidationError('El nombre debe tener entre 3 y 120 caracteres');
    }
    return clean;
  }

  private static validDescription(description: string): string {
    const clean = description.trim();
    if (clean.length > 2000) throw new ValidationError('La descripción admite máximo 2000 caracteres');
    return clean;
  }

  private static validCategoryId(categoryId: string): string {
    if (!categoryId.trim()) throw new ValidationError('La categoría es obligatoria');
    return categoryId.trim();
  }
}
