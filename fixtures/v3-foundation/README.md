# Synthetic V3 foundation fixtures

All coordinates, readings and credits in this folder are synthetic.
The original panel and test data are dedicated under CC0-1.0. The
example.org credit is a placeholder and never needs to be fetched.

Copy `project/` into a temporary directory. It is a locked ordinary
format 0.2 story with no registered models. Refresh the lock when
replacing its story with `story-particles.json` or `story-models.json`.
For model cases register one panel in the copy, using the matching
sidecar's `resource` row and placing the binary at `resource.path`.
Both GLBs use model ID `panel`. Each sidecar gives the expected SHA-256
digest and profile. The vertices are (0,0,0), (1,0,0), (0,1,0) in
metres, with UVs (0,0), (1,0), (0,1), indices 0,1,2 and a 2×2 RGBA
texture with four opaque colours.

For compiled publication tests, call `buildFixture(base, options)`
from `builder.mjs` with the fresh successful compilation of the ordinary
story. Choose `kind` from `particles`, `models` and `mixed`. For the
last two supply `model` as the loaded model row. Its ID and digest must
already be present in the input snapshot. Mixed scenes include an arc
and two independent model bindings. Set `deckFirst` to reverse the
optional tiers' order of first use. This fixture builder has no
production entry point.

The particle specimen uses four slots per reach and a fixed domain
maximum of four. At the reference zoom, linear interpolation of the
observations gives weighted counts [4, 2], [3.5, 1.5], [3, 1] and
[2, 0] at fractions 0, 0.25, 0.5 and 1. The phase clock has no
role in these counts.

## Regenerate the GLBs

Use Node 20+ and the MIT meshoptimizer 1.3.0 encoder and decoder
already present after the frozen pnpm install. From the repository
root run

```sh
node fixtures/v3-foundation/generate.mjs node_modules/.pnpm/meshoptimizer@1.3.0/node_modules/meshoptimizer/index.js
```

The generator checks every encoded buffer against its decoded bytes
before writing. Verify the binary attributes with
`git check-attr text diff eol -- fixtures/v3-foundation/panel.glb`.
All three should be unset. Tests in
`packages/core/src/compile/foundation.test.ts` compare file hashes,
node indices, bounds, primitive counts and required extensions against
each sidecar.
