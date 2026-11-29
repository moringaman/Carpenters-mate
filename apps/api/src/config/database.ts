import type { TypeOrmModuleOptions } from '@nestjs/typeorm';

/**
 * Whether to talk TLS to Postgres.
 *
 * DATABASE_SSL=true|false wins when set. Otherwise production uses TLS, except
 * over Railway's private network (*.railway.internal), which is already
 * isolated and where the Postgres template does not need it. Local dev
 * (docker-compose) never uses TLS.
 */
export function databaseSsl(
  url = process.env.DATABASE_URL,
  env: NodeJS.ProcessEnv = process.env,
): false | { rejectUnauthorized: false } {
  const flag = env.DATABASE_SSL?.trim().toLowerCase();
  if (flag === 'true') return { rejectUnauthorized: false };
  if (flag === 'false') return false;
  if (env.NODE_ENV !== 'production') return false;
  let host = '';
  try {
    host = url ? new URL(url).hostname : '';
  } catch {
    host = '';
  }
  if (host.endsWith('.railway.internal')) return false;
  return { rejectUnauthorized: false };
}

/**
 * TypeORM creates/alters tables from the entities on startup. There are no
 * migrations yet, so this stays on by default (including on Railway for the
 * v0.1 test build). Set DB_SYNCHRONIZE=false once migrations exist.
 */
export function databaseSynchronize(env: NodeJS.ProcessEnv = process.env) {
  return env.DB_SYNCHRONIZE?.trim().toLowerCase() !== 'false';
}

export function typeOrmOptions(): TypeOrmModuleOptions {
  return {
    type: 'postgres',
    url: process.env.DATABASE_URL,
    ssl: databaseSsl(),
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    synchronize: databaseSynchronize(),
    logging: process.env.NODE_ENV !== 'production',
  };
}

/** Fail fast with a clear message instead of a crash loop deep in TypeORM. */
export function assertProductionEnv(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV !== 'production') return;
  const missing = ['DATABASE_URL', 'API_KEY'].filter((k) => !env[k]?.trim());
  if (missing.length) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}`,
    );
  }
}

/** ALLOWED_ORIGINS: '*' (default) or a comma-separated list of origins. */
export function corsOrigins(
  value = process.env.ALLOWED_ORIGINS,
): string | string[] {
  const list = (value ?? '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0 || list.includes('*')) return '*';
  return list;
}
