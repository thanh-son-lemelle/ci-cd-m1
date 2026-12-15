const { NODE_ENV, ALLOW_TEST_DB_RESET, DB_DATABASE, JWT_SECRET } = process.env;

if (
  NODE_ENV !== 'test' ||
  ALLOW_TEST_DB_RESET !== 'true' ||
  !DB_DATABASE?.startsWith('veille_test_')
) {
  throw new Error(
    'Tests PostgreSQL refusés. Définir NODE_ENV=test, ALLOW_TEST_DB_RESET=true et DB_DATABASE=veille_test_<nom>.',
  );
}

for (const key of ['DB_HOST', 'DB_PORT', 'DB_USERNAME', 'DB_PASSWORD']) {
  if (!process.env[key]?.trim()) {
    throw new Error(`Tests PostgreSQL refusés. Définir ${key} pour les tests.`);
  }
}

if (!JWT_SECRET || JWT_SECRET.trim().length < 32) {
  throw new Error(
    'Tests PostgreSQL refusés. Définir un JWT_SECRET de test de 32 caractères minimum.',
  );
}
