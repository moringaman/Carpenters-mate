import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Timber } from './timber.entity';

@Entity('price_snapshots')
export class PriceSnapshot {
  @PrimaryGeneratedColumn() id: number;
  @ManyToOne(() => Timber, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'timberId' })
  timber: Timber;
  @Column() timberId: number;
  @Column('decimal', { precision: 10, scale: 2 }) price: number;
  @Column() scrapedAt: Date;
  @Column({ default: true }) wasAvailable: boolean;
}
