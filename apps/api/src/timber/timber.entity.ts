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
      from: (value: string | null) => (value === null ? null : parseFloat(value)),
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

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
