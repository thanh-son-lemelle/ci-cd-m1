# ci-cd-m1

## Provenance de Veille Techno

Le 15 décembre 2026, les deux applications ont été importées dans `ci-cd-m1` avec `git subtree add --squash`. Le développement du rendu se poursuit dans ce monorepo.

| Dépôt d’origine | Branche | Commit d’origine |
|---|---|---|
| [veille-techno-frontend](https://github.com/thanh-son-lemelle/veille-techno-frontend) | `main` | [`aad6177ba8a5881cc48000121d9f7beaee9be368`](https://github.com/thanh-son-lemelle/veille-techno-frontend/commit/aad6177ba8a5881cc48000121d9f7beaee9be368) |
| [veille-techno-backend](https://github.com/thanh-son-lemelle/veille-techno-backend) | `main` | [`6b87205af237ff8b3aee9ef5ff39117705df5b3c`](https://github.com/thanh-son-lemelle/veille-techno-backend/commit/6b87205af237ff8b3aee9ef5ff39117705df5b3c) |

Avant l’import du backend, les 30 fichiers de `coverage/` et le cache `tsconfig.build.tsbuildinfo` ont été exclus. L’arbre Git importé sous `backend/` est `3bb7417d402db80bc7eae18e3967f61224f349bc`.

### Environnement technique

Les deux installations ont été vérifiées avec Node.js `24.21.0` et npm `12.0.2`.

## Veille Techno

Projet de mise en oeuvre d'une chaîne CI/CD avec GitHub Actions.

### Applications

- [Frontend Vue](frontend/README.md)
- [Backend NestJS](backend/README.md)

### Installation

Ouvrir deux terminaux à la racine du dépôt.

**Terminal 1 — Backend**

Démarrer PostgreSQL et créer la base locale si nécessaire. Si `backend/.env` est absent, copier `backend/.env.example` vers `backend/.env`. Renseigner les accès à la base locale et un `JWT_SECRET` d’au moins 32 caractères avant d’appliquer les migrations.

    cd backend
    npm ci
    npm run migration:run
    npm run start:dev

**Terminal 2 — Frontend**

    cd frontend
    npm ci
    npm run dev

### Validation du backend

**PR et début de DEV** — Depuis `backend/`, après `npm ci`, lancer les contrôles
rapides, dont les tests unitaires et HTTP simulés, sans PostgreSQL.

    npm run format:check
    npm run lint
    npm run security:audit
    npm run build
    npm run test:cov -- --ci --runInBand

L’audit renvoie un code d’échec dès qu’une vulnérabilité élevée ou critique
est détectée. La couverture minimale est de 80 % pour les lignes, les branches,
les fonctions et les instructions.

**Tests avec PostgreSQL 17** — Les suites appliquent les migrations et modifient
des données. La CI prévue utilise deux bases temporaires distinctes.

| Étape prévue | Suite Jest | Base temporaire |
|---|---|---|
| Après les vérifications de DEV, avant le déploiement automatique en RE7, puis à nouveau sur tag | Intégration | `veille_test_backend` |
| Sur tag, avant les parcours Playwright et la charge k6 en RE7 | E2E backend | `veille_test_e2e` |

Dans GitHub Actions, seuls les jobs d’intégration et d’E2E backend auront
besoin des accès PostgreSQL de test. Chaque job définira les paramètres non
sensibles dans `env` et générera sa clé `JWT_SECRET`. Le secret de dépôt
`CI_DB_PASSWORD` alimentera `POSTGRES_PASSWORD` du service temporaire et
`DB_PASSWORD` des tests. Les secrets des environnements `dev`, `re7` et `prod`
restent réservés aux déploiements.

**Exécution locale** — Créer les deux bases sur une instance de test avec un
compte dédié. Depuis `backend/`, ouvrir un terminal PowerShell 7.1 ou supérieur
et adapter l’hôte et le port à cette instance.

    $env:NODE_ENV = 'test'
    $env:ALLOW_TEST_DB_RESET = 'true'
    $env:DB_HOST = '127.0.0.1'
    $env:DB_PORT = '5432'
    $env:DB_USERNAME = Read-Host 'Utilisateur PostgreSQL de test'
    $env:DB_PASSWORD = Read-Host 'Mot de passe PostgreSQL de test' -MaskInput
    $env:JWT_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"

    $env:DB_DATABASE = 'veille_test_backend'
    npm.cmd run test:integration -- --ci --runInBand

    $env:DB_DATABASE = 'veille_test_e2e'
    npm.cmd run test:e2e -- --ci --runInBand

Avant les migrations, puis au démarrage de Jest, les tests refusent une
configuration incomplète, une clé JWT de moins de 32 caractères ou une base
sans le préfixe `veille_test_`. Définir les variables dans le terminal dédié
sans reprendre les accès du fichier `backend/.env` de développement.

### Validation du frontend

**PR et début de DEV** — Depuis `frontend/`, lancer les contrôles rapides sans
navigateur ni backend. Vitest simule les appels à l’API et termine après un passage.

    npm ci
    npm run format:check
    npm run lint:check
    npm run security:audit
    npm run test:coverage
    npm run build

Les commandes `format:check` et `lint:check` laissent les sources intactes.
L’audit échoue dès le niveau élevé. Vitest exige **80 % par fichier** sur les
lignes, les branches, les fonctions et les instructions. Le rapport se trouve
dans `coverage/index.html`. Le build produit `dist/` et vérifie les types.

**Pipeline PROD sur tag** — Avant la qualification en RE7, Playwright teste
le build avec une API simulée sur Chromium, Firefox et WebKit. Pour reproduire
cette étape, [installer les navigateurs](frontend/README.md#tests-navigateur)
si nécessaire, libérer le port 4173 et ouvrir un terminal PowerShell dédié
dans `frontend/` après le build.

    $env:CI = '1'
    $env:API_SMOKE_TEST = '0'
    $env:PLAYWRIGHT_HTML_OPEN = 'never'
    npm.cmd run test:e2e -- --retries=0 --trace=retain-on-failure --reporter=list,html

Cette commande désactive les nouvelles tentatives pour repérer les échecs
dès le premier passage. Ouvrir `playwright-report/index.html` pour les résultats
et consulter `test-results/` pour les traces d’échec.

Le test de l’API réelle est exclu sur les trois navigateurs. Sous Windows,
WebKit exclut aussi deux tests de navigation au clavier. Le parcours avec l’API
réelle et les tests de charge k6 sont prévus en RE7 avant la promotion en PROD.

### Parcours Kanban avec l’API réelle

Démarrer Docker et libérer le port 5173. Depuis la racine du dépôt, dans
un terminal PowerShell dédié, lancer la pile locale. Les Dockerfiles installent
les dépendances dans les conteneurs. Sur l’hôte, installer les dépendances
du frontend et Chromium si nécessaire.

    docker compose -f compose.local.yaml up --build -d --wait
    docker compose -f compose.local.yaml ps
    cd frontend
    npm ci
    npx --no-install playwright install chromium
    npm run test:e2e:fullstack
    cd ..

Seul le frontend est publié sur `http://127.0.0.1:5173`. Vite transmet
`/api` à NestJS, qui applique les migrations à la base PostgreSQL 17
`veille_test_integration`. La pile utilise ses propres accès de test et
son propre volume. Aucun fichier `.env` n’est nécessaire.

Le test Chromium crée un compte unique, se connecte, crée une liste et
une carte, puis modifie la carte. Le rechargement efface la session en
mémoire. Après reconnexion, le test retrouve la liste, le nouveau titre et
la description. Il supprime la liste et ses cartes, puis vérifie que le
tableau est vide après une dernière connexion. Le compte reste en base.

**Vérifier la détection d’une panne locale** — Après un premier passage
réussi, depuis la racine, arrêter seulement l’API. Le frontend doit encore
répondre en HTTP 200. Le test doit échouer sur `POST /api/auth/register`
avec une erreur du proxy au lieu du statut 201. Après redémarrage de l’API,
le même test doit réussir.

    $env:E2E_BASE_URL = 'http://127.0.0.1:5173'
    docker compose -f compose.local.yaml stop api
    try {
        (Invoke-WebRequest $env:E2E_BASE_URL).StatusCode
        npm.cmd --prefix frontend run test:e2e:fullstack
        if ($LASTEXITCODE -eq 0) { throw 'Le test a réussi sans API.' }
    } finally {
        docker compose -f compose.local.yaml up -d --wait api
    }
    npm.cmd --prefix frontend run test:e2e:fullstack

Pour arrêter la pile en conservant les données, lancer
`docker compose -f compose.local.yaml down`. Ajouter `-v` pour supprimer
aussi le volume de test et les comptes créés.

**Qualification en RE7** — Dans un autre terminal, définir `E2E_BASE_URL`
avec l’URL du frontend déployé en RE7 et lancer `npm run test:e2e:fullstack`
depuis `frontend/` avant la charge k6. Le test écrit en base. Ne jamais le
lancer en production.

### Images Docker de production

Chaque Dockerfile construit la cible `production` par défaut. Les fichiers
`backend/compose.yaml`, `frontend/compose.yaml` et `compose.local.yaml`
sélectionnent explicitement la cible `development`.

Les deux images de production s’exécutent sans privilèges root.

- **Backend** — Node.js lance `node dist/main.js` sur le port 3000.
  Avant le démarrage, appliquer les migrations compilées dans l’image avec
  `node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js`.
- **Frontend** — Nginx sert les fichiers Vue compilés sur le port 8080.
  Il transmet les requêtes `/api` au service `api:3000` en conservant le chemin.
  Le navigateur utilise la même origine pour l’interface et l’API.

**Validation locale** — Superposer `compose.images.yaml` à `compose.local.yaml`
avec une version de [Docker Compose compatible avec `!override` et `!reset`](https://docs.docker.com/reference/compose-file/merge/).
Le projet `veille-images` utilise son propre volume PostgreSQL 17 et applique
les migrations avant de lancer l’API. Les accès de cette pile sont réservés
aux essais locaux.

Depuis la racine, dans un terminal PowerShell dédié, libérer le port 8080
et installer les dépendances frontend et Chromium comme indiqué ci-dessus.

    docker compose -f compose.local.yaml -f compose.images.yaml up --build -d --wait
    docker compose -f compose.local.yaml -f compose.images.yaml ps
    $env:E2E_BASE_URL = 'http://127.0.0.1:8080'
    Invoke-RestMethod "$env:E2E_BASE_URL/api/health"
    npm.cmd --prefix frontend run test:e2e:fullstack

`GET /api/health` vérifie la connexion à PostgreSQL sans authentification.
L’API renvoie HTTP 200 avec `{"status":"ok"}` si la requête SQL réussit
et HTTP 503 avec `{"status":"unavailable"}` si elle échoue.

Pour vérifier la panne et la reprise sur cette pile locale, exécuter dans
le même terminal PowerShell 7 les commandes ci-dessous. Le statut doit
passer à 503, puis revenir à 200 sans redémarrage de l’API.

    $health = "$env:E2E_BASE_URL/api/health"
    docker compose -f compose.local.yaml -f compose.images.yaml stop postgres
    try {
        Invoke-WebRequest $health -SkipHttpErrorCheck | Select-Object StatusCode, Content
    } finally {
        docker compose -f compose.local.yaml -f compose.images.yaml up -d --wait postgres
    }
    Invoke-WebRequest $health | Select-Object StatusCode, Content

Pour arrêter la pile en conservant le volume, lancer la commande suivante.
Ajouter `-v` pour supprimer également les données de test de `veille-images`.

    docker compose -f compose.local.yaml -f compose.images.yaml down

### Environnements

`deploy/compose.yaml` lance trois simulations locales avec les mêmes images
de production. Chaque projet Compose possède son réseau, son volume
PostgreSQL et ses secrets. Seul Nginx publie un port sur la machine.

| Environnement | Projet Compose | Fichier privé | Base et utilisateur | Frontend |
|---|---|---|---|---|
| DEV | `veille-dev` | `deploy/dev.env` | `veille_dev` | http://127.0.0.1:8081 |
| RE7 | `veille-re7` | `deploy/re7.env` | `veille_re7` | http://127.0.0.1:8082 |
| PROD locale | `veille-prod` | `deploy/prod.env` | `veille_prod` | http://127.0.0.1:8083 |

Depuis la racine du dépôt, ouvrir un terminal PowerShell 7 dédié sans
variables `VEILLE_*` ni `COMPOSE_PROJECT_NAME` héritées. Elles auraient
priorité sur les fichiers et pourraient faire démarrer deux piles sous
le même nom. Construire chaque image une seule fois.

    docker build -t veille-api:local ./backend
    docker build -t veille-frontend:local ./frontend

Les modèles `deploy/*.env.example` référencent ces deux images locales.
Pour promouvoir une version publiée, renseigner les mêmes références par
digest dans `VEILLE_API_IMAGE` et `VEILLE_FRONTEND_IMAGE` sur les trois piles.

Git ignore les fichiers privés `deploy/*.env`. Générer un mot de passe
PostgreSQL et une clé JWT distincts par environnement. Conserver ces fichiers
pour les démarrages suivants. Changer le mot de passe dans le fichier ne
modifie pas celui d’une base déjà initialisée.

    foreach ($stage in 'dev', 're7', 'prod') {
        $file = "deploy/$stage.env"
        if (Test-Path -LiteralPath $file) { continue }
        $config = Get-Content -LiteralPath "$file.example" -Raw
        foreach ($key in 'VEILLE_DB_PASSWORD', 'VEILLE_JWT_SECRET') {
            $value = node -p "require('node:crypto').randomBytes(32).toString('hex')"
            if ($LASTEXITCODE -ne 0) { throw 'Échec de la génération des secrets' }
            $config = $config.Replace("$key=", "$key=$value")
        }
        $config | Out-File -LiteralPath $file -Encoding utf8 -NoNewline -NoClobber
    }

Valider chaque configuration sans afficher les secrets, puis démarrer les
trois piles. Les trois appels à `/api/health` doivent renvoyer `status: ok`.

    foreach ($stage in 'dev', 're7', 'prod') {
        docker compose -f deploy/compose.yaml --env-file "deploy/$stage.env" config --quiet
        if ($LASTEXITCODE -ne 0) { throw "Configuration invalide pour $stage" }
        docker compose -f deploy/compose.yaml --env-file "deploy/$stage.env" up -d --wait
        if ($LASTEXITCODE -ne 0) { throw "Démarrage impossible pour $stage" }
    }
    foreach ($port in 8081, 8082, 8083) {
        Invoke-RestMethod "http://127.0.0.1:$port/api/health"
    }

Pour vérifier l’isolation, créer une liste dans DEV, arrêter cette pile puis
contrôler que RE7 et PROD locale répondent toujours. Après redémarrage de
DEV, se reconnecter au même compte et retrouver la liste. La commande
`down` conserve le volume PostgreSQL. Ces essais se limitent aux simulations
locales et ne doivent jamais cibler la production distante.

    docker compose -f deploy/compose.yaml --env-file deploy/dev.env down
    Invoke-RestMethod http://127.0.0.1:8082/api/health
    Invoke-RestMethod http://127.0.0.1:8083/api/health
    docker compose -f deploy/compose.yaml --env-file deploy/dev.env up -d --wait

Pour arrêter les trois simulations en conservant leurs données, exécuter
depuis la racine du dépôt la boucle suivante.

    foreach ($stage in 'dev', 're7', 'prod') {
        docker compose -f deploy/compose.yaml --env-file "deploy/$stage.env" down
    }

### Documentation

Les anciens workflows des applications sont conservés
comme références inactives.
