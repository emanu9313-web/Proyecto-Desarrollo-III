/**
 * PROPÓSITO: Contrato de recomendaciones.
 * CAPA: Puerto
 * SE CONECTA CON: Lo implementa mock-recommendations.repository.
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { Product } from '../../catalog/ports/catalog.repository';

export interface RecommendationsRepository {
  list(): Promise<Product[]>;
}
