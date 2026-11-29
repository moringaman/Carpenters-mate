import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { TimberCategory } from '@carpenters-mate/shared-types';

export { TimberCategory };

@Entity('timber')
@Index(['category', 'type', 'size'])
export class Timber {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({
    type: 'varchar',
    length: 50,
  })
  category: TimberCategory;

  @Column({
    type: 'varchar',
    length: 255,
  })
  type: string;

  @Column({
    type: 'varchar',
    length: 100,
  })
  size: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    // Postgres returns DECIMAL as a string; the API's contract is a number.
    transformer: {
      to: (value: number) => value,
      from: (value: string | null) =>
        value === null ? null : parseFloat(value),
    },
  })
  price: number;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  priceUnit: string;

  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  productUrl: string;

  @Column({
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  quickCode: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  description: string;

  @Column({
    type: 'boolean',
    default: true,
  })
  isAvailable: boolean;

  /** 'solid' (a PAR length) or 'sheet'. Null for old rows without sizes. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  kind: 'solid' | 'sheet' | null;

  /** Finished thickness (solid) or sheet thickness, mm. */
  @Column({ type: 'double precision', nullable: true })
  thicknessMm: number | null;

  /** Finished width (solid) or sheet width, mm. */
  @Column({ type: 'double precision', nullable: true })
  widthMm: number | null;

  /** Stock length (solid) or sheet length, mm. */
  @Column({ type: 'double precision', nullable: true })
  lengthMm: number | null;

  /** Where the price came from: 'savoy' (scraped) or 'stub' (sample seed data). */
  @Column({ type: 'varchar', length: 20, default: 'stub' })
  source: string;

  /** When the price was fetched from the supplier. */
  @Column({ nullable: true })
  fetchedAt?: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
