import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nanoid } from 'nanoid';
import { Plan, PLAN_LIMITS, User } from './user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { ShortUrl } from '../url/url.entity';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(ShortUrl)
    private readonly urlRepo: Repository<ShortUrl>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const existing = await this.userRepo.findOneBy({ email: dto.email });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const user = this.userRepo.create({
      email: dto.email,
      plan: dto.plan ?? Plan.FREE,
      apiKey: `usr_${nanoid(20)}`,
    });

    return this.userRepo.save(user);
  }

  async findByApiKey(apiKey: string): Promise<User | null> {
    return this.userRepo.findOneBy({ apiKey });
  }

  async getUsage(user: User): Promise<{
    plan: Plan;
    used: number;
    limit: number;
    remaining: number;
  }> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const used = await this.urlRepo
      .createQueryBuilder('url')
      .where('url.userId = :userId', { userId: user.id })
      .andWhere('url.createdAt >= :startOfMonth', { startOfMonth })
      .getCount();

    const limit = PLAN_LIMITS[user.plan];

    return {
      plan: user.plan,
      used,
      limit,
      remaining: Math.max(0, limit - used),
    };
  }
}
