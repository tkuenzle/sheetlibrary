# Recording import

From `services/audio-import`, run `modal run image.py` with Python 3.11 and
`modal==1.7.0` to load all four models on an L4. This uses billed compute
but needs no recording. `image.py` pins the model files by checksum or
source revision. Spleeter runs on CPU in its own environment; NeMo and
the music tools share PyTorch 2.7.1.

`just audio-test` runs the CPU tests from the repo root without Modal credentials.
The generated chord and bass test also needs librosa. To include it, run
`python -m unittest test_music` from this directory in a Python 3.11 environment
with `requirements.txt`, `librosa==0.10.1`, `scipy==1.13.1`, `soundfile==0.13.1`
and `setuptools<81`. It uses no model weights.

## Deployment and storage

Use the `tkuenzle` workspace so both deployments share its monthly credits.
Set a workspace spend limit in [Usage & Billing](https://modal.com/settings/usage).
The spend limit is after credits; the usage limit is before credits. The cap
also covers experiments in `main`. One song uses a single L4 container for at
most 20 minutes.

Create these two [Modal environments](https://modal.com/settings/workspace-management/environments/all).
Choose **Restricted** with **No Access** as the default member role. This
blocks cross-environment access from running functions. Keep `main` for experiments.

| Modal environment         | GitHub environment | Cloudflare Worker      |
| ------------------------- | ------------------ | ---------------------- |
| `sheetlibrary-preview`    | `preview`          | `sheetlibrary-preview` |
| `sheetlibrary-production` | `production`       | `sheetlibrary`         |

For each row:

1. Under [Service Users](https://modal.com/settings/workspace-management/service-users),
   create a separate service user named after the Modal environment. Copy `MODAL_TOKEN_ID` and
   `MODAL_TOKEN_SECRET` into **Settings → Environments → the matching GitHub
   environment → Environment secrets**. The secret is shown only once. In
   Modal, choose **Configure environments** and give the user **Contributor**
   access to the matching Modal environment only. CI checks that the token
   can see just that environment in `tkuenzle` before it deploys.
2. Under [Proxy Tokens](https://modal.com/settings/proxy-auth-tokens), create
   a new token scoped to the matching Modal environment only. Check the scope
   under **Manage Environments**. In Cloudflare, open
   **Workers & Pages → the matching Worker → Settings → Variables and Secrets**.
   Set `AUDIO_PROXY_KEY` to the proxy token ID (`wk-…`) and
   `AUDIO_PROXY_SECRET` to its secret (`ws-…`), both as **Secret**. Save and
   deploy. Each Worker signs job IDs with its existing `BETTER_AUTH_SECRET`
   and the signed-in user's ID.

`just deploy-audio` deploys `sheetlibrary-audio` before the Worker and passes
its URL to the next step as `AUDIO_URL` through `GITHUB_ENV`. Fork PRs skip
the preview job. To roll back, restore the old Worker first, then the previous
Modal deployment.

Only the current step goes into `audio-steps`. The job uses disposable scratch
space, no volume, and suppresses model output. Cancel terminates the container.
Closing the tab or reloading can leave a job running, but only the open dialog
can create a sheet. [Modal may retain function inputs and outputs](https://modal.com/docs/guide/security#data-retention),
including recordings and lyrics, for up to seven days, even after cancellation.

## Choosing the highlight threshold

On the ten private Spleeter/NeMo runs, `AUDIO_THRESHOLD=0.62` flagged 178
of 737 emitted chords (24.2%), including 65 of 195 apparent mistakes (33.3%).
Count an emitted **sung** chord as a mistake if its major/minor triad differs
from the transposed reference sounding there and no matching change occurs
within eight letters on the line. Instrumental chords count toward the
highlight budget, not the error estimate. This measures extra and wrong
chords, not missed changes or the earlier reference-to-answer comparison.
It meets the quarter-sheet limit but misses the three-in-four error goal:
even 0.80 flagged 430 chords for just 120 apparent mistakes.

## Models and credits

- Deezer [Spleeter](https://github.com/deezer/spleeter) 2.4.2, 4stems v1.4.0.
  Deezer's [paper](https://github.com/deezer/spleeter/blob/master/paper.md)
  lists the code and pretrained models under MIT.
- NVIDIA, [German Conformer CTC Large](https://huggingface.co/nvidia/stt_de_conformer_ctc_large/tree/9164ac4d203bcc52bcc492f2fce397d5f7283ecf),
  unmodified, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Used for word timing with [NeMo](https://github.com/NVIDIA/NeMo) 2.5.0
  (Apache 2.0).
- [Beat This!](https://github.com/CPJKU/beat_this) 1.1.0, `final0` (MIT).
- [ChordMini](https://github.com/ptnghia-j/ChordMini/tree/aa6e3a8d7b017f082fd2aaff9329d5c26af49c03),
  `btc_model_best.pth` (MIT).

See [the model comparison](../../docs/audio-import-models.md) for sources,
licence checks and the listening results.
