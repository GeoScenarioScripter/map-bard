# Two October days on the Potomac · Night evidence edition

This format 0.3 project uses the night theme and OpenFreeMap Dark. See the
[atlas edition](../potomac-evidence/) for the shared story, observations,
source credits and interpretation limits. The [original night edition](../potomac-night/)
retains format 0.2.

From the repository root after `pnpm -r build`:

```sh
node packages/cli/dist/bin.js --project examples/projects/potomac-night-evidence explain point-of-rocks-change
node packages/cli/dist/bin.js --project examples/projects/potomac-night-evidence build --offline --out offline
```

Open `offline/index.html` in this directory and select an underlined figure
to inspect the station records offline.
