import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A Stripe subscription as last seen through the webhook. Stripe is the source of truth. */
@Entity('subscriptions')
export class Subscription {
  @PrimaryGeneratedColumn() id: number;
  @Index() @Column() userId: string;
  @Index({ unique: true }) @Column() stripeSubscriptionId: string;
  @Column() stripeCustomerId: string;
  /** trialing | active | past_due | canceled | unpaid | incomplete | incomplete_expired | paused */
  @Column() status: string;
  @Column({ type: 'varchar', nullable: true }) priceId: string | null;
  /** month | year */
  @Column({ type: 'varchar', nullable: true }) interval: string | null;
  @Column({ nullable: true }) currentPeriodEnd: Date;
  @Column({ nullable: true }) trialEnd: Date;
  @Column({ default: false }) cancelAtPeriodEnd: boolean;
  @UpdateDateColumn() updatedAt: Date;
}
