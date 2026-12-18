# List available recipes.
default:
    @just --list

# Install dependencies.
install:
    pnpm install

# Start the web app locally, with the local database up to date.
dev: migrate-local
    pnpm --filter web dev

# Apply the database migrations to the local database.
# --config: after a build, wrangler reads the build output's config, which has no migrations folder.
migrate-local:
    CI=true pnpm --filter web exec wrangler d1 migrations apply DB --local --config wrangler.jsonc

# Build all packages and apps.
build:
    pnpm -r --if-present run build

# Format all files.
fmt:
    pnpm format

# Verify formatting without changing files.
fmt-check:
    pnpm format:check

# Run ESLint. Its typed rules need React Router's generated route types.
lint:
    pnpm --filter web exec react-router typegen
    pnpm lint

# Type-check the repo.
typecheck:
    pnpm typecheck

# Run unit tests.
test: audio-test
    pnpm -r --if-present run test

# Run the audio tests without Modal or model downloads.
audio-test:
    python3 -m venv .venv
    .venv/bin/python -m pip install -q -r services/audio-import/requirements.txt
    .venv/bin/python -m unittest discover -s services/audio-import

# Run end-to-end tests against the built app. They migrate a database of their own.
e2e:
    pnpm -r --if-present run e2e

# Run all read-only checks, same as CI.
check: fmt-check lint typecheck test build e2e

# Validate the OpenSpec specs and active changes in strict mode.
spec-check:
    OPENSPEC_TELEMETRY=0 pnpm dlx @fission-ai/openspec@1.14.3 validate --all --strict

# Update the agent skills listed in skills-lock.json. Re-adds each one, since `skills update` moves some to .agents/.
skills-update:
    #!/usr/bin/env bash
    set -euo pipefail
    for skill in $(node -p 'Object.entries(require("./skills-lock.json").skills).map(([name, s]) => `${s.source}@${name}`).join(" ")'); do
        DO_NOT_TRACK=1 pnpm dlx skills@1.7.2 add "$skill" --agent claude-code --yes
    done

# Fix everything that can be fixed automatically: formatting and lint.
fix: fmt
    pnpm lint --fix

# Initialize OpenTofu with the R2 state backend. Needs R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.
tofu-init *args:
    cd infra && tofu init -input=false {{ args }} -backend-config=backend.tfbackend -backend-config="access_key=$R2_ACCESS_KEY_ID" -backend-config="secret_key=$R2_SECRET_ACCESS_KEY"

# Show planned infrastructure changes. Needs CLOUDFLARE_API_TOKEN.
tofu-plan *args:
    cd infra && tofu plan -input=false {{ args }}

# Apply infrastructure changes. Needs CLOUDFLARE_API_TOKEN.
tofu-apply *args:
    cd infra && tofu apply -input=false {{ args }}

# CI: check the service user's access, deploy audio and pass its URL to the Worker deploy.
deploy-audio target:
    #!/usr/bin/env bash
    set -euo pipefail
    export MODAL_ENVIRONMENT="sheetlibrary-{{ target }}"
    python -m pip install modal==1.7.0
    # Refuse credentials for a different workspace or with access to other environments.
    python - <<'PY'
    import modal, os
    if modal.Workspace.from_context().hydrate().name != "tkuenzle":
        raise SystemExit("Expected the tkuenzle workspace")
    target = os.environ["MODAL_ENVIRONMENT"]
    if [env.name for env in modal.Environment.objects.list()] != [target]:
        raise SystemExit(f"Give the CI service user access to {target} only")
    PY
    cd services/audio-import
    modal deploy service.py --env "$MODAL_ENVIRONMENT" --tag "$GITHUB_SHA"
    url=$(python -c 'import modal; print(modal.Function.from_name("sheetlibrary-audio", "api").get_web_url())')
    [[ "$url" == https://*.modal.run* ]]
    echo "AUDIO_URL=${url%/}/" >> "$GITHUB_ENV"

# Build and upload a preview. Needs AUDIO_URL, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
preview alias:
    CLOUDFLARE_ENV=preview pnpm --filter web build
    # Applies the preview worker's URL settings (preview URLs on, no routes); versions upload doesn't.
    pnpm --filter web exec wrangler triggers deploy
    pnpm --filter web exec wrangler versions upload --preview-alias {{ alias }} --var "AUDIO_URL:${AUDIO_URL:?}" --var "PROBE_HASH:${PROBE_HASH:?}"

# Build, migrate and deploy to production. Needs AUDIO_URL, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.
deploy:
    pnpm --filter web build
    CI=true pnpm --filter web exec wrangler d1 migrations apply DB --remote --config wrangler.jsonc
    pnpm --filter web exec wrangler deploy --var "AUDIO_URL:${AUDIO_URL:?}"

# Set a new key for the photo benchmark endpoint in production, or the preview with `just benchmark-key preview`, and print it once. The old key stops working. Needs a wrangler login.
benchmark-key env="production":
    #!/usr/bin/env bash
    set -euo pipefail
    case "{{ env }}" in
        production) target="" ;;
        preview) target="--env preview" ;;
        *) echo "Usage: just benchmark-key [production|preview]" >&2; exit 1 ;;
    esac
    key=$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))')
    # The top level of wrangler.jsonc is production; CLOUDFLARE_ENV would pick the preview.
    unset CLOUDFLARE_ENV
    printf '%s' "$key" | pnpm --filter web exec wrangler secret put PHOTO_BENCHMARK_KEY $target --config wrangler.jsonc
    printf '\nNew benchmark key for {{ env }}, shown only this once:\n%s\n' "$key"

# Check that the site responds with a 2xx status.
smoke url="https://sheetlibrary.com":
    curl --fail --silent --show-error --output /dev/null --retry 5 --retry-delay 5 --retry-all-errors {{ url }}
