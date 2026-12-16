import { randomBytes, randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('une carte modifiée persiste après reconnexion puis disparaît avec sa liste', async ({
  page,
}) => {
  const email = `kanban-${randomUUID()}@example.com`
  const password = randomBytes(10).toString('hex')
  const listTitle = 'À lire'
  const cardTitle = 'Découvrir Playwright'
  const updatedTitle = 'Valider le parcours Playwright'
  const description = 'Vérifier la persistance après reconnexion'

  async function login() {
    await expect(page).toHaveURL(/\/connexion$/)
    await page.getByLabel('Email', { exact: true }).fill(email)
    await page.getByLabel('Mot de passe', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Se connecter' }).click()
    await expect(page).toHaveURL(/\/kanban$/)
  }

  await page.goto('/')
  await page.getByRole('link', { name: 'Inscription', exact: true }).click()
  await page.getByLabel('Nom', { exact: true }).fill('Veille Playwright')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByLabel('Confirmer le mot de passe').fill(password)
  const registration = page.waitForResponse('/api/auth/register')
  await page.getByRole('button', { name: 'Créer mon compte' }).click()
  expect((await registration).status(), 'POST /api/auth/register').toBe(201)
  await expect(page.getByRole('main')).toContainText('Votre compte a été créé.')
  await page.getByRole('link', { name: 'Aller à la connexion' }).click()
  await login()

  const emptyBoard = page.getByRole('heading', { name: 'Votre tableau est vide' })
  await expect(emptyBoard).toBeVisible()
  await page.getByRole('button', { name: 'Ajouter une liste' }).click()
  await page.getByLabel('Titre de la liste').fill(listTitle)
  await page.getByRole('button', { name: 'Créer la liste' }).click()

  const list = page.getByRole('listitem', { name: listTitle, exact: true })
  await list.getByRole('button', { name: 'Ajouter une carte' }).click()
  await list.getByLabel('Titre de la carte').fill(cardTitle)
  await list.getByLabel('Description').fill(description)
  await list.getByRole('button', { name: 'Créer la carte' }).click()
  await list.getByRole('link', { name: cardTitle, exact: true }).click()
  await expect(page.getByRole('heading', { name: cardTitle })).toBeVisible()
  await expect(page.getByText(description, { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Modifier la carte' }).click()
  await page.getByLabel('Titre de la carte').fill(updatedTitle)
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByRole('heading', { name: updatedTitle })).toBeVisible()
  await page.getByRole('link', { name: 'Retour au tableau' }).click()
  const savedCard = list.getByRole('link', { name: updatedTitle, exact: true })
  await expect(savedCard).toBeVisible()

  await page.reload()
  await login()
  await expect(savedCard).toBeVisible()
  await expect(list.getByText(description, { exact: true })).toBeVisible()

  await list.getByRole('button', { name: `Supprimer la liste « ${listTitle} »` }).click()
  const dialog = page.getByRole('dialog', { name: 'Supprimer cette liste ?' })
  await dialog.getByRole('button', { name: 'Supprimer la liste', exact: true }).click()
  await expect(emptyBoard).toBeVisible()

  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await login()
  await expect(emptyBoard).toBeVisible()
})
