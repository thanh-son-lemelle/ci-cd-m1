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

**Terminal 1 - Backend**

Démarrer PostgreSQL et créer la base locale si nécessaire. Si `backend/.env` est absent, copier `backend/.env.example` vers `backend/.env`. Renseigner les accès à la base locale et un `JWT_SECRET` d’au moins 32 caractères avant d’appliquer les migrations.

    cd backend
    npm ci
    npm run migration:run
    npm run start:dev

**Terminal 2 - Frontend**

    cd frontend
    npm ci
    npm run dev

### Intégration continue avec GitHub Actions

Sur PR, `main` et tag de version, [ci-cd.yml](.github/workflows/ci-cd.yml) appelle en
parallèle [backend-ci.yml](.github/workflows/backend-ci.yml) et
[frontend-ci.yml](.github/workflows/frontend-ci.yml). Une mise à jour de PR
annule l’exécution précédente de cette PR.

1. **Contrôles** - Chaque application (`API` ou `Web`) lance en parallèle le
   formatage, le lint, les tests avec couverture et l’audit npm. L’API regroupe
   les tests unitaires et HTTP. Sur tag, elle lance aussi les suites PostgreSQL
   d’intégration et E2E. Sur PR, un job distinct valide Compose pour DEV et RE7 avec
   des valeurs fictives sans démarrer de conteneur.
2. **Build** - Chaque build démarre dès que tous les contrôles de son application
   ont réussi. Le build Web vérifie les types après la génération des
   déclarations Nuxt UI par Vite.
3. **Playwright** - Sur tag, seul le succès du build Web est requis, même si
   l’API échoue. Playwright récupère `frontend/dist/` via l’artefact
   `frontend-dist`, conservé **1 jour**.
4. **Docker** - Sur PR, chaque application vérifie son image après son propre
   build, sans connexion à GHCR. Sur `main`, après réussite des deux CI,
   [docker-image.yml](.github/workflows/docker-image.yml) publie les deux images
   en parallèle. Chaque image utilise la cible `production` pour `linux/amd64`
   et son propre cache Buildx.
5. **Références de déploiement** - Sur `main`, la CI enregistre les deux références
   `image@sha256:…` dans `images.env` et crée les manifestes pour DEV et RE7.
   Sur tag Git, après les E2E et Playwright,
   elle ajoute la version aux images existantes et conserve les mêmes références.
