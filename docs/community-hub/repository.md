# One package, one independent platform

**Recommendation for [Wave 1.2](../community-hub.md#wave-12--establish-the-independent-hub).**
Start a sibling Git repository named `mapbard-hub` before building the first
homepage. The platform is a customer of the published software. The dependency
runs one way.

|              | MapBard package repository                                                                                    | Hub repository                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| User promise | Author, check, preview and publish plain-file map stories locally, including offline                          | Discover people and stories, publish to the community, discuss and distribute with permission                                         |
| Owns         | CLI, public libraries, project and lock formats, compiler, player, authoring skill, examples and package docs | Brand, domain, homepage, WebGL art, website, sign-in, profiles, catalog, hosted reader shell, workers, moderation, grants and records |
| Release      | npm versions, package compatibility and offline playback                                                      | Site deployments, data migrations, browser tests and rollback                                                                         |
| Operations   | Package CI, signing and publication credentials                                                               | Separate CI, deployment credentials, storage, incident response and access control                                                    |

The two products have different release clocks and different responsibilities
for personal data. A shared workspace would save a little fixture setup
but would make it easy to depend on an unreleased compiler or ship a website
dependency with a CLI. Independent repos cost an explicit compatibility test
and a deliberate dependency update. That is the trade worth making here.

Use separate navigation and contributor guides. On the hub, **Publish a
story** means submitting to the community. **Made with MapBard** can link
to the authoring documentation. The CLI needs no platform login, network
call, upload command or tracking. No homepage code or account model goes
into a story. Either product should work while the other is unavailable.

## First hub commit

1. Initialize a clean sibling, for example `D:\code\mapbard-hub`. Keep it
   outside the MapBard worktree and pnpm workspace. No fork, submodule,
   shared Git history, shared lockfile or source symlink. Decide remote
   visibility and hosting separately before sharing externally.
2. Transfer only `docs/community-hub.md` and the three briefs in
   `docs/community-hub/`, preserving paths. Record the source commit.
   Make the hub copy authoritative for subsequent waves. After verifying
   the transfer, leave the package roadmap a pointer to the new home and
   archive the original plan as a handoff. No two active copies.
3. Give the hub its own README, contributor rules, STATUS, private root
   manifest, pinned package manager, license inventory, tests and CI.
   Keep the initial layout small. Start with `web/`, `contracts/` and
   `fixtures/`. Add `server/` and `worker/` when contributions begin.
   Framework and UI libraries belong only in the hub.
4. Build an independent fixture set from cleared projects. Record source
   revision, permission, credit and content hash per input. Include a small
   released-format story, a blocked resource, a missing scene and an
   unsupported format. Use cleared stills when a showcase needs a newer
   toolchain. Keep the rest of the package repository, evaluation files,
   generated galleries, author credentials and private submissions out.
5. Demonstrate a cold checkout on a machine without the package source tree.
   Build the home with the network blocked after installation. Record the
   selected fixtures, supported versions, commands and next base SHA in
   the hub. Subsequent session notes and logs stay there.

## What crosses the boundary

```text
Creator's machine                  Hub
plain project → local CLI          reviewed files → isolated build worker
        │                             ↑                    │
        └── standalone site       pinned npm tool          ↓
            works on its own                    versioned story origin
                                                           ↑
                                     hub catalog → reader shell
```

- **Tooling.** Only the build worker or a local fixture preparation job
  installs exact released npm versions. Prefer the CLI and its JSON
  diagnostics. Use documented public exports for a demonstrated gap.
  No Git branch dependencies, private imports, sibling paths or workspace
  links to MapBard. Never use the paper's frozen artifacts as a production
  toolchain.
- **Input.** An author explicitly selects a project, story, lock and cleared
  resources. The [submission review](publishing.md#publish-from-the-package)
  precedes upload. Project IDs are local to one author. The hub assigns
  work and edition IDs. Its strict versioned catalog records byline, permitted
  assets, title, scene IDs, permissions and optional presentation settings.
  Never write hub metadata into an authored project or its lock.
- **Output.** Serve a trusted build unchanged on an isolated story origin.
  Keep a digest and verification report with the edition. Generate display
  assets and optional 3D geometry separately from approved inputs. Treat
  these as derivatives subject to review, including geometry that may
  reveal locations. A visual redesign does not rebuild archived stories.
- **Navigation.** The hub owns the canonical work, edition and scene URLs.
  Direct entry into the player requires a documented capability in the
  pinned release. Where absent, the scene URL shows the exact credited still
  and caption, or a text citation, plus **Open full story**. Show the
  scene's title and position. Label previews accurately. Never infer a
  running scene by scraping an iframe, injecting code, simulating scroll
  or enabling a capture hook. A general deep-link capability can be
  proposed upstream and adopted after release. It cannot block the hub.

## Release independence

At planning time, the recorded npm baseline is 0.5.0 with 0.2 projects.
The ten showcase projects use 0.3 in a newer development checkout. Verify
the published versions and declared capabilities at bootstrap. Do not infer
support from a version number alone.

| Hub test                                                         | Expected result                                                                                                                                                            |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean installation of a pinned release and known supported input | Worker validates, builds offline and provides readable credits. Site displays the expected edition and a working full-story link.                                          |
| Newer project or unavailable player feature                      | Provide a precise compatibility message before upload. Keep an unsupported project out of the live queue. Cleared editorial stills can be previewed independently.         |
| Candidate package upgrade                                        | Compare old and new builds for known inputs, diagnostics, credits, scene links, screenshots and offline requests. Record the tested matrix and switch only the worker pin. |
| Rollback, worker outage or registry outage                       | Existing editions continue from stored artifacts. Pause new builds if necessary. Recover the prior worker without changing old links.                                      |
| Site redesign, account deletion or platform outage               | No package release, altered project files, lost local reading or new requests from an offline story.                                                                       |

Route format and general player issues to MapBard with a minimal reproducer.
Route publishing policy, discovery, animation and hosting issues to the
hub. Do not share production data or credentials between the repositories.
