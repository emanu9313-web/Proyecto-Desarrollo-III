/**
 * PROPÓSITO: Caso de uso «STAFF desactiva un producto» (borrado lógico, RF-C03). El producto deja de
 *   aparecer en el listado y de poder reservarse (CA-C08), pero los pedidos antiguos lo conservan.
 *   Repetirlo no tiene efecto adicional.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puertos ProductRepository y Clock; lo invoca ProductsController (DELETE).
 * LIBRERÍAS: ninguna.
 */
import { ProductNotFoundError } from '../../domain/errors/catalog.errors';
import type { Clock, ProductRepository } from '../ports/catalog.ports';

export class DeactivateProductUseCase {
  constructor(
    private readonly products: ProductRepository,
    private readonly clock: Clock,
  ) {}

  async execute(id: string): Promise<void> {
    const product = await this.products.findById(id);
    if (!product) throw new ProductNotFoundError();
    product.deactivate(this.clock.now());
    await this.products.save(product);
  }
}
