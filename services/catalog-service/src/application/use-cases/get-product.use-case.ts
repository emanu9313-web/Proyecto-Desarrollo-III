/**
 * PROPÓSITO: Caso de uso «ver el detalle de un producto» (RF-C02). Un producto desactivado solo lo ve
 *   STAFF; para los demás responde PRODUCT_NOT_FOUND, igual que si no existiera (CA-C02).
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository y CategoryRepository; lo invoca ProductsController.
 * LIBRERÍAS: ninguna.
 */
import { ProductNotFoundError } from '../../domain/errors/catalog.errors';
import { ProductView, toProductView } from '../dto/catalog.views';
import { type CategoryRepository, type ProductRepository, type Requester, STAFF_ROLE } from '../ports/catalog.ports';

export class GetProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
  ) {}

  async execute(id: string, requester: Requester): Promise<ProductView> {
    const product = await this.products.findById(id);
    if (!product || (!product.isActive && requester.role !== STAFF_ROLE)) throw new ProductNotFoundError();
    return toProductView(product, await this.categories.findById(product.categoryId));
  }
}
