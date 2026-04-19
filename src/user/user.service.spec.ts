import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException } from '@nestjs/common';
import { UserService } from './user.service';
import { User, Plan, PLAN_LIMITS } from './user.entity';
import { ShortUrl } from '../url/url.entity';

const mockUserRepo = () => ({
  findOneBy: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
});

const mockUrlRepo = () => ({
  createQueryBuilder: jest.fn(),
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

describe('UserService', () => {
  let service: UserService;
  let userRepo: ReturnType<typeof mockUserRepo>;
  let urlRepo: ReturnType<typeof mockUrlRepo>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        { provide: getRepositoryToken(User), useFactory: mockUserRepo },
        { provide: getRepositoryToken(ShortUrl), useFactory: mockUrlRepo },
      ],
    }).compile();

    service = module.get(UserService);
    userRepo = module.get(getRepositoryToken(User));
    urlRepo = module.get(getRepositoryToken(ShortUrl));
  });

  describe('create', () => {
    it('should create a user with a generated apiKey', async () => {
      userRepo.findOneBy.mockResolvedValue(null);
      const created = makeUser();
      userRepo.create.mockReturnValue(created);
      userRepo.save.mockResolvedValue(created);

      const result = await service.create({ email: 'test@example.com' });

      expect(userRepo.findOneBy).toHaveBeenCalledWith({ email: 'test@example.com' });
      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'test@example.com',
          plan: Plan.FREE,
          apiKey: expect.stringMatching(/^usr_/),
        }),
      );
      expect(result).toEqual(created);
    });

    it('should assign PRO plan when specified', async () => {
      userRepo.findOneBy.mockResolvedValue(null);
      const created = makeUser({ plan: Plan.PRO });
      userRepo.create.mockReturnValue(created);
      userRepo.save.mockResolvedValue(created);

      await service.create({ email: 'pro@example.com', plan: Plan.PRO });

      expect(userRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ plan: Plan.PRO }),
      );
    });

    it('should throw ConflictException if email already exists', async () => {
      userRepo.findOneBy.mockResolvedValue(makeUser());

      await expect(service.create({ email: 'test@example.com' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('findByApiKey', () => {
    it('should return user when apiKey matches', async () => {
      const user = makeUser();
      userRepo.findOneBy.mockResolvedValue(user);

      const result = await service.findByApiKey('usr_testkey');

      expect(result).toEqual(user);
    });

    it('should return null when apiKey not found', async () => {
      userRepo.findOneBy.mockResolvedValue(null);

      const result = await service.findByApiKey('usr_invalid');

      expect(result).toBeNull();
    });
  });

  describe('getUsage', () => {
    const makeQb = (count: number) => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(count),
    });

    it('should return correct usage for FREE user', async () => {
      const user = makeUser({ plan: Plan.FREE });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(3));

      const result = await service.getUsage(user);

      expect(result).toEqual({
        plan: Plan.FREE,
        used: 3,
        limit: PLAN_LIMITS[Plan.FREE],
        remaining: PLAN_LIMITS[Plan.FREE] - 3,
      });
    });

    it('should return correct usage for PRO user', async () => {
      const user = makeUser({ plan: Plan.PRO });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(50));

      const result = await service.getUsage(user);

      expect(result).toEqual({
        plan: Plan.PRO,
        used: 50,
        limit: PLAN_LIMITS[Plan.PRO],
        remaining: PLAN_LIMITS[Plan.PRO] - 50,
      });
    });

    it('should return 0 remaining when quota is exceeded', async () => {
      const user = makeUser({ plan: Plan.FREE });
      urlRepo.createQueryBuilder.mockReturnValue(makeQb(15));

      const result = await service.getUsage(user);

      expect(result.remaining).toBe(0);
    });
  });
});
