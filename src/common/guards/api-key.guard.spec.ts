import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ApiKeyGuard } from './api-key.guard';
import { UserService } from '../../user/user.service';
import { User, Plan } from '../../user/user.entity';

const mockUserService = () => ({
  findByApiKey: jest.fn(),
});

const makeUser = (): User => ({
  id: 'user-uuid',
  email: 'test@example.com',
  apiKey: 'usr_validkey',
  plan: Plan.FREE,
  createdAt: new Date(),
  urls: [],
});

const makeContext = (apiKey: string | undefined): ExecutionContext => {
  const request: Record<string, unknown> = {
    headers: apiKey ? { 'x-api-key': apiKey } : {},
  };

  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
};

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;
  let userService: ReturnType<typeof mockUserService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApiKeyGuard,
        { provide: UserService, useFactory: mockUserService },
      ],
    }).compile();

    guard = module.get(ApiKeyGuard);
    userService = module.get(UserService);
  });

  it('should throw UnauthorizedException when x-api-key header is missing', async () => {
    const ctx = makeContext(undefined);

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    expect(userService.findByApiKey).not.toHaveBeenCalled();
  });

  it('should throw UnauthorizedException when apiKey is invalid', async () => {
    userService.findByApiKey.mockResolvedValue(null);
    const ctx = makeContext('usr_invalidkey');

    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('should return true and attach user to request when apiKey is valid', async () => {
    const user = makeUser();
    userService.findByApiKey.mockResolvedValue(user);

    const request: Record<string, unknown> = {
      headers: { 'x-api-key': 'usr_validkey' },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    const result = await guard.canActivate(ctx);

    expect(result).toBe(true);
    expect(request.user).toEqual(user);
    expect(userService.findByApiKey).toHaveBeenCalledWith('usr_validkey');
  });
});
