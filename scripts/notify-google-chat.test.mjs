import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReport } from './google-chat-report.mjs';
import { notify } from './notify-google-chat.mjs';

const success = { result: 'success' };
const failure = { result: 'failure' };
const skipped = { result: 'skipped' };
const manifest = { ...success, outputs: { manifest_url: 'https://example.test/artifacts/42' } };
const main = { 'docker-api': success, 'docker-web': success, digests: manifest, version: skipped };
const tag = { 'docker-api': skipped, 'docker-web': skipped, digests: skipped, version: manifest };

function env(jobs, overrides = {}) {
  return {
    CI_ENVIRONMENT: 'main',
    CI_COMMIT: 'abc1234',
    CI_COMMIT_TITLE: 'CI \u00b7 Publier les rapports',
    CI_COMMIT_AUTHOR: 'Camille Martin',
    CI_COMMIT_BODY: 'API \u2014 Couverture\nWeb \u00b7 Tests',
    CI_RUN_URL: 'https://example.test/runs/7',
    CI_STATUS: 'success',
    CI_RESULTS: JSON.stringify({ backend: success, frontend: success, ...jobs }),
    GOOGLE_CHAT_WEBHOOK: 'https://chat.googleapis.com/v1/spaces/fake/messages?token=fictif',
    ...overrides,
  };
}

for (const [ref, jobs, title, last] of [
  ['main', main, 'main', 'Manifeste des images'],
  ['v1.2.3', tag, 'tag v1.2.3', 'Version GHCR'],
]) {
  test(`${ref} ignore les étapes non applicables et lie le manifeste`, () => {
    const report = buildReport(env(jobs, { CI_ENVIRONMENT: ref }));
    assert.equal(report.failed, false);
    assert.equal(
      report.text,
      [
        `*CI/CD - ${title} - SUCCÈS*`,
        'Commit `abc1234`',
        'Titre - CI - Publier les rapports',
        'Auteur - Camille Martin',
        'Description - API - Couverture',
        'Web - Tests',
        `Dernière étape réussie - ${last}`,
        '<https://example.test/runs/7|Run> - <https://example.test/runs/7#artifacts|Rapports> - <https://example.test/artifacts/42|image-digests>',
      ].join('\n'),
    );
  });
}

test('un commit sans corps conserve le titre et l’auteur sans ligne de description', () => {
  for (const body of [undefined, '', ' \n ']) {
    const { text } = buildReport(env(main, { CI_COMMIT_BODY: body }));
    assert.match(
      text,
      /Titre - CI - Publier les rapports\nAuteur - Camille Martin\nDernière étape/,
    );
    assert.doesNotMatch(text, /Description/);
  }
});

test('une fusion liste les commits inclus et neutralise les mentions Google Chat', () => {
  const { text } = buildReport(
    env(main, {
      CI_COMMIT_BODY: 'Prévenir <users/all>',
      CI_COMMITS: '1ab2345 Corriger les tests\n5bc9876 Documenter \u2014 les tests',
    }),
  );
  assert.match(
    text,
    /Commits inclus\n- 1ab2345 Corriger les tests\n- 5bc9876 Documenter - les tests/,
  );
  assert.doesNotMatch(text, /<users\/all>/);
});

test('un tag distingue le commit testé des commits de la dernière fusion', () => {
  const { text } = buildReport(
    env(tag, { CI_ENVIRONMENT: 'v1.2.3', CI_COMMITS: '1ab2345 Corriger les tests' }),
  );
  assert.match(text, /Commits de la dernière fusion\n- 1ab2345 Corriger les tests/);
  assert.doesNotMatch(text, /Commits inclus/);
});

test('une description très longue laisse la place aux commits et au diagnostic', () => {
  const { text } = buildReport(
    env(main, { CI_COMMIT_BODY: 'é'.repeat(20000), CI_COMMITS: '1ab2345 Corriger les tests' }),
  );
  assert.ok(Buffer.byteLength(JSON.stringify({ text })) <= 32000);
  assert.match(text, /1ab2345 Corriger les tests/);
  assert.match(text, /Dernière étape réussie/);
  assert.match(text, /image-digests/);
});

