import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthProxyController } from './auth-proxy.controller';
import { GatewayAuthGuard } from './gateway-auth.guard';
import { HealthController } from './health.controller';
import { InternalRoutesController, ServicesProxyController } from './services-proxy.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  // Orden: /api/internal (404) primero, luego /api/auth y al final el proxy genérico /api/*.
  controllers: [InternalRoutesController, AuthProxyController, ServicesProxyController, HealthController],
  providers: [GatewayAuthGuard],
})
export class AppModule {}
