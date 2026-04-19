import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UrlService } from './url.service';
import { ShortUrl } from './url.entity';
import { Click } from '../analytics/click.entity';
import { User, Plan } from '../user/user.entity';

const mockUrlRepo = () => ({
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  createQueryBuilder: jest.fn(),
});

const mockClickRepo = () => ({
  find: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

const mockConfigService = () => ({
  get: jest.fn().mockReturnValue('http://localhost:3000'),
});

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: 'user-uuid',
  email: 'test@example.com',
  apiKey: 'usr_testkey',
  plan: Plan.FREE,
  createdAt: new Date(),
  urls: [],
  ...overrides,
});

const makeUrl = (overrides: Partial<ShortUrl> = {}): ShortUrl => ({
  id: 'url-uuid',
  shortCode: 'abc123',
  originalUrl: 'https://example.com',
  userId: 'user-uuid',
  expiresAt: null,
  createdAt: new Date(),
  user: makeUser(),
  clicks: [],
  ...overrides,
});

const makeQb = (count: number) => ({
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getCount: jest.fn().mockResolvedValue(count),
});

describe('UrlService', () => {
  let service: UrlService;
  let urlRepo: ReturnType<typeof mockUrlRepo>;
  let clickRepo: ReturnType<typeof mockClickRepo>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UrlService,
        { provide: getRepositoryToken(ShortUrl), useFactory: mockUrlRepo },
        { provide: getRepositoryToken(Click), useFactory: mockClickRepo },
        { provide: ConfigService, useFactory: mockConfigService },
      ],
    }).compile();

    service = module.get(UrlService);
    urlRepo = module.get(getRepositoryToken(ShortUrl));
    clickRepo = module.get(getRepositoryToken(Click));
  });

  describe('shorten', () => {
    it('should create a short URL and return shortUrl string', async () => {
      const user = makeUser();
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(0));
      urlRepo.findOneBy.mockResolvedValue(null); // code not taken
      const created = makeUrl();
      urlRepo.create.mockReturnValue(created);
      urlRepo.save.mockResolvedValue(created);

      const result = await service.shorten(
        { originalUrl: 'https://example.com' },
        user,
      );

      expect(result.shortUrl).toMatch(/^http:\/\/localhost:3000\//);
      expect(result.shortCode).toBeDefined();
    });

    it('should throw ForbiddenException when FREE quota exceeded', async () => {
      const user = makeUser({ plan: Plan.FREE });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(10));

      await expect(
        service.shorten({ originalUrl: 'https://example.com' }, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when PRO quota exceeded', async () => {
      const user = makeUser({ plan: Plan.PRO });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(100));

      await expect(
        service.shorten({ originalUrl: 'https://example.com' }, user),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow custom code for PRO users', async () => {
      const user = makeUser({ plan: Plan.PRO });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(0));
      urlRepo.findOneBy.mockResolvedValue(null);
      const created = makeUrl({ shortCode: 'my-link' });
      urlRepo.create.mockReturnValue(created);
      urlRepo.save.mockResolvedValue(created);

      const result = await service.shorten(
        { originalUrl: 'https://example.com', customCode: 'my-link' },
        user,
      );

      expect(result.shortCode).toBe('my-link');
    });

    it('should throw ForbiddenException for custom code on FREE plan', async () => {
      const user = makeUser({ plan: Plan.FREE });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(0));

      await expect(
        service.shorten(
          { originalUrl: 'https://example.com', customCode: 'my-link' },
          user,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if custom code is already taken', async () => {
      const user = makeUser({ plan: Plan.PRO });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(0));
      urlRepo.findOneBy.mockResolvedValue(makeUrl());

      await expect(
        service.shorten(
          { originalUrl: 'https://example.com', customCode: 'abc123' },
          user,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findByCode', () => {
    it('should return the URL when shortCode exists', async () => {
      const url = makeUrl();
      urlRepo.findOneBy.mockResolvedValue(url);

      const result = await service.findByCode('abc123');

      expect(result).toEqual(url);
    });

    it('should throw NotFoundException when shortCode does not exist', async () => {
      urlRepo.findOneBy.mockResolvedValue(null);

      await expect(service.findByCode('missing')).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when URL is expired', async () => {
      const expired = makeUrl({ expiresAt: new Date('2020-01-01') });
      urlRepo.findOneBy.mockResolvedValue(expired);

      await expect(service.findByCode('abc123')).rejects.toThrow(NotFoundException);
    });

    it('should return URL when expiresAt is in the future', async () => {
      const future = new Date();
      future.setFullYear(future.getFullYear() + 1);
      const url = makeUrl({ expiresAt: future });
      urlRepo.findOneBy.mockResolvedValue(url);

      const result = await service.findByCode('abc123');

      expect(result).toEqual(url);
    });
  });

  describe('getStats', () => {
    it('should return stats for PRO user who owns the URL', async () => {
      const user = makeUser({ plan: Plan.PRO });
      const url = makeUrl({ userId: user.id });
      urlRepo.findOneBy.mockResolvedValue(url);
      clickRepo.find.mockResolvedValue([]);

      const result = await service.getStats('abc123', user);

      expect(result.totalClicks).toBe(0);
      expect(result.shortCode).toBe('abc123');
    });

    it('should throw NotFoundException when URL not found', async () => {
      urlRepo.findOneBy.mockResolvedValue(null);

      await expect(
        service.getStats('missing', makeUser({ plan: Plan.PRO })),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when user does not own the URL', async () => {
      const user = makeUser({ id: 'other-uuid', plan: Plan.PRO });
      const url = makeUrl({ userId: 'owner-uuid' });
      urlRepo.findOneBy.mockResolvedValue(url);

      await expect(service.getStats('abc123', user)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should throw ForbiddenException for FREE users', async () => {
      const user = makeUser({ plan: Plan.FREE });
      const url = makeUrl({ userId: user.id });
      urlRepo.findOneBy.mockResolvedValue(url);

      await expect(service.getStats('abc123', user)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('trackClick', () => {
    it('should save a click record asynchronously', (done) => {
      const click = { shortUrlId: 'url-uuid', ip: '127.0.0.1', userAgent: 'Mozilla' };
      clickRepo.create.mockReturnValue(click);
      clickRepo.save.mockResolvedValue(click);

      service.trackClick('url-uuid', '127.0.0.1', 'Mozilla');

      setImmediate(() => {
        expect(clickRepo.create).toHaveBeenCalledWith({
          shortUrlId: 'url-uuid',
          ip: '127.0.0.1',
          userAgent: 'Mozilla',
        });
        done();
      });
    });
  });
});
