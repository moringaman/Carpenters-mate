import {
  assertProductionEnv,
  corsOrigins,
  databaseSsl,
  databaseSynchronize,
} from './database';

describe('databaseSsl', () => {
  const internal = 'postgresql://u:p@postgres.railway.internal:5432/railway';
  const proxy = 'postgresql://u:p@monorail.proxy.rlwy.net:12345/railway';

  it('is off in development', () => {
    expect(databaseSsl(proxy, { NODE_ENV: 'development' })).toBe(false);
  });
  it('is off on the Railway private network in production', () => {
    expect(databaseSsl(internal, { NODE_ENV: 'production' })).toBe(false);
  });
  it('is on for other hosts in production', () => {
    expect(databaseSsl(proxy, { NODE_ENV: 'production' })).toEqual({
      rejectUnauthorized: false,
    });
  });
  it('honours DATABASE_SSL', () => {
    expect(
      databaseSsl(internal, { NODE_ENV: 'production', DATABASE_SSL: 'true' }),
    ).toEqual({ rejectUnauthorized: false });
    expect(
      databaseSsl(proxy, { NODE_ENV: 'production', DATABASE_SSL: 'false' }),
    ).toBe(false);
  });
});

describe('databaseSynchronize', () => {
  it('defaults to on and can be turned off', () => {
    expect(databaseSynchronize({})).toBe(true);
    expect(databaseSynchronize({ DB_SYNCHRONIZE: 'false' })).toBe(false);
  });
});

describe('assertProductionEnv', () => {
  it('requires DATABASE_URL and API_KEY in production', () => {
    expect(() => assertProductionEnv({ NODE_ENV: 'production' })).toThrow(
      'DATABASE_URL, API_KEY',
    );
    expect(() =>
      assertProductionEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'x',
        API_KEY: 'y',
      }),
    ).not.toThrow();
    expect(() => assertProductionEnv({})).not.toThrow();
  });
});

describe('corsOrigins', () => {
  it('parses a comma-separated list', () => {
    expect(corsOrigins(undefined)).toBe('*');
    expect(corsOrigins('https://a.com, https://b.com')).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });
});
