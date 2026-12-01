import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id: string;
  /** Lower-cased. */
  @Column({ unique: true }) email: string;
  @Column({ type: 'varchar', nullable: true, unique: true })
  stripeCustomerId: string | null;
  @CreateDateColumn() createdAt: Date;
  @Column({ nullable: true }) lastSignInAt: Date;
}
