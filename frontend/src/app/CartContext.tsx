/**
 * PROPÓSITO: Estado global del carrito REAL (FE-13). Lee y modifica el carrito de orders-service y expone
 *   el contador de la navbar (itemCount), el total y las acciones. Se recarga al iniciar o cerrar sesión.
 * CAPA: frontend · app (estado compartido entre páginas).
 * SE CONECTA CON: modules/cart/adapters/http-cart.repository.ts y AuthContext (usuario actual).
 * LIBRERÍAS:
 *  - react: contexto y estado.
 */
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { httpCartRepository } from '../modules/cart/adapters/http-cart.repository';
import type { ServerCart, ServerCartLine } from '../modules/cart/ports/cart.repository';
import { useAuth } from './AuthContext';

const EMPTY: ServerCart = { items: [], itemCount: 0, total: 0, updatedAt: null };

interface CartValue {
  items: ServerCartLine[];
  count: number;
  subtotal: number;
  refresh(): Promise<void>;
  add(productId: string, quantity?: number): Promise<void>;
  setQuantity(productId: string, quantity: number): Promise<void>;
  remove(productId: string): Promise<void>;
  clear(): Promise<void>;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<ServerCart>(EMPTY);

  const refresh = useCallback(async () => {
    setCart(user ? await httpCartRepository.get().catch(() => EMPTY) : EMPTY);
  }, [user]);
  useEffect(() => { void refresh(); }, [refresh]);

  const value = useMemo<CartValue>(() => ({
    items: cart.items,
    count: cart.itemCount,
    subtotal: cart.total,
    refresh,
    // Los errores (sin stock, producto inactivo…) se propagan para que cada página los muestre.
    add: async (productId, quantity = 1) => setCart(await httpCartRepository.add(productId, quantity)),
    setQuantity: async (productId, quantity) => setCart(await httpCartRepository.setQuantity(productId, quantity)),
    remove: async (productId) => setCart(await httpCartRepository.remove(productId)),
    clear: async () => setCart(await httpCartRepository.clear()),
  }), [cart, refresh]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('useCart debe usarse dentro de CartProvider');
  return value;
}
