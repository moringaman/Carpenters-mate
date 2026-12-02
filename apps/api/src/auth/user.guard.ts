import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { TokensService } from './tokens.service';
import type { RequestUser } from './current-user.decorator';

/** Requires a signed-in user (Authorization: Bearer <session token>). */
@Injectable()
export class UserGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: RequestUser }>();
    const user = req.user ?? sessionUser(req, this.tokens);
    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: 'Sign in required',
      });
    }
    req.user = user;
    return true;
  }
}

export function sessionUser(
  req: Request,
  tokens: TokensService,
): RequestUser | null {
  const auth = req.headers?.authorization;
  if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) return null;
  const claims = tokens.verifySession(auth.slice(7).trim());
  return claims ? { id: claims.sub, email: claims.email } : null;
}
