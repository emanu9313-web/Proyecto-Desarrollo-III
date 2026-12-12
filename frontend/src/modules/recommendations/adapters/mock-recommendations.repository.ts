/**
 * PROPÓSITO: Recomendaciones simuladas (siguen en mock en esta entrega).
 * CAPA: Adaptador (mock)
 * SE CONECTA CON: Lo usa RecommendedPage (App.tsx).
 * LIBRERÍAS: ninguna (TypeScript puro).
 */
import { catalogRepository } from '../../catalog/adapters/mock-catalog.repository';
import { RecommendationsRepository } from '../ports/recommendations.repository';

export class MockRecommendationsRepository implements RecommendationsRepository {
  async list() {
    return (await catalogRepository.list()).slice().sort((a, b) => b.rating - a.rating);
  }
}

export const recommendationsRepository: RecommendationsRepository = new MockRecommendationsRepository();
