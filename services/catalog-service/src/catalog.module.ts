/**
 * PROPÓSITO: Módulo raíz que arranca en producción: todo el catálogo (CatalogCoreModule) más el límite
 *   global de peticiones por cliente (protección básica contra abuso).
 * CAPA: Frameworks & Drivers.
 * SE CONECTA CON: main.ts (arranque) y catalog-core.module.ts (puertos, adaptadores y casos de uso).
 * LIBRERÍAS:
 *  - @nestjs/throttler: máximo 300 peticiones por minuto por cliente; se aplica a todas las rutas.
 */
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CatalogCoreModule } from './catalog-core.module';

@Module({
  imports: [CatalogCoreModule, ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }])],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class CatalogModule {}
