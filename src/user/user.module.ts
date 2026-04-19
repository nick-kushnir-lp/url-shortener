import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { ShortUrl } from '../url/url.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { ApiKeyGuard } from '../common/guards/api-key.guard';

@Module({
  imports: [TypeOrmModule.forFeature([User, ShortUrl])],
  controllers: [UserController],
  providers: [UserService, ApiKeyGuard],
  exports: [UserService, ApiKeyGuard],
})
export class UserModule {}
