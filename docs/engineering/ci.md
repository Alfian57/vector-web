# GitHub Actions checks and deployment

GitHub Actions runs a short set of required checks for pull requests and pushes to non-`main` branches. The checks do not use development or production credentials. Longer browser, AI, release, load, and recovery tests remain in the repository, but their test code is not run by GitHub Actions.

## Required checks

Workflow `.github/workflows/checks.yml` runs these jobs:

| Job | What it runs |
| --- | --- |
| Static checks | `bun run lint` and `bun run typecheck` |
| Unit tests | `bun run test` |
| Integration · `api-reports-radar` | Reports and Radar API integration against disposable PostGIS |
| Integration · `api-migrations` | Migration and seed integration against disposable PostGIS |
| Production build | `bun run build` |

The standalone production build runs for pull requests, non-`main` pushes, and manual runs. The production deployment workflow calls the same checks but skips this standalone build because its Docker image build builds the production app itself. Docker image build and publish must succeed before deployment.

Integration tests are run in separate jobs with disposable databases. The complete integration runner also supports these stages when explicitly run outside Actions: `api-auth-profile`, `api-admin-aid`, `api-alerts-ai`, `offline`, and `ai-browser`. The default `all` stage remains available. The runner uses isolated test infrastructure; see [testing](testing.md) for its ports and database safeguards.

## Tests retained outside Actions

Test source and scripts remain in the repository for development and focused investigation, including ONNX/AI evaluation, offline browser behavior, Chromium and WebKit E2E, PWA browser scenarios, release image/recovery/rollback labs, and load benchmarks. They are not scheduled, triggered manually, or run by the current GitHub Actions workflows. The standalone AI benchmark workflow has been removed; its test and benchmark code remains available in the repository.

PWA installation and offline behavior on physical Android and iPhone devices are manual checks described in the [PWA device checklist](pwa-device-checklist.md). GitHub Actions does not claim that a physical-device check passed.

Local tests, lint, typecheck, and builds can take substantial time and interfere with active development. Do not start them without the user's explicit confirmation to run local checks. A request to implement a change or to use GitHub Actions does not authorize running those checks on the local development device. Use GitHub Actions for routine verification and report any check that has not completed.

## Production deployment

Workflow `.github/workflows/publish-image.yml` runs on pushes to `main`; **Run workflow** can retry the current `main` commit. Older runs skip publishing or deploying if `main` has advanced.

The deployment sequence is:

1. Run lint, typecheck, unit tests, and the Reports/Radar and migration integration jobs.
2. Build and publish an immutable Docker image tagged with the commit SHA.
3. Deploy that image digest to the production web and worker services.
4. Check that the public homepage responds, `/release.json` reports the workflow's exact commit SHA, and the public `/api/education?page=0` response has the expected schema.
5. Promote the verified image digest to the `latest` tag.

The post-deploy check retries up to six times, with a five-second timeout per request and a five-second delay between attempts. Promotion runs only after all three public checks pass. The workflow does not require demo-account credentials or run authenticated login smoke tests.

The `production` GitHub environment is restricted to `main` and needs these SSH deployment secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_PORT`, `VPS_KEY`, and `VPS_KNOWN_HOSTS`. The GitHub package is public and gets its initial GitHub Actions access from the publishing repository. The VPS helper runs the existing forward migration and schema preflight before replacing the services. See the [infrastructure runbook](https://github.com/Alfian57/server-infrastructure/blob/main/projects/lomba/apps/vector-web/README.md) for initial setup and recovery.

`DATABASE_URL` selects the target database. The migration runner checks that its database name matches the name PostgreSQL reports, verifies PostGIS and the required schema, and checks the app role's read permissions before the deploy helper replaces containers. Where the runner requires a dataset ID, set `VEKTOR_DATASET_ID` to the ID associated with the configured database.

## Repository model artifact

The 54 MiB ONNX file and its label map are tracked in `models/plant-disease`, outside `public/`; Next.js serves them only to the server runtime. `bun run test:ai` checks the model and label map against `manifest.json` when that optional test is explicitly run. The model currently exceeds GitHub's 50 MiB advisory threshold but remains below its per-file 100 MiB hard limit, so it is committed as a regular Git object per the selected repository strategy. The source checkout did not include an explicit model license; redistribution outside the project requires that license to be established.
