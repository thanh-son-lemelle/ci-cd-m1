import { buildReport } from './google-chat-report.mjs';

const configError = 'GOOGLE_CHAT_WEBHOOK est absent.';
const sendFailure = 'Échec de la notification Google Chat.';
const payload = ({ text }) => JSON.stringify({ text });

export async function notify(env, fetchImpl = fetch) {
  const webhook = env.GOOGLE_CHAT_WEBHOOK?.trim();
  if (!webhook) throw new Error(configError);
  if (!webhook.startsWith('https://chat.googleapis.com/')) {
    throw new Error(sendFailure);
  }

  try {
    const report = buildReport(env);
    const response = await fetchImpl(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload(report),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return report;
  } catch {
    // Une erreur réseau peut contenir l’URL secrète du webhook.
  }
  throw new Error(sendFailure);
}

if (import.meta.main) {
  try {
    if (process.argv.includes('--dry-run')) {
      console.log(payload(buildReport(process.env)));
    } else {
      const { failed } = await notify(process.env);
      if (failed && process.env.CI_STATUS === 'success') {
        console.error('Échec du bilan de livraison malgré le succès de la CI.');
        process.exitCode = 1;
      }
    }
  } catch (error) {
    console.error(error.message === configError ? configError : sendFailure);
    process.exitCode = 1;
  }
}
