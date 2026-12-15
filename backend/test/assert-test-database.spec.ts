import { spawnSync } from 'node:child_process';

const testEnv = {
  NODE_ENV: 'test',
  ALLOW_TEST_DB_RESET: 'true',
  DB_DATABASE: 'veille_test_ci',
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  DB_USERNAME: 'test',
  DB_PASSWORD: 'test',
  JWT_SECRET: 'x'.repeat(32),
};

function checkDatabase(env: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ['test/assert-test-database.ts'], {
    env,
    encoding: 'utf8',
  });
}

describe('Protection de la base de test', () => {
  it('accepte une base de test explicitement autorisée sans connexion', () => {
    expect(checkDatabase(testEnv).status).toBe(0);
  });

  it.each([
    { NODE_ENV: 'production' },
    { NODE_ENV: undefined },
    { ALLOW_TEST_DB_RESET: 'false' },
    { ALLOW_TEST_DB_RESET: undefined },
    { DB_DATABASE: undefined },
    { DB_DATABASE: 'veille_dev' },
    { DB_DATABASE: 'veille_re7' },
    { DB_DATABASE: 'veille_prod' },
    { DB_DATABASE: 'prod_veille_test_ci' },
    { DB_HOST: undefined },
    { DB_PORT: undefined },
    { DB_USERNAME: undefined },
    { DB_PASSWORD: undefined },
    { DB_HOST: '   ' },
    { DB_PASSWORD: '' },
    { JWT_SECRET: undefined },
    { JWT_SECRET: 'x'.repeat(31) },
  ])('refuse %o avant toute connexion', (overrides) => {
    const result = checkDatabase({ ...testEnv, ...overrides });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Tests PostgreSQL refusés');
  });
});
