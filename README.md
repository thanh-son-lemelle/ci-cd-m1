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

### Environnements

- DEV
- RE7
- PROD

### Documentation

Les anciens workflows des applications sont conservés
comme références inactives.
