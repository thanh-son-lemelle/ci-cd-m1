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

Chaque événement ouvre son propre graphe dans **Actions**. Une phase attend
la réussite de la précédente. Les contrôles d’une même phase peuvent tourner
en parallèle. Le rapport de livraison s’exécute aussi en cas d’échec.

| Événement | Workflow | Résultat attendu |
|---|---|---|
| Pull request | [PR](.github/workflows/pull-request.yml) | Valider le changement sans publier ni déployer |
| Push sur `main` | [DEV](.github/workflows/dev.yml) | Publier et déployer les deux images après les tests |
| Avance manuelle de `re7` | [RE7](.github/workflows/re7.yml) | Qualifier les mêmes images sur la VM |
| Tag `vX.Y.Z` | [Version](.github/workflows/release.yml) | Ajouter la version aux images qualifiées sans les reconstruire |

| Phase | PR et DEV | RE7 |
|---|---|---|
| 1. Contrôles rapides | Formatage, lint, tests unitaires avec couverture, audits npm et validation Compose | Vérifier le succès de DEV pour le SHA promu |
| 2. Build ou récupération | Compiler NestJS et Vue avec typage dans les deux Dockerfiles | Récupérer les manifestes et la preuve DEV |
| 3. Tests après build | Intégration et E2E API sur PostgreSQL 17, Playwright sur trois navigateurs avec API simulée | Comparer les digests GHCR aux manifestes et à la preuve DEV du même run |
| 4. Déploiement | DEV uniquement, publier sur GHCR et déployer via SSH | Déployer les deux références immuables via SSH |
| 5. Contrôles après déploiement | DEV uniquement, valider la santé remontée par la VM et les digests | Mêmes contrôles, puis erreurs HTTP et parcours Kanban contre l’API réelle |
| 6. Rapport | DEV uniquement, publier le bilan GitHub et avertir Google Chat | Publier le bilan avec le lien vers DEV |

Les PR s’arrêtent après la phase 3. Un nouveau push sur la PR annule la
validation précédente. Elles n’utilisent ni clé SSH, ni secret de dépôt,
ni connexion Tailscale. Les livraisons sont sérialisées par environnement
et une nouvelle exécution ne coupe pas le déploiement en cours. PROD reste
hors périmètre.

