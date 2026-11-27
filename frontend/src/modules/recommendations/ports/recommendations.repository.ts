/**
 * PUERTO del módulo "recomendaciones" (frontend).
 *
 * Define QUÉ datos y operaciones necesita la interfaz, sin decir de dónde
 * vienen. Hoy lo implementa MockRecommendationsRepository; cuando exista recommendation-service devolverá recomendaciones personalizadas por usuario.
 * Las pantallas solo dependen de esta interfaz, así que el cambio no las afecta.
 */
import { Product } from '../../catalog/ports/catalog.repository';

export interface RecommendationsRepository {
  list(): Promise<Product[]>;
}
