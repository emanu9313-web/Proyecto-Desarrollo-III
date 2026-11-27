/**
 * MÓDULO DE AUTENTICACIÓN — la "raíz de composición" de la arquitectura hexagonal.
 *
 * Aquí, y solo aquí, se conectan los PUERTOS (interfaces que necesita el núcleo)
 * con sus ADAPTADORES (implementaciones concretas):
 *
 *     USER_REPOSITORY  ──►  MongoUserRepository   (MongoDB)
 *     PASSWORD_HASHER  ──►  BcryptPasswordHasher  (bcrypt)
 *     TOKEN_SERVICE    ──►  JwtTokenService       (JWT)
 *
 * Los casos de uso (LoginUseCase, GetCurrentUserUseCase) son clases de
 * TypeScript puro: se crean con useFactory recibiendo los puertos ya resueltos.
 * Si mañana se cambia MongoDB por otra base, solo se toca este archivo y el
 * adaptador nuevo; el dominio y los casos de uso no cambian (principio Open/Closed
 * e Inversión de Dependencias de SOLID).
 */
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { GetCurrentUserUseCase } from './application/use-cases/get-current-user.use-case';
import { AuthController } from './infrastructure/http/auth.controller';
import { HealthController } from './infrastructure/http/health.controller';
import { AuthGuard } from './infrastructure/http/auth.guard';
import { MongoUserRepository } from './infrastructure/persistence/mongo-user.repository';
import { UserRecord, UserSchema } from './infrastructure/persistence/user.schema';
import { BcryptPasswordHasher } from './infrastructure/security/bcrypt-password-hasher';
import { JwtTokenService } from './infrastructure/security/jwt-token.service';
import {
  PASSWORD_HASHER, PasswordHasher, TOKEN_SERVICE, TokenService,
  USER_REPOSITORY, UserRepository,
} from './application/ports/auth.ports';
import { SeedUsers } from './infrastructure/seed/seed-users';
import { LoginAttempts } from './infrastructure/security/login-attempts';

@Module({
  imports: [
    // Registra la colección "users" (esquema de Mongoose) para inyectarla en el repositorio.
    MongooseModule.forFeature([{ name: UserRecord.name, schema: UserSchema }]),
    // Configura la firma de JWT con el secreto compartido con el Gateway; el token dura 1 hora (3600 s).
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: 3600 },
      }),
    }),
    // Límite general de peticiones: máximo 100 por minuto por cliente (protección básica contra abuso).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
  ],
  // Adaptadores de ENTRADA: reciben HTTP y llaman a los casos de uso.
  controllers: [AuthController, HealthController],
  providers: [
    // ── Casos de uso (capa de aplicación) ──
    {
      provide: LoginUseCase,
      useFactory: (users: UserRepository, passwords: PasswordHasher, tokens: TokenService) =>
        new LoginUseCase(users, passwords, tokens),
      inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_SERVICE],
    },
    {
      provide: GetCurrentUserUseCase,
      useFactory: (users: UserRepository) => new GetCurrentUserUseCase(users),
      inject: [USER_REPOSITORY],
    },
    // ── Adaptadores de infraestructura ──
    AuthGuard,
    MongoUserRepository,
    BcryptPasswordHasher,
    JwtTokenService,
    SeedUsers,
    LoginAttempts,
    // Aplica el ThrottlerGuard a todas las rutas del servicio.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // ── Conexión PUERTO → ADAPTADOR ──
    { provide: USER_REPOSITORY, useExisting: MongoUserRepository },
    { provide: PASSWORD_HASHER, useExisting: BcryptPasswordHasher },
    { provide: TOKEN_SERVICE, useExisting: JwtTokenService },
  ],
})
export class AuthModule {}
