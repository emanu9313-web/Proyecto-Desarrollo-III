/**
 * PROPÓSITO: Caso de uso «STAFF crea un producto» (RF-C03).
 *   Orden de validación: datos (400) → categoría existe (404) → SKU no repetido (409).
 * CAPA: application (Use Cases). El rol STAFF lo exige el RolesGuard de infraestructura (CA-C03).
 * SE CONECTA CON: puertos ProductRepository, CategoryRepository, IdGenerator y Clock;
 *   lo invoca ProductsController (Fase 3).
 * LIBRERÍAS: ninguna.
 */
import { Product } from '../../domain/entities/product.entity';
import { CategoryNotFoundError, DuplicateSkuError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import type { CategoryRepository, Clock, IdGenerator, ProductRepository } from '../ports/catalog.ports';

export interface CreateProductInput {
  sku: string;
  name: string;
  description?: string;
  price: number;
  categoryId: string;
  stock?: number;
}

export class CreateProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(input: CreateProductInput): Promise<ProductView> {
    // 1. Crear la entidad valida formato de nombre, precio, SKU y stock (CA-C05) sin tocar la BD.
    const product = Product.create({ id: this.ids.next(), ...input }, this.clock.now());

    // 2. La categoría debe existir (CA-C05).
    const category = await this.categories.findById(product.categoryId);
    if (!category) throw new CategoryNotFoundError();

    // 3. El SKU no puede repetirse (CA-C04). El índice único de Mongo lo garantiza también ante carreras.
    if (await this.products.findBySku(product.sku.value)) throw new DuplicateSkuError();

    await this.products.save(product);
    return toProductView(product, category);
  }
}
