/**
 * PROPÓSITO: Módulo raíz de payments-service. En la Fase 6 solo expone GET /health; en la Fase 7 se
 *   convierte en la raíz de composición que conecta cada puerto con su adaptador (Mongo, pasarela
 *   simulada, cliente HTTP de Pedidos) y registra los controladores de pagos.
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: @Module, @Controller y @Get.
 */
import { Controller, Get, Module } from '@nestjs/common';

@Controller()
export class HealthController {
  // RF-P09: el orquestador (Docker Compose) y el Gateway consultan esta ruta para saber si el servicio vive.
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}

@Module({ controllers: [HealthController] })
export class PaymentsModule {}
