import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** A one-time sign-in link. Only the SHA-256 of the token is stored. */
@Entity('magic_links')
export class MagicLink {
  @PrimaryGeneratedColumn() id: number;
  @Index({ unique: true }) @Column() tokenHash: string;
  @Column() email: string;
  @Column() expiresAt: Date;
  @Column({ nullable: true }) usedAt: Date;
}
