/**
 * Muestra la foto de un producto desde /public/campus/<nombre>.jpg.
 * Si el producto no tiene foto asignada, muestra su emoji como respaldo.
 */
import type { Product } from './ports/catalog.repository';

// Relación id del producto → nombre del archivo de imagen en public/campus/.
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

export function ProductPhoto({ product, eager = false }: { product: Product; eager?: boolean }) {
  const image = productImages[product.id];
  return image
    ? <img className="campus-photo" src={`/campus/${image}.jpg`} alt="" loading={eager ? 'eager' : 'lazy'} width="440" height="440" />
    : <span className="product-emoji" aria-hidden="true">{product.emoji}</span>;
}
