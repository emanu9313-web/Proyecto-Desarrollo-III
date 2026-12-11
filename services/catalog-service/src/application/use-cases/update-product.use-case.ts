/**
 * PROPÓSITO: Caso de uso «STAFF edita un producto» (RF-C03): nombre, descripción, precio, categoría,
 *   SKU y activo/inactivo. El inventario NO se edita aquí, sino con AdjustInventoryUseCase.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository, CategoryRepository y Clock; lo invoca ProductsController.
 * LIBRERÍAS: ninguna.
 */
import { ProductChanges } from '../../domain/entities/product.entity';
import { CategoryNotFoundError, DuplicateSkuError, ProductNotFoundError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import type { CategoryRepository, Clock, ProductRepository } from '../ports/catalog.ports';

export class UpdateProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(id: string, changes: ProductChanges): Promise<ProductView> {
    const product = await this.products.findById(id);
    if (!product) throw new ProductNotFoundError();

    // La entidad valida cada campo (CA-C05).
    product.update(changes, this.clock.now());

    const category = await this.categories.findById(product.categoryId);
    if (!category) throw new CategoryNotFoundError();

    // Si cambió el SKU, no puede pertenecer a otro producto (CA-C04).
    if (changes.sku !== undefined) {
      const owner = await this.products.findBySku(product.sku.value);
      if (owner && owner.id !== product.id) throw new DuplicateSkuError();
    }

    await this.products.save(product);
    return toProductView(product, category);
  }
}
