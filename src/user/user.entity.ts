import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { ShortUrl } from '../url/url.entity';

export enum Plan {
  FREE = 'FREE',
  PRO = 'PRO',
}

export const PLAN_LIMITS: Record<Plan, number> = {
  [Plan.FREE]: 10,
  [Plan.PRO]: 100,
};

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Index()
  @Column({ unique: true })
  apiKey!: string;

  @Column({ type: 'text', enum: Plan, default: Plan.FREE })
  plan!: Plan;

  @CreateDateColumn()
  createdAt!: Date;

  @OneToMany(() => ShortUrl, (url) => url.user)
  urls!: ShortUrl[];
}
