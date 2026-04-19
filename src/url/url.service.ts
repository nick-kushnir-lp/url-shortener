import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { nanoid } from 'nanoid';
import { ShortUrl } from './url.entity';
import { ShortenUrlDto } from './dto/shorten-url.dto';
import { Click } from '../analytics/click.entity';
import { User, PLAN_LIMITS, Plan } from '../user/user.entity';

@Injectable()
export class UrlService {
  constructor(
    @InjectRepository(ShortUrl)
    private readonly urlRepo: Repository<ShortUrl>,
    @InjectRepository(Click)
    private readonly clickRepo: Repository<Click>,
    private readonly configService: ConfigService,
  ) {}

  async shorten(dto: ShortenUrlDto, user: User): Promise<{ shortUrl: string; shortCode: string }> {
    await this.checkQuota(user);

    const shortCode = dto.customCode
      ? await this.resolveCustomCode(dto.customCode, user)
      : await this.generateUniqueCode();

    const url = this.urlRepo.create({
      shortCode,
      originalUrl: dto.originalUrl,
      userId: user.id,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });

    await this.urlRepo.save(url);

    const baseUrl = this.configService.get<string>('BASE_URL') ?? 'http://localhost:3000';

    return {
      shortCode,
      shortUrl: `${baseUrl}/${shortCode}`,
    };
  }

  async findByCode(shortCode: string): Promise<ShortUrl> {
    const url = await this.urlRepo.findOneBy({ shortCode });

    if (!url) {
      throw new NotFoundException('Short URL not found');
    }

    if (url.expiresAt && url.expiresAt < new Date()) {
      throw new NotFoundException('Short URL has expired');
    }

    return url;
  }

  async getStats(shortCode: string, user: User): Promise<{
    shortCode: string;
    originalUrl: string;
    totalClicks: number;
    clicks: Click[];
  }> {
    const url = await this.urlRepo.findOneBy({ shortCode });

    if (!url) {
      throw new NotFoundException('Short URL not found');
    }

    if (url.userId !== user.id) {
      throw new ForbiddenException('You can only view stats for your own URLs');
    }

    if (user.plan !== Plan.PRO) {
      throw new ForbiddenException('Analytics are available for PRO users only');
    }

    const clicks = await this.clickRepo.find({
      where: { shortUrlId: url.id },
      order: { clickedAt: 'DESC' },
    });

    return {
      shortCode: url.shortCode,
      originalUrl: url.originalUrl,
      totalClicks: clicks.length,
      clicks,
    };
  }

  trackClick(shortUrlId: string, ip: string | null, userAgent: string | null): void {
    // async — не блокируем redirect
    setImmediate(() => {
      void this.clickRepo.save(
        this.clickRepo.create({ shortUrlId, ip, userAgent }),
      );
    });
  }

  private async checkQuota(user: User): Promise<void> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const used = await this.urlRepo
      .createQueryBuilder('url')
      .where('url.userId = :userId', { userId: user.id })
      .andWhere('url.createdAt >= :startOfMonth', { startOfMonth })
      .getCount();

    const limit = PLAN_LIMITS[user.plan];
    if (used >= limit) {
      throw new ForbiddenException(
        `Monthly quota exceeded. Your ${user.plan} plan allows ${limit} URLs per month`,
      );
    }
  }

  private async generateUniqueCode(): Promise<string> {
    let code: string;
    let exists: ShortUrl | null;

    do {
      code = nanoid(6);
      exists = await this.urlRepo.findOneBy({ shortCode: code });
    } while (exists);

    return code;
  }

  private async resolveCustomCode(code: string, user: User): Promise<string> {
    if (user.plan !== Plan.PRO) {
      throw new ForbiddenException('Custom short codes are available for PRO users only');
    }

    const exists = await this.urlRepo.findOneBy({ shortCode: code });
    if (exists) {
      throw new ForbiddenException(`Short code "${code}" is already taken`);
    }

    return code;
  }
}
