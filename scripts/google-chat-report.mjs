const labels = {
  backend: 'API',
  frontend: 'Web',
  'docker-api': 'Docker API',
  'docker-web': 'Docker Web',
  digests: 'Manifeste des images',
  version: 'Version GHCR',
  dev: 'DEV',
  integration: 'Intégration',
  re7: 'RE7',
  e2e: 'E2E',
  k6: 'k6',
  prod: 'PROD',
};

// Garder de la place pour les diagnostics et les liens dans les 32 000 octets de Google Chat.
function commitText(value, maxBytes) {
  const text = value.replaceAll('<', '‹').replaceAll('>', '›');
  if (Buffer.byteLength(text) <= maxBytes) return text;
  return (
    Buffer.from(text)
      .subarray(0, maxBytes)
      .toString()
      .replace(/\uFFFD$/, '') + '...'
  );
}

function commitDetails(env) {
  const lines = [];
  if (env.CI_COMMIT_TITLE) lines.push(`Titre - ${commitText(env.CI_COMMIT_TITLE, 1500)}`);
  if (env.CI_COMMIT_AUTHOR) lines.push(`Auteur - ${commitText(env.CI_COMMIT_AUTHOR, 500)}`);
  const body = env.CI_COMMIT_BODY?.trim();
  if (body) lines.push(`Description - ${commitText(body, 10000)}`);
  if (env.CI_COMMITS) {
    const heading =
      env.CI_ENVIRONMENT === 'main' ? 'Commits inclus' : 'Commits de la dernière fusion';
    lines.push(heading, commitText(`- ${env.CI_COMMITS.replaceAll('\n', '\n- ')}`, 15000));
  }
  return lines;
}

export function buildReport(env) {
  const jobs = JSON.parse(env.CI_RESULTS || '{}');
  const main = env.CI_ENVIRONMENT === 'main';
  const present = (...ids) => ids.filter((id) => id in jobs);
  const delivery = main
    ? ['docker-api', 'docker-web', 'digests', ...present('dev', 'integration', 're7')]
    : [...present('re7', 'e2e', 'k6'), 'version', ...present('prod')];
  const stages = ['backend', 'frontend', ...delivery];
  const names = (result) =>
    stages
      .filter((id) => jobs[id]?.result === result)
      .map((id) => labels[id])
      .join(', ');

  const failed = env.CI_STATUS !== 'success' || stages.some((id) => jobs[id]?.result !== 'success');
  const status = env.CI_STATUS === 'cancelled' ? 'ANNULÉ' : failed ? 'ÉCHEC' : 'SUCCÈS';
  const last = stages.findLast((id) => jobs[id]?.result === 'success');
  const lines = [
    `*CI/CD - ${main ? 'main' : `tag ${env.CI_ENVIRONMENT}`} - ${status}*`,
    `Commit \`${env.CI_COMMIT}\``,
    ...commitDetails(env),
    `Dernière étape réussie - ${env.CI_LAST_SUCCESS || labels[last] || 'aucune'}`,
  ];
  for (const [label, details] of [
    ['En échec', env.CI_FAILURE_SUMMARY || names('failure')],
    ['Étapes annulées', names('cancelled')],
    ['Étapes bloquées', names('skipped')],
    ['Étapes absentes', names(undefined)],
  ]) {
    if (details) lines.push(`${label} - ${details}`);
  }

  if (!main && jobs.k6?.outputs && jobs.k6.result !== 'skipped') {
    const { p95_ms, http_failure_rate, failed_thresholds } = jobs.k6.outputs;
    const metrics = [];
    if (p95_ms != null) metrics.push(`P95 ${p95_ms} ms`);
    if (http_failure_rate != null) metrics.push(`Échecs HTTP ${http_failure_rate} %`);
    if (failed_thresholds != null)
      metrics.push(`Seuils dépassés - ${failed_thresholds || 'aucun'}`);
    if (metrics.length) lines.push(`k6 - ${metrics.join(' - ')}`);
  }

  const links = [`<${env.CI_RUN_URL}|Run>`];
  const reports = JSON.parse(env.CI_REPORTS || '{}');
  for (const [id, label] of [
    [reports['backend-coverage'], 'Couverture API'],
    [reports['frontend-coverage'], 'Couverture Web'],
    [!main && reports['frontend-playwright-report'], 'Playwright'],
  ]) {
    if (id) links.push(`<${env.CI_RUN_URL}/artifacts/${id}|${label}>`);
  }
  if (!env.CI_REPORTS) links.push(`<${env.CI_RUN_URL}#artifacts|Rapports>`);
  const manifest = jobs[main ? 'digests' : 'version']?.outputs?.manifest_url;
  if (manifest) links.push(`<${manifest}|image-digests>`);
  lines.push(links.join(' - '));
  // Les noms de jobs et les messages de commit peuvent contenir les anciens séparateurs.
  return { text: lines.join('\n').replace(/[\u00b7\u2014]/gu, '-'), failed };
}
