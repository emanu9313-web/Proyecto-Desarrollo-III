/**
 * INFRAESTRUCTURA — Health check.
 *
 * GET /health responde { status: 'ok' }. Lo usan Docker Compose (healthcheck)
 * y el Gateway para saber si el servicio está vivo.
 */
import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