6. **[Déploiement DEV](#déploiement-sur-ubuntu)** - Sur `main`, la CI déploie les
   deux images par digest, vérifie leur santé et enregistre la preuve DEV.
7. **Intégration API** - Après validation de DEV, le job `integration` exécute
   les tests du même commit sur une base PostgreSQL 17 temporaire. Un échec
   bloque la promotion et laisse RE7 inchangée.
8. **[Déploiement RE7](#promotion-manuelle-vers-re7)** - Le responsable avance
   la branche `re7`. La CI vérifie la livraison DEV, puis déploie les mêmes images.
9. **[Qualification RE7](#qualification-automatique-en-re7)** - Après le déploiement,
   Playwright vérifie dans Chromium la persistance et la suppression des cartes
   avec l’API réelle.
10. **[Rapport GitHub et alerte Google Chat](#rapport-github-et-alerte-google-chat)** -
   Après un push sur `main`, `re7` ou un tag de version, le job `notify` publie
   le rapport dans GitHub Actions et envoie une alerte, même en cas d’échec.

| Événement | Contrôles API et Web avant build | Total maximal de jobs | Tests API avec PostgreSQL 17 | Playwright avec API simulée |
|---|---|---|---|---|
| Pull request | 8 | 13 | Aucun | Non |
| Push sur `main` | 8 | 16 | Intégration après DEV | Non |
| Push sur `re7` | 0 | 4 | Aucun | Non |
| Push d’un tag `vX.Y.Z` (trois nombres) | 10 | 15 | Intégration et E2E | Chromium, Firefox et WebKit |

Chaque audit npm analyse le `package-lock.json` de son application et bloque
son build dès la détection d’une vulnérabilité élevée ou critique.
Les alertes faibles ou modérées restent visibles sans bloquer le build.

**Avant la première livraison**, créer deux secrets de dépôt
dans **Settings → Secrets and variables → Actions → New repository secret**.

- `CI_DB_PASSWORD` - Choisir un mot de passe réservé aux tests PostgreSQL.
- `GOOGLE_CHAT_WEBHOOK` - Créer un webhook entrant dans l’espace Google Chat
  destiné aux alertes et copier son URL complète dans ce secret.

Les PR, y compris celles issues d’un fork, ne reçoivent aucun secret de dépôt
et ignorent le job `notify`.

Les jobs npm utilisent Node.js 24. Les jobs de test installent les dépendances
avec `npm ci` et utilisent un cache npm par `package-lock.json`.
Les permissions du `GITHUB_TOKEN` se limitent par défaut à `contents: read`.
Seuls les jobs de publication et de versionnement reçoivent `packages: write`
et se connectent à GHCR avec `github.token`. Si un paquet existe déjà, vérifier que le dépôt
peut y écrire dans **Package settings → Manage Actions access**.

Dans l’onglet **Actions**, ouvrir une exécution de la CI API et Web pour télécharger les artefacts
`backend-coverage`, `frontend-coverage` et, sur tag, `frontend-playwright-report`
(rapport et traces d’échec). Ces rapports sont conservés **14 jours**,
même en cas d’échec, sauf annulation.

Seuls les pushs sur `re7` exécutent le parcours Kanban avec l’API réelle.
PROD reste hors périmètre.

### Images et versions sur GHCR

Sur `main`, [docker/metadata-action](https://github.com/docker/metadata-action#typesha)
génère le tag `sha-<SHA Git complet>` pour `ghcr.io/<propriétaire>/<dépôt>-api`
et `ghcr.io/<propriétaire>/<dépôt>-frontend`. [docker/build-push-action](https://github.com/docker/build-push-action#outputs)
publie chaque image directement et fournit son digest. Une relance réutilise
les images déjà publiées pour ce commit. Aucun tag `latest` n’est créé.

Attendre la réussite du déploiement et de la qualification RE7 avant de créer un tag Git `vX.Y.Z`
sur le commit déployé. Le job `version` vérifie que le tag et la branche
`re7` pointent sur ce commit. Les deux digests GHCR doivent correspondre à
la preuve de la dernière tentative RE7 réussie pour ce SHA. Une preuve absente
ou expirée bloque la publication. [Buildx](https://docs.docker.com/reference/cli/docker/buildx/imagetools/create/)
ajoute la version sans reconstruire les images ni réattribuer un tag existant.

**Vérifications à effectuer sur GitHub**

1. Sur une PR, vérifier dans **Actions** les deux builds Docker et l’absence
   d’archives Docker et de publication.
2. Après fusion sur `main`, retrouver les deux tags `sha-<SHA complet>` dans
   **Packages**. Comparer les digests à ceux du résumé de l’exécution et du
   fichier `images.env` de l’artefact `image-digests`, conservé **14 jours**.
3. Après la promotion, comparer `images.env` du tag `vX.Y.Z` à `re7-proof.json`
   du déploiement RE7 et vérifier que les builds Docker sont ignorés.

Sur `main`, le job `digests` de [ci-cd.yml](.github/workflows/ci-cd.yml)
vérifie les deux digests GHCR et génère directement `images.env`,
`dev-manifest.json` et `re7-manifest.json`. Seul le champ `target_environment`
diffère entre les deux manifestes. Le commit, les images, l’exécution GitHub
Actions et la révision de configuration sont identiques. Le champ `config_revision`
contient le SHA-256 de [compose.yaml](deploy/compose.yaml) puis de
[compose.server.yaml](deploy/compose.server.yaml) concaténés dans cet ordre,
avec les fins de ligne normalisées en LF.
Sur tag, l’artefact `image-digests` contient uniquement `images.env`.

### Promotion manuelle vers RE7

Le responsable de la livraison décide quand avancer `re7`. GitHub bloque
les pushs forcés sur cette branche. Dans PowerShell, mémoriser le SHA de
`main` pour promouvoir exactement le commit vérifié.

    git fetch origin main
    $sha = git rev-parse refs/remotes/origin/main
    $sha

Dans **Actions**, vérifier que la dernière exécution de **CI/CD** sur `main`
pour ce SHA a réussi, y compris le déploiement DEV et les tests d’intégration.
Pour promouvoir ce commit, avancer `re7` en *fast-forward* sans changer de
branche locale.

    if ($sha -cmatch '^[0-9a-f]{40}$') { git push origin "${sha}:refs/heads/re7" }

Le job `promotion` exige le succès de la dernière tentative sur `main` et compare
les deux manifestes à sa preuve DEV. Le job `deploy-re7` vérifie que `main` et
`re7` pointent toujours sur le SHA choisi. La VM exige que les deux images
soient actives et saines en DEV avant de les déployer par digest en RE7.
Dans **Actions**, comparer les deux digests de `re7-deployment-proof` à ceux
de `dev-deployment-proof`.

### Accès SSH via Tailscale

Dans **Settings → Environments**, limiter chaque environnement à sa seule
branche autorisée. Dans **Tailscale → Trust credentials**, exiger
`event_name=push` et les conditions OIDC suivantes sur l’identité correspondante.

| Environnement | Branche | `ref` | `workflow_ref` |
|---|---|---|---|
| `dev` | `main` | `refs/heads/main` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/ci-cd.yml@refs/heads/main` |
| `re7` | `re7` | `refs/heads/re7` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/ci-cd.yml@refs/heads/re7` |

Configurer les variables et le secret dans chaque environnement GitHub.

| Nom | Type | Valeur |
|---|---|---|
| `TS_OAUTH_CLIENT_ID` | Variable | Client ID de l’identité OIDC Tailscale de l’environnement |
| `TS_AUDIENCE` | Variable | Audience de cette même identité |
| `DEPLOY_HOST` | Variable | IPv4 Tailscale de la VM |
| `DEPLOY_KNOWN_HOSTS` | Variable | Ligne `<IPv4> ssh-ed25519 <clé publique du serveur>` après vérification de l’empreinte |
| `DEPLOY_SSH_KEY` | Secret | Clé privée dédiée à cet environnement, distincte de la clé d’administration |

Les deux jobs SSH demandent `id-token: write`. Chaque runner de déploiement rejoint
le réseau privé avec une identité éphémère limitée à son tag
(`tag:veille-ci-dev` ou `tag:veille-ci-re7`) et au port TCP 22 de la VM.
Le compte `veille-deploy` doit répondre exactement `OK DEV` à `check-dev`
et `OK RE7` à `check-re7`. Les jobs `deploy-dev` et `deploy-re7` utilisent
respectivement les environnements GitHub `dev` et `re7`. Les PR et les tags
ignorent ces deux jobs.

### Déploiement sur Ubuntu

Chaque job transmet à la commande SSH de son environnement (`deploy-dev` ou
`deploy-re7`) quatre valeurs hexadécimales issues du manifeste validé, dans
l’ordre du SHA Git, de la révision Compose et des digests API et frontend.

- Sur la VM, la clé SSH et le tag Tailscale doivent correspondre à l’environnement.
  La commande `veille-ssh` lance avec `systemd-run` une unité temporaire
  `veille-dev` ou `veille-re7`. Une coupure SSH laisse la migration se terminer.
  Un verrou commun empêche DEV de changer pendant la promotion RE7.
  Le compte SSH reste hors du groupe Docker.
- L’administrateur installe les fichiers [de base](deploy/compose.yaml) et
  [de surcharge](deploy/compose.server.yaml) en LF dans
  `/opt/veille-techno/releases/<config_revision>/`, sous le contrôle de root.
  Répéter cette installation si les fichiers changent. Chaque environnement
  a ses propres secrets dans `/etc/veille-techno/dev.env` ou `/etc/veille-techno/re7.env`.
- Au premier déploiement RE7, Compose crée la base et son volume
  `veille-re7_postgres_data`, distinct de `veille-dev_postgres_data`.
  La VM vérifie le volume et la révision des images, puis sauvegarde la base
  dans `/var/lib/veille-techno/backups/`. Elle vérifie la tête des branches
  concernées avant et après la migration TypeORM. La migration s’exécute une
  fois par tentative, séparément des redémarrages de l’API.
- Compose remplace l’API puis le frontend avec `--no-deps --wait` en conservant
  PostgreSQL. Après vérification du volume, de la page web et de `/api/health`,
  GitHub compare les deux images actives et leur santé au manifeste.
  Docker publie les frontends sur la boucle locale de la VM. Le portable
  les consulte via [Tailscale Serve](#accès-privé-aux-frontends).
  GitHub conserve `dev-proof.json` et `re7-proof.json` pendant **14 jours**.
  La preuve RE7 identifie les deux exécutions, celle de DEV et celle de RE7.

En cas de coupure, consulter `sudo journalctl -u veille-re7` sur Ubuntu
(`veille-dev` pour DEV). Attendre la fin de la migration, contrôler les
conteneurs et corriger la cause de l’échec. Un push du même SHA ne déclenche
aucune exécution. Dans **Actions**, choisir **Re-run all jobs** sur la branche
concernée si le SHA est toujours en tête de `main` et, pour RE7, de `re7`.
Si les artefacts DEV ont expiré, relancer d’abord `main`.

### Accès privé aux frontends

Sur Ubuntu, [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve)
relaie chaque port vers le frontend local correspondant.

    sudo tailscale serve --bg --http=8081 http://127.0.0.1:8081
    sudo tailscale serve --bg --http=8082 http://127.0.0.1:8082
    sudo tailscale serve status

Dans la politique Tailscale, autoriser `vt-portable` vers `vt-serveur` en TCP
sur les ports `22`, `8081` et `8082`. Mettre les trois ports dans `accept` du
test du portable. Les deux runners de déploiement restent limités au port `22` et leurs tests
conservent `8081` et `8082` dans `deny`. Ne pas activer Funnel.

Depuis le portable, vérifier [DEV](http://veille-t10:8081) et
[RE7](http://veille-t10:8082), puis les deux API dans PowerShell.

    Invoke-RestMethod http://veille-t10:8081/api/health
    Invoke-RestMethod http://veille-t10:8082/api/health

### Qualification automatique en RE7

Sur un push sur `re7`, le job `qualify-re7` attend le succès de `deploy-re7`
et vérifie que le commit est toujours en tête de `re7`. Il ne référence aucun
environnement GitHub. Les environnements `dev` et `re7` et leurs clés SSH
restent réservés aux déploiements. Playwright utilise sa propre identité
OIDC sur un runner éphémère et accède à `http://veille-t10:8082` via MagicDNS.

1. Dans Tailscale, ajouter `"tag:veille-ci-playwright": ["autogroup:admin"]`
   à `tagOwners`. Conserver les règles existantes et ajouter cet objet à `grants`.

       {"src":["tag:veille-ci-playwright"],"dst":["vt-serveur"],"ip":["tcp:8082"]}

2. Ajouter ce contrôle à `tests`. Vérifier dans **Preview rules** que le tag
   Playwright atteint uniquement `vt-serveur:8082` et les deux tags SSH uniquement
   `vt-serveur:22`.

       {
         "src": "tag:veille-ci-playwright", "proto": "tcp",
         "accept": ["vt-serveur:8082"],
         "deny": ["vt-serveur:22", "vt-serveur:8081", "vt-serveur:3000",
                  "vt-serveur:5432", "vt-serveur:2375", "vt-serveur:2376",
                  "vt-portable:22", "vt-portable:445", "vt-portable:3389"]
       }

3. Dans **Settings → Trust credentials**, créer une identité OpenID Connect
   avec GitHub comme émetteur. Le [sujet OIDC](https://docs.github.com/en/actions/reference/security/oidc)
   utilise la branche et les identifiants immuables du dépôt.

       repo:thanh-son-lemelle@146708391/ci-cd-m1@1497450071:ref:refs/heads/re7

   | Custom claim | Valeur |
   |---|---|
   | `event_name` | `push` |
   | `ref` | `refs/heads/re7` |
   | `repository_id` | `1497450071` |
   | `runner_environment` | `github-hosted` |
   | `workflow_ref` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/ci-cd.yml@refs/heads/re7` |

4. Accorder uniquement [Auth Keys → Write](https://tailscale.com/docs/integrations/github/github-action)
   pour `tag:veille-ci-playwright`. Dans GitHub, ouvrir **Settings → Secrets and
   variables → Actions → Variables** et créer deux variables de dépôt.
   Copier le Client ID dans `TS_PLAYWRIGHT_CLIENT_ID` et l’audience complète
   dans `TS_PLAYWRIGHT_AUDIENCE`. Aucun secret supplémentaire n’est requis.

Playwright teste l’inscription à chaque passage. Il supprime sa liste et sa
carte, mais le compte créé reste en base. GitHub conserve le rapport JUnit
`re7-playwright` du parcours réussi pendant 14 jours. Un échec bloque le
versionnement du commit sans annuler le déploiement RE7 déjà effectué.

### Rapport GitHub et alerte Google Chat

Dans **Actions**, ouvrir l’exécution puis **Summary**. Le job `notify` écrit
dans `GITHUB_STEP_SUMMARY` le SHA, le titre, l’auteur et la description éventuelle
du commit, les résultats des jobs et les diagnostics. Le résumé affiche aussi
les digests et les liens vers les artefacts disponibles (couvertures API et Web,
rapports Playwright, `image-digests`, `dev-deployment-proof` ou `re7-deployment-proof`).
Si l’API GitHub est indisponible, le rapport reprend les résultats des jobs
requis pour la branche ou le tag à partir de `needs`. Une étape requise
absente ou bloquée empêche d’annoncer un succès.

Le job prépare l’alerte avec `jq` et l’envoie avec `curl` via `GOOGLE_CHAT_WEBHOOK`.
Le message indique la branche ou le tag, le statut de la livraison, le SHA court,
le titre, l’auteur, le dernier succès et les échecs éventuels. Le lien ouvre
l’exécution GitHub. Si l’envoi échoue, le job `notify` échoue et le rapport
reste consultable dans **Summary**.

**Vérifications lors des prochaines exécutions**

1. Sur une PR, vérifier que le job `notify` est ignoré et qu’aucune alerte ne part.
2. Sur `main` et `re7`, suivre le lien de l’alerte et comparer les commits du
   résumé avec ceux du push. Sur `re7`, vérifier aussi le lien vers l’exécution
   DEV lorsque la CI a identifié la version source.
3. Sur un tag, vérifier que la liste des commits se limite à la dernière fusion.
4. En cas d’échec, retrouver dans le résumé le job signalé par l’alerte.

### Validation du backend

**PR, `main` et tags** - Depuis `backend/`, après `npm ci`, lancer les contrôles
rapides, dont les tests unitaires et HTTP simulés, sans PostgreSQL.

    npm run format:check
    npm run lint
    npm run test:cov -- --ci --runInBand
    npm run security:audit
    npm run build

La couverture minimale est de 80 % pour les lignes, les branches,
les fonctions et les instructions.

**Tests avec PostgreSQL 17** - Les suites appliquent les migrations et modifient
des données. Chaque suite dispose de son propre service PostgreSQL temporaire.

| Push | Suite Jest | Base temporaire |
|---|---|---|
| `main` ou tag `vX.Y.Z` | Intégration | `veille_test_backend` |
| Tag `vX.Y.Z` | E2E backend | `veille_test_e2e` |

Chaque job PostgreSQL génère et masque sa clé `JWT_SECRET` et utilise
`CI_DB_PASSWORD` pour `POSTGRES_PASSWORD` du service et `DB_PASSWORD` des tests.

**Exécution locale** - Créer les deux bases sur une instance de test avec un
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

**PR, `main` et tags** - Depuis `frontend/`, lancer les contrôles rapides sans
navigateur ni backend. Vitest simule les appels à l’API et termine après un passage.

    npm ci
    npm run format:check
    npm run lint:check
    npm run test:coverage
    npm run security:audit
    npm run build

Les commandes `format:check` et `lint:check` laissent les sources intactes.
Vitest exige **80 % par fichier** sur les lignes, les branches, les fonctions
et les instructions. Le rapport se trouve dans `coverage/index.html`.
Le build produit `dist/` et vérifie les types.

**Tag `vX.Y.Z`** - Après la compilation, Playwright teste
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
WebKit exclut aussi deux tests de navigation au clavier.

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

**Vérifier la détection d’une panne locale** - Après un premier passage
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

**Qualification en RE7** - Pour reproduire le parcours depuis le portable
connecté à Tailscale, installer les dépendances et Chromium, puis ouvrir
un terminal PowerShell dédié dans `frontend/`.

    $env:E2E_BASE_URL = 'http://veille-t10:8082'
    Invoke-RestMethod "$env:E2E_BASE_URL/api/health"

Si le statut est `ok`, exécuter le test contre l’API réelle.

    $run = 're7-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    $env:PLAYWRIGHT_JUNIT_OUTPUT_FILE = "test-results/$run.xml"
    npm.cmd run test:e2e:fullstack -- --reporter=list,junit --trace=off --output="test-results/$run"

Le rapport JUnit conserve le résultat dans `test-results/`. Les rapports HTML
et les traces peuvent contenir le mot de passe de test. Vérifier les fichiers
avant tout partage. Sur la VM, utiliser `http://127.0.0.1:8082` comme URL.
Le test crée un compte en base. Ne jamais le lancer en production.

### Images Docker de production

Chaque Dockerfile construit la cible `production` par défaut. Les fichiers
`backend/compose.yaml`, `frontend/compose.yaml` et `compose.local.yaml`
sélectionnent explicitement la cible `development`.

Les deux images de production s’exécutent sans privilèges root.

- **Backend** - Node.js lance `node dist/main.js` sur le port 3000.
  Avant le démarrage, appliquer les migrations compilées dans l’image avec
  `node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js`.
- **Frontend** - Nginx sert les fichiers Vue compilés sur le port 8080.
  Il transmet les requêtes `/api` au service `api:3000` en conservant le chemin.
  Le navigateur utilise la même origine pour l’interface et l’API.

**Validation locale** - Superposer `compose.images.yaml` à `compose.local.yaml`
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

Sur le poste de développement, `deploy/compose.yaml` seul lance trois
simulations locales avec les mêmes images de production.
Chaque projet Compose possède son réseau, son volume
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
Pour utiliser une version publiée, recopier uniquement les deux références
`VEILLE_API_IMAGE` et `VEILLE_FRONTEND_IMAGE` de `images.env`, figées par
`@sha256:…`, dans les fichiers privés `deploy/*.env` de DEV, RE7 et PROD.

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

Les anciens workflows [backend](backend/.github/workflows/ci.yml) et
[frontend](frontend/.github/workflows/ci.yml) restent des références inactives
dans ce monorepo.
