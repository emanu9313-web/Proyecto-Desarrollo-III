/**
 * PUERTO del módulo "carrito" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MemoryCartRepository (en memoria); cuando exista orders-service el carrito se guardará en el servidor.
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
 */
import { Product } from '../../catalog/ports/catalog.repository';

/** Una línea del carrito: el producto y cuántas unidades se llevan. */
export interface CartLine { product: Product; quantity: number }

export interface CartRepository {
  list(): CartLine[];
  add(product: Product): CartLine[];
  remove(productId: string): CartLine[];
  clear(): CartLine[];
}
