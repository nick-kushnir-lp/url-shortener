import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserModule } from './user/user.module';
import { UrlModule } from './url/url.module';
import { AnalyticsModule } from './analytics/analytics.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => {
        const isProd = config.get<string>('NODE_ENV') === 'production';

        if (isProd) {
          return {
            type: 'postgres',
            host: config.get<string>('DB_HOST') ?? 'localhost',
            port: config.get<number>('DB_PORT') ?? 5432,
            username: config.get<string>('DB_USER') ?? 'postgres',
            password: config.get<string>('DB_PASSWORD') ?? 'postgres',
            database: config.get<string>('DB_NAME') ?? 'url_shortener',
            entities: [__dirname + '/**/*.entity{.ts,.js}'],
            synchronize: false,
          };
        }

        return {
          type: 'better-sqlite3',
          database: config.get<string>('DB_PATH') ?? 'database.sqlite',
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          synchronize: true,
        };
      },
      inject: [ConfigService],
    }),
    UserModule,
    UrlModule,
    AnalyticsModule,
  ],
})
export class AppModule {}
