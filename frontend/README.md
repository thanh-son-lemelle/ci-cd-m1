# Veille Kanban - frontend

Vue 3, TypeScript, Vite, Vue Router, Pinia et Nuxt UI. Lancer les commandes depuis `frontend/` dans le monorepo `ci-cd-m1`.

## Prérequis

- Git, Node.js `^22.18.0 || >=24.12.0` et npm. La CI et Docker utilisent Node 24.
- Docker Desktop avec conteneurs Linux pour le lancement Docker.
- Backend démarré séparément pour les appels API ; Compose démarre uniquement le frontend.

## Lancement local

```sh
npm ci
npm run dev
```

Ouvrir [localhost:5173](http://localhost:5173), ou l'adresse affichée par Vite. Arrêt : `Ctrl+C`. Relancer `npm ci` après une mise à jour des dépendances.

Pour modifier la configuration, copier `.env.example` vers `.env` une seule fois :

```sh
cp .env.example .env                 # Bash / Git Bash
```

```powershell
Copy-Item .env.example .env           # PowerShell
```

Copie facultative si les valeurs par défaut conviennent. Conserver tout `.env` déjà configuré.

### API

| Variable | Local | Docker Desktop |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | `/api` |
| `API_PROXY_TARGET` | `http://127.0.0.1:3000` | `http://host.docker.internal:3000` |

Le proxy Vite transmet `/api` au backend. Adapter sa cible puis redémarrer Vite si nécessaire. L'exemple Docker vise le backend sur l'hôte ; adapter l'adresse avec Docker Engine sans Docker Desktop.

Les variables `VITE_*` sont publiques : aucun secret. Le proxy fonctionne en développement et en preview, pas dans les fichiers statiques de `dist/`.

## Lancement Docker

Créer `.env.docker` une seule fois, sans écraser une configuration existante :

```sh
cp .env.docker.example .env.docker         # Bash / Git Bash
```

```powershell
Copy-Item .env.docker.example .env.docker   # PowerShell
```

```sh
docker compose up --build -d
docker compose ps
docker compose logs -f frontend
docker compose down                       # Arrêt
```

Frontend : [localhost:5173](http://localhost:5173). Ne pas utiliser ce port simultanément en local. Les dépendances sont installées dans l'image.

`src`, `public` et `index.html` sont rechargés automatiquement. Reconstruire avec `docker compose up --build -d` après modification des dépendances, configurations, fichiers `e2e/` ou de `.env.docker`.

Pour les vérifications, préfixer les commandes npm/npx ci-dessous par `docker compose exec frontend` :

```sh
docker compose exec frontend npm run test:coverage
docker compose exec frontend npm run build
docker compose cp frontend:/app/coverage/. ./coverage
```

Lancer les E2E sur l'hôte avec Node et `npm ci` : l'image ne contient pas les navigateurs Playwright.

## Vérifications

| Commande | Usage |
| --- | --- |
| `npm run test:unit` | Tests unitaires en continu |
| `npm run test:unit -- --run` | Un seul passage |
| `npm run test:unit -- --run src/views/__tests__/LoginView.spec.ts` | Un fichier précis |
| `npm run test:coverage` | Suite unitaire et couverture |
| `npm run format:check` | Vérification Prettier de `src/` sans réécriture |
| `npm run lint:check` | Oxlint et ESLint sans correction, avec échec au premier avertissement |
| `npm run security:audit` | Audit npm avec échec dès le niveau élevé |
| `npm run build` | Build dans `dist/` et vérification TypeScript |
| `npm run type-check` | Typage seul, après génération des déclarations par Vite |
| `npm run lint` | **Modifie les fichiers** : corrections Oxlint et ESLint |
| `npm run format` | **Modifie les fichiers** : formatage de `src/` |

Les tests unitaires simulent l'API. La couverture mesure les vues, `App.vue`, le composant `KanbanCards.vue`, les stores, le routeur et le client API, y compris les fichiers non importés par les tests. Seuil : **80 % par fichier** sur lignes, instructions, branches et fonctions.

Rapports : `coverage/index.html` et `coverage/coverage-summary.json`.

### Prévisualiser le build

```sh
npm run build
npm run preview
```

Ouvrir [localhost:4173](http://localhost:4173). Après une installation neuve, utiliser `npm run build` pour générer les déclarations Nuxt UI avant le contrôle des types.

## Tests navigateur

Installer les navigateurs après `npm ci`, puis après une mise à jour de Playwright :

```sh
npx --no-install playwright install
```

Sur Linux, utiliser `--with-deps` pour installer aussi les dépendances système ; des droits administrateur peuvent être nécessaires.

```sh
npm run test:e2e                                               # Tous les navigateurs
npm run test:e2e -- --project=chromium                          # Chromium
npm run test:e2e -- e2e/login.spec.ts --project=chromium         # Connexion
npm run test:e2e -- e2e/login.spec.ts --project=chromium --debug # Débogage
npx --no-install playwright show-report                       # Rapport HTML
```

Sans `CI`, les navigateurs sont visibles. Playwright démarre Vite sur le port 5173 ou réutilise le serveur présent, y compris Docker : vérifier qu'il sert le code attendu. Aucun build préalable requis.

Par défaut, `npm run test:e2e` sélectionne les tests avec API simulée.
Les rapports se trouvent dans `playwright-report/` et les traces dans `test-results/`.

### Sans fenêtre, comme en CI

Sur une PR et sur `main`, la CI extrait le build de l’image Web dans l’artefact
`frontend-dist`. Playwright teste ce build en parallèle dans cinq jobs
(Chromium, Firefox 1/2 et 2/2, WebKit 1/2 et 2/2). Pour reproduire la suite
Web localement, lancer `npm run build` et libérer le port 4173.
Playwright démarre le serveur de prévisualisation.

```sh
CI=1 API_SMOKE_TEST=0 PLAYWRIGHT_HTML_OPEN=never npm run test:e2e -- --retries=0 --trace=retain-on-failure --reporter=list,html
```

```powershell
# Dans un terminal PowerShell dédié
$env:CI = '1'
$env:API_SMOKE_TEST = '0'
$env:PLAYWRIGHT_HTML_OPEN = 'never'
npm.cmd run test:e2e -- --retries=0 --trace=retain-on-failure --reporter=list,html
```

Pour rejouer uniquement un lot, ajouter par exemple
`--project=firefox --shard=1/2` à la commande de test.

### Avec le backend réel

Après le déploiement RE7, Chromium vérifie les erreurs HTTP 400 et 401 via
le proxy, puis la persistance et la suppression d’une carte Kanban. Pour
reproduire ces deux tests, démarrer la [pile locale](../README.md#parcours-kanban-avec-lapi-réelle)
puis lancer depuis `frontend/` la commande suivante.

```sh
npm run test:e2e:fullstack
```

Cette suite cible par défaut `http://127.0.0.1:5173` et accepte `E2E_BASE_URL`
pour la recette. Elle crée un compte et ne doit jamais cibler la production.

Pour tester uniquement les erreurs HTTP via Vite, démarrer le backend
et vérifier `API_PROXY_TARGET`.

```sh
# Bash / Git Bash
API_SMOKE_TEST=1 npm run test:e2e -- e2e/api.spec.ts --project=chromium
```

```powershell
# PowerShell
$previousApiSmokeTest = $env:API_SMOKE_TEST
try {
    $env:API_SMOKE_TEST = '1'
    npm run test:e2e -- e2e/api.spec.ts --project=chromium
} finally {
    $env:API_SMOKE_TEST = $previousApiSmokeTest
}
```

La section [Validation du frontend](../README.md#validation-du-frontend)
détaille les contrôles de PR et de DEV. Le tag de version utilise la
qualification RE7 sans relancer Playwright.
