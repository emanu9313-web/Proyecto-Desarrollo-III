/**
 * Módulo del catalog-service. Por ahora solo expone GET /health.
 * Siguiente paso: crear domain/, application/ e infrastructure/ siguiendo
 * la misma estructura hexagonal de users-service.
 */
import { Controller, Get, Module } from '@nestjs/common';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { status: 'ok' };
  }
}

@Module({ controllers: [HealthController] })
export class CatalogModule {}
