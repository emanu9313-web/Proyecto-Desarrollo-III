/**
 * Health check del Gateway: GET /health → { status: 'ok' }.
 * Lo usa Docker Compose para saber si el contenedor está sano.
 */
import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
