/**
 * PROPÓSITO: Contrato de búsqueda.
 * CAPA: Puerto
 * SE CONECTA CON: Lo implementa mock-search.repository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { Product } from '../../catalog/ports/catalog.repository';

export interface SearchRepository {
  search(term: string): Promise<Product[]>;
}
