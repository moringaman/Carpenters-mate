import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  createHmac,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  KeyObject,
  sign,
  timingSafeEqual,
} from 'crypto';

export interface SessionClaims {
  sub: string;
  email: string;
  typ: 'session';
  iat: number;
  exp: number;
}

export interface EntitlementClaims {
  sub: string;
  plan: 'pro' | 'free';
  status: string | null;
  periodEnd: number | null;
  iat: number;
  exp: number;
}

const DAY = 24 * 60 * 60;
/** How long a signed-in session lasts before the user needs a new magic link. */
export const SESSION_TTL = 60 * DAY;
/** How long the app may keep working offline on its last entitlement. */
export const OFFLINE_GRACE = 30 * DAY;

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

/**
 * Two kinds of token, both JWTs:
 *  - session: HS256 with JWT_SECRET. Only the API reads it.
 *  - entitlement: EdDSA (Ed25519) with ENTITLEMENT_PRIVATE_KEY, so the app can
 *    check it offline with the public key (GET /auth/entitlement-key) and
 *    cannot mint its own.
 */
@Injectable()
export class TokensService {
  private readonly log = new Logger(TokensService.name);
  private devKey?: KeyObject;

  private secret(): string {
    const s = process.env.JWT_SECRET?.trim();
    if (s) return s;
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Sign-in is not configured');
    }
    return 'dev-only-jwt-secret';
  }

  private privateKey(): KeyObject {
    const pem = process.env.ENTITLEMENT_PRIVATE_KEY?.trim();
    if (pem) return createPrivateKey(pem.replace(/\\n/g, '\n'));
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException('Entitlements are not configured');
    }
    if (!this.devKey) {
      this.log.warn(
        'ENTITLEMENT_PRIVATE_KEY is not set: using a throwaway key until restart.',
      );
      this.devKey = generateKeyPairSync('ed25519').privateKey;
    }
    return this.devKey;
  }

  /** PEM public key the app uses to check entitlement tokens offline. */
  entitlementPublicKey(): string {
    return createPublicKey(this.privateKey())
      .export({ type: 'spki', format: 'pem' })
      .toString();
  }

  signSession(user: { id: string; email: string }): string {
    const iat = now();
    const claims: SessionClaims = {
      sub: user.id,
      email: user.email,
      typ: 'session',
      iat,
      exp: iat + SESSION_TTL,
    };
    const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = b64url(JSON.stringify(claims));
    const sig = createHmac('sha256', this.secret())
      .update(`${head}.${body}`)
      .digest('base64url');
    return `${head}.${body}.${sig}`;
  }

  /** The session's claims, or null when the token is malformed, forged or expired. */
  verifySession(token: string): SessionClaims | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [head, body, sig] = parts;
    let header: { alg?: string };
    let claims: SessionClaims;
    try {
      header = JSON.parse(Buffer.from(head, 'base64url').toString()) as {
        alg?: string;
      };
      claims = JSON.parse(
        Buffer.from(body, 'base64url').toString(),
      ) as SessionClaims;
    } catch {
      return null;
    }
    if (header.alg !== 'HS256') return null;
    const want = createHmac('sha256', this.secret())
      .update(`${head}.${body}`)
      .digest();
    const got = Buffer.from(sig, 'base64url');
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    if (claims.typ !== 'session' || typeof claims.sub !== 'string') return null;
    if (!(claims.exp > now())) return null;
    return claims;
  }

  signEntitlement(c: Omit<EntitlementClaims, 'iat' | 'exp'>): {
    token: string;
    expiresAt: string;
  } {
    const iat = now();
    const claims: EntitlementClaims = { ...c, iat, exp: iat + OFFLINE_GRACE };
    const head = b64url(JSON.stringify({ alg: 'EdDSA', typ: 'JWT' }));
    const body = b64url(JSON.stringify(claims));
    const sig = sign(null, Buffer.from(`${head}.${body}`), this.privateKey());
    return {
      token: `${head}.${body}.${b64url(sig)}`,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }
}
