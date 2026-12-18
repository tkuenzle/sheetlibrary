# Sheet Library

A library for personal sheet music, starting with chord sheets.

Sheet Library is a web app for keeping your sheets in one place:

- **Library**: store and browse your chord sheets.
- **Editing**: write and edit sheets right in the app.
- **Collections and sets**: group sheets into collections, and put together ordered sets, e.g. for a gig or rehearsal.

Status: early development. The [milestones](https://github.com/tkuenzle/sheetlibrary/milestones) show where it's heading.

## Development

You need Node 24, [pnpm](https://pnpm.io), [just](https://just.systems) and Python 3.11 or later with `venv` for the recording tests.

```sh
just install                                        # install dependencies
pnpm --filter web exec playwright install chromium  # once, for end-to-end tests
just dev                                            # run the app at http://localhost:5173
just check                                          # run all checks, same as CI
just fix                                            # fix formatting and lint
just spec-check                                     # validate the OpenSpec specs and changes
```

Sign-in needs a secret locally, and photo import uses a fake model instead of GPT. Set both once:

```sh
printf 'BETTER_AUTH_SECRET=%s\nPHOTO_MODEL=fake\n' "$(openssl rand -base64 32)" > apps/web/.dev.vars
```

Locally, sign-in emails aren't sent. The dev server prints where it saved each one, with the link inside.

Recording import uses a fake service in development and browser tests. Pick `untitled.mp3` to try a recording without tags. See [recording import](services/audio-import/README.md) for the models and deployment.

## Photo benchmark key

The photo benchmark reads photos through `POST /api/benchmark/photo-import`, which takes only a benchmark key, never a session. Production and the preview each have one, kept as the Worker secret `PHOTO_BENCHMARK_KEY`. Set a new one with your wrangler login:

```sh
just benchmark-key            # production
just benchmark-key preview    # pull request previews
```

The recipe prints the key once; keep it in your password manager. Running it again replaces the key, and the old one stops working. Deploys need the key to be set. To try the endpoint locally, add `PHOTO_BENCHMARK_KEY=<any key>` to `apps/web/.dev.vars`.

Run `just` to see all recipes.
