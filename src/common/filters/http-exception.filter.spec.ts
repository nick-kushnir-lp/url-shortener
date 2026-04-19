import { HttpException, HttpStatus } from '@nestjs/common';
import { ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

const makeHost = (url: string): { host: ArgumentsHost; json: jest.Mock } => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });

  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ url }),
    }),
  } as unknown as ArgumentsHost;

  return { host, json };
};

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
  });

  it('should handle HttpException with string message', () => {
    const { host, json } = makeHost('/test');
    const exception = new HttpException('Not found', HttpStatus.NOT_FOUND);

    filter.catch(exception, host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        message: 'Not found',
      }),
    );
  });

  it('should handle HttpException with array message (validation errors)', () => {
    const { host, json } = makeHost('/test');
    const exception = new HttpException(
      { message: ['email must be valid', 'plan must be FREE or PRO'] },
      HttpStatus.BAD_REQUEST,
    );

    filter.catch(exception, host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: 'email must be valid, plan must be FREE or PRO',
      }),
    );
  });

  it('should handle unknown errors as 500', () => {
    const { host, json } = makeHost('/test');
    const exception = new Error('Something exploded');

    filter.catch(exception, host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'Internal server error',
      }),
    );
  });

  it('should include path and timestamp in response', () => {
    const { host, json } = makeHost('/user/usage');
    const exception = new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);

    filter.catch(exception, host);

    const response = json.mock.calls[0][0] as Record<string, unknown>;
    expect(response.path).toBe('/user/usage');
    expect(response.timestamp).toBeDefined();
  });
});
