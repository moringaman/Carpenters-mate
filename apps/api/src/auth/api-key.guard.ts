import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC } from './public.decorator';
import { TokensService } from './tokens.service';
import { sessionUser } from './user.guard';
import type { RequestUser } from './current-user.decorator';

/**
 * Global guard. A request passes with any of:
 *  - a route marked @Public() (or /health),
 *  - the shared x-api-key (the current mobile build and scripts),
 *  - a signed-in user's Bearer session token (the web app, which cannot hold
 *    the shared key, and later the app).
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokensService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: RequestUser }>();
    if (/^\/(api\/)?health(\/|$)/.test(request.path ?? '')) return true;
    const apiKey = request.headers['x-api-key'];
    if (apiKey && process.env.API_KEY && apiKey === process.env.API_KEY) {
      return true;
    }
    const user = sessionUser(request, this.tokens);
    if (user) {
      request.user = user;
      return true;
    }
    throw new UnauthorizedException({
      statusCode: 401,
      message: 'API key required',
    });
  }
}
