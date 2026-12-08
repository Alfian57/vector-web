# GitHub Actions test matrix

Workflow `.github/workflows/checks.yml` runs for pull requests, pushes to branches other than `main`, and manual dispatch. The production workflow calls the same checks for `main`. Each job checks out its own workspace. API integration groups and each browser shard receive a fresh test database. The checks use no development or production credentials.

| Job | Checks | Environment |
| --- | --- | --- |
| Static checks | ESLint and Next.js type generation plus TypeScript | Node 24, Bun 1.4.5 |
| Unit tests | `tests/unit` | Bun test runner |
| ONNX model runtime | Digest manifest, image formats, predictions, and proof | Tracked repository model, ONNX Runtime CPU |
| Integration matrix | Access/profile/auth, reports/radar, admin/aid, alerts/AI, and migrations/seeding | Separate disposable PostGIS container and isolated Next.js dev server per matrix job |
| Offline browser | IndexedDB report queue, retry, ownership, and idempotency cases | Chromium plus disposable PostGIS |
| Production build | `bun run build`; stores one build artifact for browser jobs | Node 24 and Bun 1.4.5 |
| Chromium E2E | Four Playwright shards, one worker per runner | Production build, seeded disposable PostGIS, loopback Fonnte stub |
| WebKit smoke | Public landing and sign-in pages | Production build, seeded disposable PostGIS |

Each integration stage can be run through `VEKTOR_TEST_INTEGRATION_STAGE`:

- `api-auth-profile`
- `api-reports-radar`
- `api-admin-aid`
- `api-alerts-ai`
- `api-migrations`
- `offline`
- `ai-browser`

The default `all` stage also remains available. Integration setup uses port `55433`, app port `3101`, and database `vektor_test`. The test helper refuses database port `5433`. GitHub E2E runners use one PostgreSQL service container per job on runner port `5432`. The same seeder accepts a disposable loopback database named `vektor_test` when `VEKTOR_TEST_SEED_URL` matches `DATABASE_URL`.

The E2E suite is sharded into four independent Chromium jobs with one Playwright worker each. This keeps each database single-writer and caps runner contention. Playwright traces and test artifacts are uploaded for seven days, and shard elapsed time is added to the GitHub job summary. WebKit only runs the small public-page smoke file; Chromium-specific SwiftShader launch options do not apply there.

## Manual AI benchmark

Workflow `.github/workflows/plant-ai-benchmark.yml` is available through `workflow_dispatch`. It builds the app, seeds an isolated PostGIS database, and measures the repository model with both the in-process ONNX runner and authenticated `/api/ai/predict` requests. Defaults use 30 measured rounds, two warmups, and concurrency one. The form allows HTTP concurrency 1, 2, or 4. Results include the model digest, cold/first latency, warm p50/p95/p99, and memory samples; GitHub keeps JSON artifacts for 30 days.

The benchmark uses a bundled plant image and a seeded test farmer. It is a repeatable runner comparison, not a target threshold or a claim about field performance. Run the separate field-device and dataset evaluation before changing any acceptance target. See [plant AI testing](plant-ai-testing.md).

## Production deployment

**Deploy VECTOR production** (`.github/workflows/publish-image.yml`) runs on pushes to `main`. To retry the latest commit, select **Run workflow** on `main`. A run for an older commit skips publish or deploy if `main` has advanced.

The workflow runs the full CI suite, publishes `ghcr.io/alfian57/vector-web-production` with `latest` and commit SHA tags, and deploys the exact published digest to the web and worker services. The GitHub package is public and gets its initial GitHub Actions access from the publishing repository. The VPS helper runs the existing forward migration before replacing the services. The workflow verifies that the public site serves the commit in `/release.json`.

The deploy job uses the `production` GitHub environment restricted to `main`. Ansible installs the VPS helper and restricted SSH key. See the [infrastructure runbook](https://github.com/Alfian57/server-infrastructure/blob/main/projects/lomba/apps/vector-web/README.md) for initial setup and recovery.

## Git repository model artifact

The 54 MiB ONNX file and its label map are tracked in `models/plant-disease`, outside `public/`; Next.js serves them only to the server runtime. GitHub Actions verifies both SHA-256 values against `manifest.json` in the ONNX job. The model currently exceeds GitHub's 50 MiB advisory threshold but remains below its per-file 100 MiB hard limit, so it is committed as a regular Git object per the selected repository strategy. The source checkout did not include an explicit model license; redistribution outside the project requires that license to be established.
