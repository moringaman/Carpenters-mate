import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MagicLink } from './magic-link.entity';
import { TokensService } from './tokens.service';
import { User } from './user.entity';
import { UserGuard } from './user.guard';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User, MagicLink])],
  controllers: [AuthController],
  providers: [AuthService, TokensService, UserGuard],
  exports: [TokensService, UserGuard, TypeOrmModule],
})
export class AuthModule {}
