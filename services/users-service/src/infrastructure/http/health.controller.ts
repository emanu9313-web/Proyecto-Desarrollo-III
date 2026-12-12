/**
 * PROPÓSITO: GET /health para Docker.
 * CAPA: Interface Adapters
 * SE CONECTA CON: Healthcheck de docker-compose.
 * LIBRERÍAS: @nestjs/common: Decoradores y utilidades de NestJS (Controller, Injectable, Guards, Pipes,
 *   excepciones).
 */
import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
