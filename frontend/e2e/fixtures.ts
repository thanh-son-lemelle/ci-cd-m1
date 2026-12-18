import { test as base } from '@playwright/test'

export { expect, type Page, type Route } from '@playwright/test'

export const test = base.extend({
  page: async ({ page, browserName }, use) => {
    await use(page)
    if (browserName !== 'webkit' || page.isClosed()) return

    // WebKit peut planter si pagehide démonte la vue avec un champ encore actif.
    await page.evaluate(() => {
      const active = document.activeElement
      if (
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        (active instanceof HTMLElement && active.isContentEditable)
      ) {
        active.blur()
      }
    })
  },
})
