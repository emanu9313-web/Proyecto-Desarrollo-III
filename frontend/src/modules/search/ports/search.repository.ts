/**
 * PUERTO del módulo "búsqueda" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MockSearchRepository; cuando exista search-service se llamará a su API.
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
 */
import { Product } from '../../catalog/ports/catalog.repository';

export interface SearchRepository {
  search(term: string): Promise<Product[]>;
}
