import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TimberModule } from './timber/timber.module';
import { Timber } from './timber/timber.entity';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forRoot({
      type: 'sqlite',
      database: 'timber.db',
      entities: [Timber],
      synchronize: true,
    }),
    TimberModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
