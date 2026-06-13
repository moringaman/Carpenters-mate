import { ApiKeyGuard } from './api-key.guard';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';

function mockContext(headers: Record<string, string>, path: string) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers, path }),
    }),
  } as unknown as ExecutionContext;
}

describe('ApiKeyGuard', () => {
  let guard: ApiKeyGuard;

  beforeEach(() => {
    guard = new ApiKeyGuard();
    process.env.API_KEY = 'test-secret-key';
  });

  it('allows request with valid API key', () => {
    const ctx = mockContext({ 'x-api-key': 'test-secret-key' }, '/api/timber');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws 401 when API key is missing', () => {
    const ctx = mockContext({}, '/api/timber');
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws 401 when API key is wrong', () => {
    const ctx = mockContext({ 'x-api-key': 'wrong-key' }, '/api/timber');
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('bypasses auth for health endpoints', () => {
    const ctx = mockContext({}, '/api/health/scrape');
    expect(guard.canActivate(ctx)).toBe(true);
  });
});
