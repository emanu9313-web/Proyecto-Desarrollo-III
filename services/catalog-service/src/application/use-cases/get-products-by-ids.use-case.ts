/**
 * PROPÓSITO: Caso de uso interno «consultar productos por lote» (RF-C07). Pedidos lo usa para
 *   recalcular precios y revisar stock y estado antes de agregar al carrito o hacer checkout.
 *   Incluye productos desactivados (con isActive: false) para que Pedidos pueda explicar el error.
 * CAPA: application (Use Cases).
 * SE CONECTA CON: puerto ProductRepository; lo invoca InternalController (GET /internal/products?ids=…).
 *   CONEXIÓN: orders-service → catalog-service, solo red Docker, con X-Internal-Key.
 * LIBRERÍAS: ninguna.
 */
import { InternalProductView, toInternalProductView } from '../dto/catalog.views';
import type { ProductRepository } from '../ports/catalog.ports';

export class GetProductsByIdsUseCase {
  constructor(private readonly products: ProductRepository) {}

  async execute(ids: string[]): Promise<InternalProductView[]> {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (!unique.length) return [];
    const found = await this.products.findByIds(unique);
    // Se respeta el orden pedido; los ids inexistentes simplemente no aparecen.
    const byId = new Map(found.map((p) => [p.id, p]));
    return unique.filter((id) => byId.has(id)).map((id) => toInternalProductView(byId.get(id)!));
  }
}
