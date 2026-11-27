/**
 * MÓDULO RAÍZ del users-service.
 *
 * Responsabilidades:
 *  - Cargar las variables de entorno (.env de la raíz del monorepo o del servicio).
 *  - Abrir la conexión a la base de datos MongoDB PROPIA de este servicio
 *    (regla de microservicios: ningún otro servicio usa esta base).
 *  - Importar AuthModule, donde vive toda la funcionalidad de autenticación.
 */
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { AuthModule } from "./auth.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    // Conexión a MongoDB. Se toma MONGO_URI (o MONGODB_URI) y, si no existe, una URL local por defecto.
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri:
          config.get<string>("MONGO_URI") ??
          config.get<string>("MONGODB_URI") ??
          "mongodb://127.0.0.1:27017/univalle-shop",
      }),
    }),
    AuthModule,
  ],
})
export class AppModule {}
