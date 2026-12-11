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

## Release-readiness lab

Pushes to `feature/release-readiness-tests` first pass the normal checks above. A successful push then builds one immutable GHCR candidate digest and runs four independent GitHub-hosted Docker Compose labs: `image`, `recovery`, `rollback`, and a quick `load` profile. These jobs use disposable PostGIS databases, loopback-only web ports, and a unique Compose project and volume per job. They do not contact the public site or alter a production database. The exact candidate and current `latest` baseline digests appear in each lab summary and artifact.

Run an individual lab with immutable image references:

```sh
VECTOR_TEST_IMAGE=ghcr.io/alfian57/vector-web-production@sha256:<candidate-digest> \
VECTOR_TEST_PREVIOUS_IMAGE=ghcr.io/alfian57/vector-web-production@sha256:<baseline-digest> \
bun run test:release --scenario image
bun run test:release --scenario recovery
bun run test:release --scenario rollback
bun run test:release --scenario load
```

The runner rejects tag-only image references. On every push, the quick profile measures baseline and candidate once each at 2, 4, and 8 virtual users for 60 seconds per level, then runs one 3-minute soak on the candidate. That is 9 minutes of measured load, plus 30-second warmups and fixture preparation. It is intended to catch availability failures and large regressions; its single-round p95 is noisier than a full comparison.

For a release comparison, open `VECTOR checks` with `workflow_dispatch` on `feature/release-readiness-tests` and choose `full` for `release_load_profile`. The full profile measures baseline first and candidate second, with three rounds of 90 seconds at 2, 4, and 8 virtual users, then one 10-minute soak per image. It takes 47 minutes of measured load, plus warmups and fixture preparation. The `quick` option keeps manual validation shorter. Both profiles record endpoint p50/p95/p99, errors, inference latency, runtime digests, and container statistics. A regression is flagged when read p95 exceeds `max(baseline × 1.25, baseline + 150 ms)`, or warm inference p95 exceeds `max(baseline × 1.25, baseline + 500 ms)`. All load stays on loopback.

The image lab checks the candidate's three seeded demo roles, both dataset preflights, ONNX inference, the PMTiles package, manifest/icons/service worker, writable upload storage, a worker Radar update, PWA IndexedDB upgrade and same-origin database switch, and an Admin-to-visitor offline education flow. The recovery lab stops only its disposable database, checks that a queued photo survives, verifies single report acknowledgement under two-tab sync, replays identical and conflicting report IDs, and restarts the app and worker. The restore lab compares a PostgreSQL custom dump/restore manifest and records prior-image compatibility as either `image-rollback-compatible` or `forward-fix-required`; a successful restore remains distinct from image rollback compatibility.

Artifacts are uploaded per scenario for 30 days. The manual physical-device steps are in [PWA device checklist](pwa-device-checklist.md). CI does not claim Android Chrome or iPhone Safari installation has passed until a person records those checks.

## Manual AI benchmark

Workflow `.github/workflows/plant-ai-benchmark.yml` is available through `workflow_dispatch`. It builds the app, seeds an isolated PostGIS database, and measures the repository model with both the in-process ONNX runner and authenticated `/api/ai/predict` requests. Defaults use 30 measured rounds, two warmups, and concurrency one. The form allows HTTP concurrency 1, 2, or 4. Results include the model digest, cold/first latency, warm p50/p95/p99, and memory samples; GitHub keeps JSON artifacts for 30 days.

The benchmark uses a bundled plant image and a seeded test farmer. It is a repeatable runner comparison, not a target threshold or a claim about field performance. Run the separate field-device and dataset evaluation before changing any acceptance target. See [plant AI testing](plant-ai-testing.md).

## Production deployment

**Deploy VECTOR production** (`.github/workflows/publish-image.yml`) runs on pushes to `main`. To retry the latest commit, select **Run workflow** on `main`. A run for an older commit skips publish or deploy if `main` has advanced.

The workflow runs the full CI suite, publishes the commit SHA tag, and runs the image lab against its exact digest before deployment. It then deploys that digest to the web and worker services, verifies `/release.json`, and runs authenticated production smoke checks for Petani, PPL, and Admin. Only after these gates pass does it promote `latest` to the same digest. A failed candidate or production smoke leaves `latest` on the last promoted image. The GitHub package is public and gets its initial GitHub Actions access from the publishing repository. The VPS helper runs the existing forward migration and schema preflight before replacing the services.

The `production` GitHub environment must contain these protected secrets before SSH deployment is attempted: `SMOKE_FARMER_EMAIL`, `SMOKE_FARMER_PASSWORD`, `SMOKE_OFFICER_EMAIL`, `SMOKE_OFFICER_PASSWORD`, `SMOKE_ADMIN_EMAIL`, and `SMOKE_ADMIN_PASSWORD`. Its variable `SMOKE_EXPECTED_DATASET` must be `vector-web` for the legacy database or `vector-web-jury-2026` for the jury database. The workflow fails its pre-SSH check if any value is missing or invalid. Use the three existing demo accounts and keep their secrets restricted to the protected `production` environment.

Set `VEKTOR_EXPECTED_DATABASE` and `VEKTOR_DATASET_ID` in the application deployment environment to the database name and its stable data identity. Use `vector-web` for the legacy dataset and `vector-web-jury-2026` for the jury database. The migration runner compares `DATABASE_URL`, the connected database, and `VEKTOR_EXPECTED_DATABASE`; for database `vector_web_jury`, it also requires the jury dataset ID. It checks PostGIS, the required migration and schema, then probes the app role's read permissions before the deploy helper replaces containers.

The deploy job uses the `production` GitHub environment restricted to `main`. Ansible installs the VPS helper and restricted SSH key. See the [infrastructure runbook](https://github.com/Alfian57/server-infrastructure/blob/main/projects/lomba/apps/vector-web/README.md) for initial setup and recovery.

## Git repository model artifact

The 54 MiB ONNX file and its label map are tracked in `models/plant-disease`, outside `public/`; Next.js serves them only to the server runtime. GitHub Actions verifies both SHA-256 values against `manifest.json` in the ONNX job. The model currently exceeds GitHub's 50 MiB advisory threshold but remains below its per-file 100 MiB hard limit, so it is committed as a regular Git object per the selected repository strategy. The source checkout did not include an explicit model license; redistribution outside the project requires that license to be established.
