/**
 * PROPÓSITO: Imagen de un producto. Usa la primera imagen del catálogo real (servida por el Gateway en
 *   /api/catalog/uploads/...) y, para los productos del mock (recomendados), la foto local de /campus.
 * CAPA: frontend · módulo catalog · componente de presentación.
 * SE CONECTA CON: ProductCard/ProductPage (App.tsx), páginas de carrito y pedidos; shared/api-client (assetUrl).
 * LIBRERÍAS: react.
 */
import { assetUrl } from '../../shared/api-client';
import type { ShopProduct } from './ports/catalog.repository';

// Fotos locales de los productos del mock (recomendados).
const productImages: Record<string, string> = {
  '1': 'sudadera',
  '2': 'termo',
  '3': 'cuaderno',
  '4': 'tote',
  '5': 'gorra',
  '6': 'kit',
  '7': 'botella',
  '8': 'camiseta',
};

/** Imagen del producto: la primera del catálogo real (vía Gateway) o la foto local del mock. */
export function ProductPhoto({ product, eager = false, src }: { product: Pick<ShopProduct, 'id' | 'name' | 'imageUrls' | 'emoji'>; eager?: boolean; src?: string | null }) {
  const remote = src ?? product.imageUrls?.[0];
  if (remote) return <img className="campus-photo" src={assetUrl(remote)} alt={product.name} loading={eager ? 'eager' : 'lazy'} width="440" height="440" />;
  const image = productImages[product.id];
  return image
    ? <img className="campus-photo" src={`/campus/${image}.jpg`} alt="" loading={eager ? 'eager' : 'lazy'} width="440" height="440" />
    : <span className="product-emoji" aria-hidden="true">{product.emoji ?? '🛍️'}</span>;
}
