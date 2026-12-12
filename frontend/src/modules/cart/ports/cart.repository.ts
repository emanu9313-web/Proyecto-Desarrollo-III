/**
 * PROPÓSITO: Contratos del carrito: el de la Entrega 1 (CartLine) y el del carrito real (ServerCart,
 *   ServerCartLine).
 * CAPA: Puerto
 * SE CONECTA CON: Lo usan CartContext y http-cart.repository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { Product } from '../../catalog/ports/catalog.repository';

export interface CartLine { product: Product; quantity: number }

export interface CartRepository {
  list(): CartLine[];
  add(product: Product): CartLine[];
  remove(productId: string): CartLine[];
  clear(): CartLine[];
}

// ── Entrega 2: carrito REAL guardado en orders-service ──
export interface ServerCartLine { productId: string; sku: string; name: string; unitPrice: number; quantity: number; subtotal: number; imageUrl: string | null }
export interface ServerCart { items: ServerCartLine[]; itemCount: number; total: number; updatedAt: string | null }
