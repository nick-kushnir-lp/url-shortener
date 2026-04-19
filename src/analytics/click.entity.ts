import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ShortUrl } from '../url/url.entity';

@Entity('clicks')
export class Click {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column()
  shortUrlId!: string;

  @Column({ nullable: true, type: 'text' })
  ip!: string | null;

  @Column({ nullable: true, type: 'text' })
  userAgent!: string | null;

  @CreateDateColumn()
  clickedAt!: Date;

  @ManyToOne(() => ShortUrl, (url) => url.clicks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shortUrlId' })
  shortUrl!: ShortUrl;
}
