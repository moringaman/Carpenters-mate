import { createPublicKey, verify } from 'crypto';
import { OFFLINE_GRACE, TokensService } from './tokens.service';

describe('TokensService', () => {
  const tokens = new TokensService();

  it('round-trips a session', () => {
    const t = tokens.signSession({ id: 'u1', email: 'a@b.co' });
    expect(tokens.verifySession(t)).toMatchObject({
      sub: 'u1',
      email: 'a@b.co',
    });
  });

  it('rejects an expired session', () => {
    const t = tokens.signSession({ id: 'u1', email: 'a@b.co' });
    const spy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.now() + 61 * 24 * 3600 * 1000);
    expect(tokens.verifySession(t)).toBeNull();
    spy.mockRestore();
  });

  it('rejects tokens signed with another secret, and junk', () => {
    const t = tokens.signSession({ id: 'u1', email: 'a@b.co' });
    process.env.JWT_SECRET = 'another';
    expect(tokens.verifySession(t)).toBeNull();
    delete process.env.JWT_SECRET;
    expect(tokens.verifySession('nope')).toBeNull();
    expect(tokens.verifySession('a.b.c')).toBeNull();
  });

  it('signs entitlements the app can check with the public key alone', () => {
    const { token, expiresAt } = tokens.signEntitlement({
      sub: 'u1',
      plan: 'pro',
      status: 'active',
      periodEnd: null,
    });
    const [h, b, s] = token.split('.');
    const key = createPublicKey(tokens.entitlementPublicKey());
    expect(
      verify(null, Buffer.from(`${h}.${b}`), key, Buffer.from(s, 'base64url')),
    ).toBe(true);
    const claims = JSON.parse(Buffer.from(b, 'base64url').toString()) as {
      plan: string;
      exp: number;
      iat: number;
    };
    expect(claims.plan).toBe('pro');
    expect(claims.exp - claims.iat).toBe(OFFLINE_GRACE);
    expect(new Date(expiresAt).getTime()).toBe(claims.exp * 1000);
  });
});
