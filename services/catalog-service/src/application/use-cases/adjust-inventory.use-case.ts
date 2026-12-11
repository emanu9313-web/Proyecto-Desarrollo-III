/**
 * PROPÓSITO: Caso de uso «STAFF ajusta el inventario» (RF-C05): suma (delta > 0) o resta (delta < 0)
 *   unidades. Usa la operación atómica del repositorio, así que nunca deja el stock negativo ni
 *   pisa una reserva que ocurra al mismo tiempo (CA-C07).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository y CategoryRepository; lo invoca ProductsController
 *   (PATCH /catalog/products/:id/inventory).
 * LIBRERÍAS: ninguna.
 */
import { InsufficientStockError, ProductNotFoundError, ValidationError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import type { CategoryRepository, ProductRepository } from '../ports/catalog.ports';

export class AdjustInventoryUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
  ) {}

  async execute(productId: string, delta: number): Promise<ProductView> {
    if (!Number.isInteger(delta) || delta === 0) {
      throw new ValidationError('El ajuste de inventario debe ser un entero distinto de 0');
    }
    if (!(await this.products.findById(productId))) throw new ProductNotFoundError();

    // requireActive: false → STAFF puede ajustar el stock de un producto desactivado.
    const adjusted = await this.products.adjustStock(productId, delta, { requireActive: false });
    if (!adjusted) throw new InsufficientStockError([productId]);

    const product = (await this.products.findById(productId))!;
    return toProductView(product, await this.categories.findById(product.categoryId));
  }
}
