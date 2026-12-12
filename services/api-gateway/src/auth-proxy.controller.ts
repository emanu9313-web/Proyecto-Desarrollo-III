/**
 * PROPÓSITO: Reenvía /api/auth/* a users-service. Desde la Entrega 2 usa el mecanismo único de proxy
 *   (proxy.ts) con el MISMO comportamiento de la Entrega 1: login público, JWT para lo demás, 5 s de
 *   timeout y 503 AUTH_SERVICE_UNAVAILABLE (GW-01 a GW-06, GW-13).
 * CAPA: Frameworks & Drivers (controlador del Gateway).
 * SE CONECTA CON: users-service (AUTH_SERVICE_URL), gateway-auth.guard.ts, proxy.ts y routes.config.ts.
 * LIBRERÍAS:
 *  - @nestjs/common: @Controller, @All y @UseGuards.
 */
import { All, Controller, Req, Res, UseGuards } from '@nestjs/common';
import { Request, Response } from 'express';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { forwardRequest } from './proxy';
import { findRoute } from './routes.config';

@Controller('api/auth')
@UseGuards(GatewayAuthGuard)
export class AuthProxyController {
  @All('{*path}')
  async proxy(@Req() request: Request, @Res() response: Response): Promise<void> {
    await forwardRequest(findRoute('/api/auth')!, request, response);
  }
}
