# MapBard community hub

Planned 2026-12-26 against `7877f05`. **Planning session 1.1A is complete.
Wave 1.2 comes next with two motion studies and a test with a guest project.** This is a
proposal for [M4 and the first part of M7](ROADMAP.md#milestones). No hosted
service, new package command or public release is implied.

## The first visit

Open on **The storm that gathered twice**. A line of light follows Beryl’s
track across the illustrated Caribbean. Open the circle and the story fills
the window. At **A bend in the Gulf**, send just that scene to someone.
They can read it without joining, sign in to ask how the turn was mapped, then follow
the author’s recipe to tell a different story about a place they know.
When they publish, both works credit and lead readers to one another.

Build **a place to discover and make map stories**. Give a scene its own
address, an author, a conversation and, when permitted, a way to learn from
it. That makes a single beautiful moment useful to a reader, a creator and
a publisher. Keep the package independently useful from install to offline
publication. Only contributing or saving work on the hub requires an account.

| Decision                   | Recommendation and trade-off                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First release              | A curated, playable atlas with scene links, creator pages and recipes. It has a reason to visit on day one, even with no members. Defer accounts until the reading experience earns them. |
| First contributors         | Invite package users to publish from their own folders. Give every debut a real editorial response. Limit intake to what the editors can review.                                          |
| First social unit          | A note on a specific scene and edition. Add a simple story rating, private saves and curator-made trails. Give newcomers space independent of vote totals.                                |
| First distribution partner | An educator or newsroom can request one credited embed for a named site. Offer portable copies and editable projects as separate choices.                                                 |
| Later                      | A versioned asset exchange stays in M7. Defer a browser editor, paid marketplace, direct messages, live multi-user editing, autoplay feed and personalized ranking.                       |

Read the [experience storyboard](community-hub/experience.md) for the competing
directions, motion, community program and product measures. The
[publishing design](community-hub/publishing.md) covers the package boundary,
permissions and the small set of records worth keeping.

## Starting point

The [World atlas](../examples/atlas/README.md) has ten projects, 40 scenes
and 78 calculations. The [edition list](../examples/atlas/editions.mjs),
[illustrations](../examples/atlas/covers.mjs) and [offline builder](../examples/scripts/build-atlas.mjs)
give us a launch collection. The illustrations have project-specific code.
A new creator should be able to make an equally attractive cover without writing code.

- Keep all ten for local design tests. Nominate Beryl, the reef and East Asian
  ports as flagships for movement, comparison and depth. Keep M4’s **≥85/100
  per flagship** [owner rubric](visual-engine.md#quality-bar), visual QA and
  reusable recipe. Scores and clearance are still outstanding. Choose another
  cleared flagship if needed.
- [The renderer](../packages/renderer/src/compiled.ts) exposes active scene and
  progress. Its seek hook is capture-only. Public scene navigation needs a
  supported hosted path. A publication also contains the actual GeoJSON.
  Hiding a download button cannot keep those attributes private.
- The [released 0.5.0 baseline](m2-v4/4.4A.md#npm-release) and this workspace’s
  [0.6.0 CLI](../packages/cli/package.json) differ. Test an installed package
  user alongside the atlas. Keep [M3 Stage 3](experiment-readiness.md) open
  and separate. Paper runs, a new evaluation freeze and M5–M6 are outside
  the critical path.

## Execution

Follow the [V3 convention](m2-v3.md#how-this-plan-is-organised-stages-waves-sessions).
Stages and their waves run in order. A solo A belongs to the lead. Letters
within a parallel wave start together, one session per subagent and worktree
from the same verified integration SHA. Use `codex/hub-<id>-<slug>` and
`codex/spike-hub-<id>`. Leave existing worktrees intact. Keep spikes separate.

Before branching, the lead freezes shared types, fixtures, routes and file
ownership. Each session owns the named area, its tests and its own
`docs/community-hub/<id>.md` as-built note with commands, evidence, omissions,
decisions and commit. Report collisions to the lead. Commit locally. The
lead merges production sessions in letter order, checks the combined tree,
reruns timing alone, logs one STATUS line per wave and records the next SHA.
Only the stage outcomes and named owner reviews below govern progression.
Push, deploy, publish packages or contact contributors only on request.

| Stage                                                           | Waves                     | What we can show at the end                                              |
| --------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------ |
| [1. Art direction](#stage-1--art-direction)                     | 1.1 A → 1.2 A/B/C → 1.3 A | Two moving alternatives and a chosen direction that works for a newcomer |
| [2. Atlas preview](#stage-2--atlas-preview)                     | 2.1 A → 2.2 A/B/C → 2.3 A | A shareable edition worth visiting before signup exists                  |
| [3. Creator publishing](#stage-3--creator-publishing)           | 3.1 A → 3.2 A/B/C → 3.3 A | An invited creator publishes and revises a real project                  |
| [4. Community beta](#stage-4--community-beta)                   | 4.1 A → 4.2 A/B/C → 4.3 A | Readers respond, curators connect works and authors return               |
| [5. Distribution and launch](#stage-5--distribution-and-launch) | 5.1 A → 5.2 A/B/C → 5.3 A | One permitted reuse from request through credit and withdrawal           |

## Stage 1 — Art direction

### Wave 1.1 — Frame the decision

**1.1A · Lead.** Own this plan, its two companion briefs, roadmap and status.
Review desktop and phone atlas captures, the builder, player and package
tests. Set the comparison task and [visual targets](community-hub/experience.md#review-the-motion).

**As built.** The 11 atlas tests passed. Built a fresh atlas with
`node examples/scripts/build-atlas.mjs out/hub-plan-atlas` and ran
`node examples/scripts/check-atlas.mjs out/hub-plan-atlas out/hub-plan-review`.
Playwright checked ten covers at four sizes. The reef and electricity
access projects retain phone text-length warnings. Two concept studies
used captured stills of Beryl, totality and the reef. The live transition,
guest cover, hardware timing and owner review remain for Waves 1.2–1.3.

### Wave 1.2 — Compare the openings and test a guest project

Use independent local studies. A and B each show Beryl → reef → scene link →
return, on desktop and phone. C tests the limit of both approaches. No APIs,
sign-in screens or new renderer features in these studies.

| Session  | Owns                                | Bring to review                                                                                                                                                                                                                            |
| -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1.2A** | Atlas opening study                 | The illustrated rim opens into a real reading frame. Show the track reveal, interrupted transition, return and still version.                                                                                                              |
| **1.2B** | Screening room study                | A sequence of wide, playable scene excerpts with a filmstrip. Show why a second story earns a click, including touch and keyboard.                                                                                                         |
| **1.2C** | Creator cover and feasibility study | Use a project outside the ten, such as [migration flows](../examples/projects/migration-flows/). Compare a chosen frame with an automatically composed poster. Inventory rights gaps, entry bytes and which scene links can land reliably. |

### Wave 1.3 — Choose the opening

**1.3A · Lead and owner review.** Compare recordings under the same conditions.
Test a cold open, quick reversal and a slow phone. Pick one home, one
transition and one fallback. Record what to cut and why. Start with the
atlas opening as favorite and keep the filmstrip for the story page if it
makes scenes easier to share.

**Done when** the owner has selected a direction from moving and reduced-motion
examples, a non-atlas cover holds up beside the originals, and the handoff
names the poster, loading, ready, interrupted, failed and return states.

## Stage 2 — Atlas preview

### Wave 2.1 — Establish the public read path

**2.1A · Lead.** Create the private hub workspace, entry points, dependencies,
design tokens, versioned Zod catalog, URL contract and shared fixtures.
Prove one offline project can open at a hosted scene and resume ordinary
scrolling. Set the supported navigation adapter here before others branch.
Record the review status of each candidate and the public allowlist.

### Wave 2.2 — Build the first edition

| Session  | Owns                                                       | Demonstration                                                                                                                                                                                                                                                  |
| -------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.2A** | Home, collection, search and motion styles                 | Selected opening, browse by place, topic or technique, a curated trail and a working list with motion disabled. Back restores focus and scroll.                                                                                                                |
| **2.2B** | Story reader, hosted adapter and share UI                  | Enter a real scene from a cold link, inspect evidence, share a different scene, open sources, return. Test missing ID, unavailable WebGL and a long phone sheet.                                                                                               |
| **2.2C** | Catalog generator, poster assets, creator and recipe pages | Produce credited link previews and stills only from cleared inputs. All ten local entries resolve. Three recipes include source guidance, skill references and an installed-version check. Prepare the reciprocal link from the package quickstart for launch. |

### Wave 2.3 — Rehearse a share

**2.3A · Lead and owner review.** Run the [preview checks](#verification)
on the combined build. Open a copied scene in a clean browser, then get to
the author, recipe and next story. Score the flagships separately from
the hub design. Review first-screen and phone recordings with the owner.
Prepare a static, public-safe edition and a rollback to the prior catalog.

**Done when** every local scene link lands on its named scene, three cleared
flagships meet M4’s bar, only permitted work and previews enter the public
build, and the owner accepts the reading experience. This is the **first
independently releasable slice**. It can stay local while hosting is decided.

## Stage 3 — Creator publishing

### Wave 3.1 — Define one contribution

**3.1A · Lead.** Establish the [publication contract](community-hub/publishing.md#publish-from-the-package),
invite identity, roles, migrations, storage boundaries, job lifecycle, baseline
display terms and decision records. Own shared API routes, adapters and
fixtures for a valid project, a leak, a rejected build and a second edition.

### Wave 3.2 — From folder to byline

| Session  | Owns                                                      | Demonstration                                                                                                                                                                               |
| -------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.2A** | Local preparation, file picker, compatibility guide       | Show exactly what leaves disk. A clean installed CLI project and a workspace atlas project pass. An unsupported version, stale lock or sensitive property gets an actionable remedy.        |
| **3.2B** | Isolated build worker, artifact store and reader delivery | Rebuild with trusted packages, inspect output, enforce limits, capture previews and serve only the selected release. Duplicate jobs and partial failures leave the previous release intact. |
| **3.2C** | Creator studio, public profile and editorial queue        | Choose cover and opening scene, describe a technique, preview phone and desktop, confirm public contents, submit, request changes, approve, revise or withdraw.                             |

### Wave 3.3 — First guest issue

**3.3A · Lead.** Rehearse as creator, editor and visitor in distinct sessions.
Run an installed-package submission outside the workspace. Test a correction
and rollback against a saved scene link. Exercise reporting, private drafts,
removal, cache expiry and restore. Prepare the first invitation and a short
guide using the mistakes observed.

**Done when** a fresh account can publish without a repository change, the
reviewer can refuse or withdraw a work, older links retain their meaning,
and the restricted-data fixture is absent from every public surface.

## Stage 4 — Community beta

### Wave 4.1 — Define participation

**4.1A · Lead.** Freeze note, rating, save, follow, trail, notification and
report contracts. Define visibility, block rules, correction history,
deletion, aggregate queries and abuse fixtures. Write the short community
rules and assign moderation coverage before opening participation.

### Wave 4.2 — Make a response useful

| Session  | Owns                                              | Demonstration                                                                                                                                                  |
| -------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **4.2A** | Scene discussions, author replies and corrections | Ask a question on the reef comparison, return to that scene from the reply and see the correction on a later edition without moving the old thread.            |
| **4.2B** | Ratings, saves, trails, follows and discovery     | Update or remove one rating, make a private reading list, publish a credited sequence and find a first-time author without votes.                              |
| **4.2C** | Activity inbox, safety tools and record export    | Deliver one reply notification, respect mute and block, handle a report and appeal, remove a spam vote and reproduce the weekly counts from permitted records. |

### Wave 4.3 — Host the first program

**4.3A · Lead.** Rehearse the [opening program](community-hub/experience.md#give-people-a-reason-to-return)
with distinct test roles and empty states. For an authorized beta, run it
with invited creators and record what actually happened. Review unanswered
debuts, moderation load, revisions and repeat creators. Keep rehearsal and
live figures separate.

**Done when** a newcomer can find a work, rate it, discuss a scene, receive
a useful reply and follow the author. An editor can handle abuse and reverse
a mistaken action. Withdrawal propagates through trails, inbox and discovery.

## Stage 5 — Distribution and launch

### Wave 5.1 — Agree on what travels

**5.1A · Lead.** Define the [permission matrix](community-hub/publishing.md#permission-to-distribute),
grant checks, attribution receipt, expiry and takedown fixtures. Prove a
denied request stays denied through a direct URL. Start with a named-site
embed. Keep every other delivery action independently switchable.

### Wave 5.2 — Give credit in both directions

| Session  | Owns                                                              | Demonstration                                                                                                                                                        |
| -------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **5.2A** | Request and decision screens, author controls and history         | A teacher asks to embed one edition. The author limits scope, grants or declines and later stops future delivery. Sites, dates and terms are readable on both sides. |
| **5.2B** | Embed delivery, offline archive and attribution                   | A permitted host displays a credited scene. A different host fails. A separately permitted archive opens offline. Test expiry, caches and withdrawn editions.        |
| **5.2C** | Recipe and editable-project export, remix attribution and lineage | Use a cleared recipe with new data, rebuild locally and publish a child linked to the exact parent. A restricted resource prevents a full project download.          |

### Wave 5.3 — Launch review

**5.3A · Lead and owner review.** Trace one creator → reader → partner →
credited return, then revoke access. Verify backups, removal, support ownership,
cost per build and per served story, traffic limits and read-only rollback.
Review recordings and the first community report. Decide which delivery
options to open, whom to invite next and whether the asset library is warranted.

**Done when** the owner has reviewed the running candidate, permission cases
and operating limits. Demonstrate one successful distribution and one refusal,
including credits, accessible fallback, expiry and the limits of recall.
Record local readiness, live deployment and adoption separately.

## Verification

- **Every production wave.** Build, tests and lint on the merge. Use the
  repo’s pinned pnpm. Add package smoke when packaging changes. Keep
  [atlas regressions](../tests/atlas.test.mjs) and the original offline
  [gallery check](../examples/scripts/check-atlas.mjs) passing in a fresh
  output directory. Ordinary tests use local fixtures and no external network.
- **Visual waves.** Build the examples. Inspect Playwright screenshots and
  recordings, verify keyboard and touch, test reduced motion, errors and
  slow loading. Follow the [motion review](community-hub/experience.md#review-the-motion).
  Run `check --visual --network offline` for affected stories. Separate
  hardware timings from headless screenshots and phone emulation.
- **Hosted waves.** Test two unrelated accounts, an editor and a guest,
  including direct resource requests, search, cached previews, blocked users,
  retries, deletions and backup restore. Before a public release, run the
  relevant CI, installation and visual suites on the final revision. Report
  unrun checks, unverified devices and outstanding rights explicitly.
