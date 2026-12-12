/**
 * PROPÓSITO: Controladores del Gateway para la Entrega 2:
 *   - InternalRoutesController: /api/internal/* SIEMPRE responde 404 (GW-09). Se registra primero y sin
 *     guard, así ni siquiera con token se llega a un endpoint interno.
 *   - ServicesProxyController: /api/catalog/*, /api/orders/* y /api/payments/* (GW-07) con el mecanismo
 *     único de proxy. Un prefijo que no está en routes.config.ts → 404.
 * CAPA: Frameworks & Drivers (controladores del Gateway).
 * SE CONECTA CON: catalog-service, orders-service y payments-service vía proxy.ts; gateway-auth.guard.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: @Controller, @All, @UseGuards y HttpStatus.
 */
import { All, Controller, HttpStatus, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { forwardRequest } from './proxy';
import { findRoute } from './routes.config';

const NOT_FOUND = { statusCode: 404, code: 'NOT_FOUND', message: 'Ruta no encontrada' };

@Controller('api/internal')
export class InternalRoutesController {
  // CONEXIÓN: los endpoints /internal/* solo existen en la red de Docker entre servicios; desde afuera no.
  @All(['', '{*path}'])
  block(@Res() response: Response): void {
    response.status(HttpStatus.NOT_FOUND).json(NOT_FOUND);
  }
}

@Controller('api')
@UseGuards(GatewayAuthGuard)
export class ServicesProxyController {
  @All('{*path}')
  async proxy(@Req() request: Request, @Res() response: Response): Promise<void> {
    const route = findRoute(request.path);
    if (!route) {
      response.status(HttpStatus.NOT_FOUND).json(NOT_FOUND);
      return;
    }
    await forwardRequest(route, request, response);
  }
}
