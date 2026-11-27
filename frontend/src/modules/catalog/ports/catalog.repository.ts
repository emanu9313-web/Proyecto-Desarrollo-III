/**
 * PUERTO del módulo "catálogo" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MockCatalogRepository (8 productos fijos); cuando exista catalog-service se creará un adaptador HTTP que llame a /api/products.
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
 */
export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  rating: number;
  badge?: string;
  emoji: string;      // ícono de respaldo si el producto no tiene foto
  tone: string;       // color de fondo decorativo de la tarjeta
  description: string;
}

export interface CatalogRepository {
  list(): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
}