test('un échec de l’audit npm est envoyé en JSON avec les étapes bloquées', async (t) => {
  const jobs = {
    frontend: failure,
    'docker-api': skipped,
    'docker-web': skipped,
    digests: skipped,
  };
  const input = env(jobs, {
    CI_STATUS: 'failure',
    CI_FAILURE_SUMMARY: 'Web / 1. Contrôles \u00b7 Audit npm',
    CI_LAST_SUCCESS: 'API / 1. Contrôles \u2014 Intégration',
    CI_REPORTS: JSON.stringify({
      'backend-coverage': 17,
      'frontend-coverage': 23,
      'frontend-playwright-report': 29,
    }),
  });
  const send = t.mock.fn(async () => ({ ok: true }));
  const report = await notify(input, send);
  assert.equal(report.failed, true);
  assert.match(report.text, /main - ÉCHEC/);
  assert.match(report.text, /Dernière étape réussie - API \/ 1\. Contrôles - Intégration/);
  assert.match(report.text, /En échec - Web \/ 1\. Contrôles - Audit npm/);
  assert.match(report.text, /Étapes bloquées - Docker API, Docker Web, Manifeste des images/);
  assert.ok(report.text.includes(`<${input.CI_RUN_URL}/artifacts/17|`));
  assert.ok(report.text.includes(`<${input.CI_RUN_URL}/artifacts/23|`));
  assert.doesNotMatch(report.text, /artifacts\/29|Playwright|image-digests|fictif/);
  assert.equal(send.mock.callCount(), 1);
  const [url, options] = send.mock.calls[0].arguments;
  assert.equal(url, input.GOOGLE_CHAT_WEBHOOK);
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
  assert.deepEqual(JSON.parse(options.body), { text: report.text });
});

test('un manifeste obligatoire absent fait échouer le bilan malgré le succès de la CI', () => {
  const report = buildReport(env({ ...main, digests: undefined }));
  assert.equal(report.failed, true);
  assert.match(report.text, /Étapes absentes - Manifeste des images/);
});

test('une version annulée conserve le lien du rapport Playwright déjà disponible', () => {
  const jobs = { ...tag, version: { result: 'cancelled' } };
  const input = env(jobs, {
    CI_ENVIRONMENT: 'v1.2.3',
    CI_STATUS: 'cancelled',
    CI_REPORTS: '{"frontend-playwright-report":29}',
  });
  const { text, failed } = buildReport(input);
  assert.equal(failed, true);
  assert.match(text, /ANNULÉ/);
  assert.match(text, /Étapes annulées - Version GHCR/);
  assert.ok(text.includes(`<${input.CI_RUN_URL}/artifacts/29|Playwright>`));
  assert.doesNotMatch(text, /Docker|image-digests/);
});

test('un échec de publication Docker bloque le manifeste', () => {
  const { text, failed } = buildReport(env({ ...main, 'docker-web': failure, digests: skipped }));
  assert.equal(failed, true);
  assert.match(text, /En échec - Docker Web\nÉtapes bloquées - Manifeste des images/);
  assert.doesNotMatch(text, /image-digests/);
});

test('un échec d’intégration après DEV bloque RE7', () => {
  const { text, failed } = buildReport(
    env({ ...main, dev: success, integration: failure, re7: skipped }),
  );
  assert.equal(failed, true);
  assert.match(text, /Dernière étape réussie - DEV\nEn échec - Intégration\nÉtapes bloquées - RE7/);
});

test('un échec k6 sur tag précise les mesures et le blocage de PROD', () => {
  const outputs = { p95_ms: 740, http_failure_rate: 0, failed_thresholds: 'http_req_duration' };
  const jobs = { ...tag, k6: { ...failure, outputs }, version: skipped, prod: skipped };
  const { text, failed } = buildReport(env(jobs, { CI_ENVIRONMENT: 'v1.2.3' }));
  assert.equal(failed, true);
  assert.match(text, /En échec - k6\nÉtapes bloquées - Version GHCR, PROD/);
  assert.match(text, /k6 - P95 740 ms - Échecs HTTP 0 % - Seuils dépassés - http_req_duration/);
});

test('un webhook absent ou hors de Google Chat ne déclenche aucun envoi', async (t) => {
  const send = t.mock.fn();
  const input = env(main, { GOOGLE_CHAT_WEBHOOK: undefined });
  await assert.rejects(notify(input, send), { message: 'GOOGLE_CHAT_WEBHOOK est absent.' });
  const invalid = env(main, { GOOGLE_CHAT_WEBHOOK: 'https://example.test/invalid' });
  await assert.rejects(notify(invalid, send), { message: 'Échec de la notification Google Chat.' });
  assert.equal(send.mock.callCount(), 0);
});

test('les erreurs HTTP et réseau ne révèlent pas le webhook', async () => {
  const expected = { message: 'Échec de la notification Google Chat.' };
  const forbidden = async (url) => ({ ok: false, status: 403, statusText: url });
  const offline = async (url) => {
    throw new Error(url);
  };
  await assert.rejects(notify(env(main), forbidden), expected);
  await assert.rejects(notify(env(main), offline), expected);
});