Les runners utilisent Ubuntu 26.04. Les jobs Node.js lisent la version exacte
dans [`.node-version`](.node-version). Lors d’une mise à jour de Node.js,
aligner les deux Dockerfiles sur cette version et vérifier leurs digests.
Les images de base Node.js, Nginx et PostgreSQL sont fixées par digest.
[Dependabot](.github/dependabot.yml) propose chaque semaine les mises à jour
des actions, des dépendances npm et des images Docker et Compose.
Une modification de `deploy/compose.yaml` nécessite d’installer la nouvelle
révision sur la VM avant la fusion, comme décrit dans [Déploiement sur Ubuntu](#déploiement-sur-ubuntu).

Sur les PR et en DEV, les [contrôles rapides](.github/workflows/pre-build.yml)
exécutent un audit npm pour l’API et un pour le Web. Une vulnérabilité de
gravité élevée ou critique bloque les deux builds. Les jobs de contrôle et
de test utilisent `npm ci --no-audit` pour éviter de répéter ces audits.
Le [build](.github/workflows/build.yml) produit les images
`linux/amd64` et extrait de Nginx les fichiers servis à Playwright.
Les [tests après build](.github/workflows/post-build.yml) utilisent
`frontend-dist` et deux [services PostgreSQL temporaires](.github/workflows/postgres-tests.yml).
Les suites Jest utilisent le code du commit. Les contrôles sur l’API déployée
sont décrits dans [Qualification automatique en RE7](#qualification-automatique-en-re7).

Les artefacts `backend-coverage`, `frontend-coverage` et les cinq rapports
`frontend-playwright-report-<navigateur>-<lot>` restent disponibles 14 jours. Le frontend compilé
et les archives Docker temporaires sont conservés un jour. Une PR ne publie
aucune archive Docker. Les secrets GitHub requis sont `GOOGLE_CHAT_WEBHOOK`
au niveau du dépôt et `DEPLOY_SSH_KEY` dans chaque environnement de déploiement.

### Images et versions sur GHCR

Sur `main`, [docker/metadata-action](https://github.com/docker/metadata-action#typesha)
attribue le tag `sha-<SHA Git complet>` aux images API et Web.
[docker/build-push-action](https://github.com/docker/build-push-action) charge
chaque image sur son runner de build. Les archives `docker-api` et
`docker-frontend` permettent de [transmettre ces images entre jobs](https://docs.docker.com/build/ci/github-actions/share-image-jobs/).
Après les trois suites de tests, le job `publish` utilise `docker load` et
`docker push`, puis relève les digests sur GHCR. Une relance réutilise les
images déjà publiées. Aucun tag `latest` n’est créé.

Seuls les jobs de publication et de versionnement disposent de `packages: write`.
Si un paquet existe déjà, vérifier les droits du dépôt dans
**Package settings → Manage Actions access**.

Dans **Actions**, ouvrir l’artefact `image-digests` de DEV, conservé 14 jours.
Il contient les deux références `image@sha256:…` dans `images.env`,
`dev-manifest.json` et `re7-manifest.json`. Seul le champ `target_environment`
diffère entre les deux manifestes. Le SHA, les images, le run, la tentative
et la révision Compose sont identiques. La révision est le SHA-256 de
[compose.yaml](deploy/compose.yaml) puis [compose.server.yaml](deploy/compose.server.yaml)
concaténés en LF.

Attendre la réussite de RE7 avant de créer le tag Git `vX.Y.Z` sur ce commit.
Le workflow Version vérifie la tête de `re7`, le succès de la dernière
exécution de `re7.yml` pour ce SHA et sa preuve. Il compare ensuite les deux
digests avant d’attribuer la version. Une preuve absente ou expirée bloque
la publication. La version existante d’une autre image est refusée.
Comparer `images.env` de l’artefact
`image-digests` du tag à `re7-proof.json`. Le tag ne déclenche aucun déploiement.

### Promotion manuelle vers RE7

Le responsable de la livraison décide quand avancer `re7`. GitHub bloque
les pushs forcés sur cette branche. Dans PowerShell, mémoriser le SHA de
`main` pour promouvoir exactement le commit vérifié.

    git fetch origin main
    $sha = git rev-parse refs/remotes/origin/main
    $sha

Dans **Actions**, vérifier que la dernière exécution de **DEV** sur `main`
pour ce SHA a réussi, y compris les contrôles après déploiement.
Pour promouvoir ce commit, avancer `re7` en *fast-forward* sans changer de
branche locale.

    if ($sha -cmatch '^[0-9a-f]{40}$') { git push origin "${sha}:refs/heads/re7" }

En RE7, le job `verify` regroupe les trois premières phases sur un même runner.
Il retrouve la dernière exécution de `dev.yml` sur `main` pour ce SHA,
télécharge les manifestes et la preuve DEV, puis les compare aux deux digests
GHCR. Relancer ce job rejoue les trois phases. Avant la
connexion, [le déploiement partagé](.github/workflows/deploy.yml) vérifie que
`main` et `re7` pointent toujours sur le SHA choisi. La VM exige que les deux images
soient actives et saines en DEV avant de les déployer par digest en RE7.
Dans **Actions**, comparer les deux digests de `re7-deployment-proof` à ceux
de `dev-deployment-proof`.

### Accès SSH via Tailscale

**Migration des trois identités OIDC.** Après validation de la PR et avant la
fusion, mettre à jour le champ `workflow_ref` des identités DEV, RE7 et
Playwright dans **Settings → Trust credentials**. Conserver les sujets, les
audiences, les tags et les autres conditions. Ce champ identifie le workflow
appelant, même lorsque celui-ci utilise `deploy.yml`. Les deux identités RE7
emploient la même valeur de `workflow_ref` et gardent leurs sujets distincts.

Dans **Settings → Environments**, limiter chaque environnement à sa seule
branche autorisée. Dans **Tailscale → Trust credentials**, exiger
`event_name=push` et les conditions OIDC suivantes sur l’identité correspondante.

| Environnement | Branche | `ref` | `workflow_ref` |
|---|---|---|---|
| `dev` | `main` | `refs/heads/main` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/dev.yml@refs/heads/main` |
| `re7` | `re7` | `refs/heads/re7` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/re7.yml@refs/heads/re7` |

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
et `OK RE7` à `check-re7`. Le job SSH reçoit la clé de son environnement GitHub
`dev` ou `re7`. Les PR et les tags n’appellent pas ce workflow.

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

### Relancer les jobs en échec

En cas de coupure, consulter `sudo journalctl -u veille-re7` sur Ubuntu
(`veille-dev` pour DEV). Attendre la fin de la migration, contrôler les
conteneurs et corriger la cause de l’échec. Avant de relancer un déploiement,
vérifier que le SHA est toujours en tête de `main` et, pour RE7, de `re7`.

Dans **Actions**, ouvrir l’exécution et choisir [**Re-run jobs → Re-run failed jobs**](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs).
GitHub relance les jobs en échec et les jobs qui en dépendent. Si seul
Playwright échoue en RE7, sa relance conserve la preuve sans redéployer.
Le `run_id` reste stable. Le champ `run_attempt` du manifeste indique la
tentative de publication et `deployment_run_attempt` dans la preuve indique
la tentative du déploiement SSH. Ces numéros peuvent différer.

Si un artefact nécessaire a expiré, choisir **Re-run all jobs** sur le
workflow qui le produit. Pour une preuve DEV expirée, relancer DEV avant RE7.
Une relance utilise le code du commit initial. Un correctif du workflow
prend effet lors d’une nouvelle exécution sur le commit corrigé.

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

Depuis le portable, vérifier [DEV](http://veille:8081) et
[RE7](http://veille:8082), puis les deux API dans PowerShell.

    Invoke-RestMethod http://veille:8081/api/health
    Invoke-RestMethod http://veille:8082/api/health

### Qualification automatique en RE7

Sur un push sur `re7`, le job `qualify-re7` attend le succès de `deploy`
et vérifie que le commit est toujours en tête de `re7`. Il ne référence aucun
environnement GitHub. Les environnements `dev` et `re7` et leurs clés SSH
restent réservés aux déploiements. Playwright utilise sa propre identité
OIDC sur un runner éphémère et accède à `http://veille:8082` via MagicDNS.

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
   | `workflow_ref` | `thanh-son-lemelle/ci-cd-m1/.github/workflows/re7.yml@refs/heads/re7` |

4. Accorder uniquement [Auth Keys → Write](https://tailscale.com/docs/integrations/github/github-action)
   pour `tag:veille-ci-playwright`. Dans GitHub, ouvrir **Settings → Secrets and
   variables → Actions → Variables** et créer deux variables de dépôt.
   Copier le Client ID dans `TS_PLAYWRIGHT_CLIENT_ID` et l’audience complète
   dans `TS_PLAYWRIGHT_AUDIENCE`. Aucun secret supplémentaire n’est requis.

Playwright vérifie les erreurs HTTP 400 et 401, puis le parcours Kanban avec inscription. Il supprime sa liste et sa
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
l’exécution GitHub. Si le webhook est absent ou si l’envoi échoue, un avertissement apparaît dans
[le rapport](.github/workflows/notify.yml). Une panne de Chat ne bloque pas la promotion.

**Vérifications lors des prochaines exécutions**

1. Sur une PR, vérifier que le job `notify` est absent et qu’aucune alerte ne part.
2. Sur `main` et `re7`, suivre le lien de l’alerte et comparer les commits du
   résumé avec ceux du push. Sur `re7`, vérifier aussi le lien vers l’exécution
   DEV lorsque la CI a identifié la version source.
3. Sur un tag, vérifier que la liste des commits se limite à la dernière fusion.
4. En cas d’échec, retrouver dans le résumé le job signalé par l’alerte.

### Validation du backend

Sur une PR et sur `main`, la CI lance sept jobs en parallèle, trois pour
l’API, trois pour le Web et un pour valider Docker Compose en DEV et RE7.
Pour chaque application, le formatage et le lint partagent une installation
npm. Si le formatage échoue, le lint s’exécute quand même et le job échoue.
Depuis `backend/`, après `npm ci`, reproduire les contrôles API sans PostgreSQL.

    npm run format:check
    npm run lint
    npm run test:cov -- --ci --runInBand
    npm run security:audit

La couverture minimale est de 80 % pour les lignes, les branches,
les fonctions et les instructions. Après les neuf contrôles, le
[Dockerfile de l’API](backend/Dockerfile) compile NestJS avec `npm run build`.

**Tests avec PostgreSQL 17** - Après la construction des images, les deux suites
Jest et Playwright avec API simulée s’exécutent en parallèle. Chaque suite Jest
applique les migrations sur son propre service PostgreSQL temporaire.

| Suite Jest | Commande | Base temporaire |
|---|---|---|
| Intégration | `npm run test:integration` | `veille_test_backend` |
| E2E backend | `npm run test:e2e` | `veille_test_e2e` |

Chaque job utilise un mot de passe de test propre à son service et génère
une clé `JWT_SECRET` masquée dans les journaux. Ces tests n’exigent aucun
secret du dépôt et n’accèdent ni à DEV ni à RE7.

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

Sur une PR et sur `main`, reproduire depuis `frontend/` les contrôles rapides sans
navigateur ni backend. Vitest simule les appels à l’API et termine après un passage.

    npm ci
    npm run format:check
    npm run lint:check
    npm run test:coverage
    npm run security:audit

Les commandes `format:check` et `lint:check` laissent les sources intactes.
Vitest exige **80 % par fichier** sur les lignes, les branches, les fonctions
et les instructions. Le rapport se trouve dans `coverage/index.html`.
Le [Dockerfile du frontend](frontend/Dockerfile) exécute `npm run build`
pour produire `dist/` et vérifier les types. La CI extrait ces fichiers de
l’image Web et les transmet à Playwright dans l’artefact `frontend-dist`.

**Tests après build** - Sur les PR et en DEV, une matrice lance cinq jobs
Playwright en parallèle sur le même build avec une API simulée. Chromium
occupe un job. Firefox et WebKit sont chacun répartis en deux lots avec
`--shard`. Chaque job utilise un seul worker et produit son rapport HTML.
Un échec laisse les autres lots se terminer et bloque la publication.
Pour reproduire la suite complète, [installer les navigateurs](frontend/README.md#tests-navigateur)
si nécessaire, libérer le port 4173 et ouvrir un terminal PowerShell dédié
dans `frontend/`.

    npm.cmd run build
    $env:CI = '1'
    $env:API_SMOKE_TEST = '0'
    $env:PLAYWRIGHT_HTML_OPEN = 'never'
    npm.cmd run test:e2e -- --retries=0 --trace=retain-on-failure --reporter=list,html

Cette commande désactive les nouvelles tentatives pour repérer les échecs
dès le premier passage. Ouvrir `playwright-report/index.html` pour les résultats
et consulter `test-results/` pour les traces d’échec.

Sous Windows, WebKit exclut deux tests de navigation au clavier.
Les tests avec l’API réelle s’exécutent après le déploiement RE7.
Le tag de version utilise la qualification RE7 et versionne les images
sans relancer les suites de tests.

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

Chromium exécute deux tests. Le premier vérifie le traitement des erreurs
HTTP 401 sur `GET /api/lists` sans authentification et HTTP 400 sur
`POST /api/auth/login` avec des données invalides.
Le parcours Kanban crée un compte unique, se connecte, crée une liste et
une carte, puis modifie la carte. Le rechargement efface la session en
mémoire. Après reconnexion, le test retrouve la liste, le nouveau titre et
la description. Il supprime la liste et ses cartes, puis vérifie que le
tableau est vide après une dernière connexion. Le compte reste en base.

**Vérifier la détection d’une panne locale** - Après un premier passage
réussi, depuis la racine, arrêter seulement l’API. Le frontend doit encore
répondre en HTTP 200. Le parcours Kanban doit échouer sur `POST /api/auth/register`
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

**Qualification en RE7** - Pour reproduire les deux tests depuis le portable
connecté à Tailscale, installer les dépendances et Chromium, puis ouvrir
un terminal PowerShell dédié dans `frontend/`.

    $env:E2E_BASE_URL = 'http://veille:8082'
    Invoke-RestMethod "$env:E2E_BASE_URL/api/health"

Si le statut est `ok`, exécuter les deux tests contre l’API réelle.

    $run = 're7-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
    $env:PLAYWRIGHT_JUNIT_OUTPUT_FILE = "test-results/$run.xml"
    npm.cmd run test:e2e:fullstack -- --reporter=list,junit --trace=off --output="test-results/$run"

Le rapport JUnit conserve le résultat dans `test-results/`. Les rapports HTML
et les traces peuvent contenir le mot de passe de test. Vérifier les fichiers
avant tout partage. Sur la VM, utiliser `http://127.0.0.1:8082` comme URL.
Le parcours Kanban crée un compte en base. Ne jamais lancer la suite en production.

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
