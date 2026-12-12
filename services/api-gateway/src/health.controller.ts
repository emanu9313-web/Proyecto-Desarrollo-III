/**
 * PROPÓSITO: GET /health para el healthcheck de Docker.
 * CAPA: Interface Adapters
 * SE CONECTA CON: Lo usa docker-compose (healthcheck).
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
