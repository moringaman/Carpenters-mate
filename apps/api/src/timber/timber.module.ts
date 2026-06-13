import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TimberController } from './timber.controller';
import { TimberService } from './timber.service';
import { Timber } from './timber.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Timber])],
  controllers: [TimberController],
  providers: [TimberService],
  exports: [TimberService],
})
export class TimberModule {}
