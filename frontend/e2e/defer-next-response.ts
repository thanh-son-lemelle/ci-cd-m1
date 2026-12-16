import type { Page } from '@playwright/test'

// Livrer la réponse tardive même après l’annulation, sans dépendre des événements réseau du moteur.
export async function deferNextResponse(page: Page, path: string) {
  const request = await page.evaluateHandle((path) => {
    const originalFetch = window.fetch
    const { promise, resolve } = Promise.withResolvers<Response>()
    const pending = { signal: null as AbortSignal | null, resolve }

    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : input
      if (new URL(url, location.href).pathname !== path) return originalFetch(input, init)
      window.fetch = originalFetch
      pending.signal = init?.signal ?? (input instanceof Request ? input.signal : null)
      return promise
    }

    return pending
  }, path)

  return {
    aborted: () => request.evaluate(({ signal }) => signal?.aborted),
    respond: (body: unknown) =>
      request.evaluate(({ resolve }, data) => resolve(Response.json(data)), body),
  }
}
