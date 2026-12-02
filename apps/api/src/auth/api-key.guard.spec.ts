import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiKeyGuard } from './api-key.guard';
import { TokensService } from './tokens.service';

function mockContext(
  headers: Record<string, string>,
  path: string,
  isPublic = false,
) {
  const req: Record<string, unknown> = { headers, path };
  const ctx = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => (isPublic ? publicHandler : plainHandler),
    getClass: () => class {},
  } as unknown as ExecutionContext;
  return { ctx, req };
}
function publicHandler() {}
function plainHandler() {}
Reflect.defineMetadata('isPublic', true, publicHandler);

describe('ApiKeyGuard', () => {
  const tokens = new TokensService();
  let guard: ApiKeyGuard;

  beforeEach(() => {
    guard = new ApiKeyGuard(new Reflector(), tokens);
    process.env.API_KEY = 'test-secret-key';
  });

  it('allows request with valid API key', () => {
    const { ctx } = mockContext(
      { 'x-api-key': 'test-secret-key' },
      '/api/timber',
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('throws 401 when API key is missing', () => {
    const { ctx } = mockContext({}, '/api/timber');
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('throws 401 when API key is wrong', () => {
    const { ctx } = mockContext({ 'x-api-key': 'wrong-key' }, '/api/timber');
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('does not let an empty key through when API_KEY is unset', () => {
    delete process.env.API_KEY;
    const { ctx } = mockContext({ 'x-api-key': '' }, '/api/timber');
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });

  it('bypasses auth for health endpoints', () => {
    const { ctx } = mockContext({}, '/api/health/scrape');
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('bypasses auth for routes marked @Public()', () => {
    const { ctx } = mockContext({}, '/auth/magic-link', true);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('accepts a signed-in user instead of the API key, and sets req.user', () => {
    const token = tokens.signSession({ id: 'u1', email: 'a@b.co' });
    const { ctx, req } = mockContext(
      { authorization: `Bearer ${token}` },
      '/pricing',
    );
    expect(guard.canActivate(ctx)).toBe(true);
    expect(req.user).toEqual({ id: 'u1', email: 'a@b.co' });
  });

  it('rejects a forged session token', () => {
    const token = tokens.signSession({ id: 'u1', email: 'a@b.co' });
    const [h, , s] = token.split('.');
    const body = Buffer.from(
      JSON.stringify({ sub: 'admin', email: 'x', typ: 'session', exp: 9e9 }),
    ).toString('base64url');
    const { ctx } = mockContext(
      { authorization: `Bearer ${h}.${body}.${s}` },
      '/pricing',
    );
    expect(() => guard.canActivate(ctx)).toThrow(UnauthorizedException);
  });
});
