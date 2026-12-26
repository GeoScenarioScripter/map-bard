# Community hub · delivery plan

**Revised 2026-12-26. Next is 1.2A, the independent repository handoff.**
Build the community as a separate product. Use `mapbard-hub` as the proposed
repository name. **Strata** is a working name for design studies only. No name,
remote, domain or launch has been claimed.

The [repository brief](community-hub/repository.md) defines the handoff and
package boundary. The [design brief](community-hub/experience.md) sets the
visual direction. The [publishing brief](community-hub/publishing.md) covers
permissions, moderation and records. These four files travel together.

## The first visit

A long strip of Caribbean coastline in milky porcelain floats over cobalt
glass. A hot pink line bends through the islands. Pull the layers apart to
see the course of Hurricane Beryl. Choose **A bend in the Gulf**. The camera
squares up, the sculpture gives way to the author's work and the story
takes over. Below it, discover who made it and how to tell a story of
your own.

The home is a changing exhibition of community work. Its first job is to
make a stranger curious enough to open a story. Its second is to give
that reader a reason to remember the creator. A newcomer gets the same
art direction as a featured author. Make the link between the original
scene, a response, a reusable technique and a credited adaptation visible.

| Decision            | Recommendation                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public preview      | Lead with one kinetic work, an open index of stories, bylines, trails and recipes. Reading and sharing links need no account.                      |
| Creator invitations | Accept work made locally. Give each debut an editorial response and keep intake within the team's ability to review.                               |
| Participation       | Discuss one scene on one edition. Offer optional ratings, private saves, follows and public trails. Keep room for people without votes.            |
| Distribution        | Try a credited embed on one approved site. Treat a portable copy and an editable project as separate choices.                                      |
| Later               | Consider an asset exchange after credited reuse works. Defer payments, direct messages, a browser editor, autoplay feeds and personalized ranking. |

## Starting point

Ten example stories, 40 scenes and 78 calculations are available for
evaluation in the MapBard source project at `7877f05`. Retain the stories
as content candidates. **Start the interface from a blank canvas.** Retire
both earlier homepage studies and the circular covers, split hero, blue
and amber styling, serif titles, carousel and filmstrip. The original
offline example remains intact in its own project.

Use a cleared subset as independent fixtures. Try Beryl for a time path,
the reef for comparison and ports for depth. Include a debut with no
bespoke artwork. The hub has its own quality review and delivery schedule.
No package milestone, research freeze or unpublished build is a prerequisite.

## Execution

Stages and waves run in order. The lead runs solo sessions. Inside a parallel
wave, one subagent per letter works in its own worktree from the same verified
hub commit. Use `hub/<id>-<slug>` and `spike/hub-<id>`. No hub development
branches or worktrees in the package repository.

The lead fixes file ownership, shared types, fixtures and interfaces before
branching. Each session owns the named area, tests and a separate
`docs/community-hub/<id>.md` as-built note with commands, results, omissions
and commit. Report conflicts to the lead. Commit locally. Keep studies on
their branches. The lead merges production sessions in letter order, checks
the combined tree, reruns timings alone, logs one hub STATUS line per wave
and records the next SHA. Use the stage outcomes and named owner reviews
below. Push, deployment and external invitations require a separate request.

| Stage                                                           | Waves                             | What to show                                                                          |
| --------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------- |
| [1. Art direction](#stage-1--art-direction)                     | 1.1 A → 1.2 A → 1.3 A/B/C → 1.4 A | Independent repository, two original animated studies and a newcomer test             |
| [2. Public exhibition](#stage-2--public-exhibition)             | 2.1 A → 2.2 A/B/C → 2.3 A         | A shareable first edition with a live 3D feature, fast fallback and creator discovery |
| [3. Creator publishing](#stage-3--creator-publishing)           | 3.1 A → 3.2 A/B/C → 3.3 A         | An invited creator publishes and revises a real project                               |
| [4. Community beta](#stage-4--community-beta)                   | 4.1 A → 4.2 A/B/C → 4.3 A         | Readers respond, curators connect works and authors return                            |
| [5. Distribution and launch](#stage-5--distribution-and-launch) | 5.1 A → 5.2 A/B/C → 5.3 A         | A permitted reuse from request through credit and withdrawal                          |

## Stage 1 — Art direction

### Wave 1.1 — Frame the decision

**1.1A · Lead, complete.** The original review verified the example projects
and explored two layouts using captured stills. The owner superseded both
directions and called for a separate platform. This revision records that
decision and resets the design review. Prior gallery checks provide evidence
about the source material only.

The revised Cutaway sketch tested separate Three.js meshes for ocean,
coast and storm track using a Caribbean subset of Beryl. The planning
preview opens a captured scene still. Chromium exercised layer separation,
return, reduced motion and six viewport widths from 320 to 1024 px. Both
fallback poses also worked with WebGL disabled. The sketch stays outside
the package. Rebuild the production study in the hub. Full player handoff,
hardware timing, physical phones and guest art remain unverified.

### Wave 1.2 — Establish the independent hub

**1.2A · Lead.** Follow the [handoff checklist](community-hub/repository.md#first-hub-commit).
Set up the sibling repository, transfer the plan and freeze a small fixture
set, a poster contract and the shared interaction task. Include a clean
checkout test with no MapBard checkout present. Review the proposed
[library shortlist](community-hub/experience.md#choose-the-smallest-useful-tools)
against license, accessibility and transfer costs. Keep the same content,
viewports and tasks for both studies.

### Wave 1.3 — Prototype the homepage in motion

Each visual study is a working vertical slice from entry to creator to story
and back. Design the phone composition from the first iteration. Record
the result with sound off, including a rapid reversal mid-transition.

| Session  | Owns                                              | Bring to review                                                                                                                                                                                                            |
| -------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.3A** | Cutaway study                                     | Generate a lit, layered Three.js sculpture from cleared geometry. Separate and reunite layers, open a scene and return to the same position. Include a static render from the identical camera.                            |
| **1.3B** | Night crossing study                              | Fly at grazing height along an illuminated path with a fixed reading surface. Demonstrate a distinct composition, bounded camera controls, native scroll and a phone cut.                                                  |
| **1.3C** | Guest work, compatibility and performance harness | Generate a poster for an unfamiliar project from reviewed inputs alone. Provide a repeatable cold-load, interruption, context-loss and reduced-motion harness. Compare a minimal canvas with one eligible registry helper. |

### Wave 1.4 — Select the visual system

**1.4A · Lead and owner review.** Run both studies through the same
[review](community-hub/experience.md#review-the-motion). Capture the guest
story in each. Show the poster and live result side by side. Select one
direction, name its strongest gesture and cut the effects that obscure
the work. Record the selected tools, measurements and remaining defects.

**Done when** the owner has seen the alternatives moving on desktop and
phone, chosen the design, and confirmed it also works for a new creator.
Document first paint, ready, interrupted, reduced motion, failure and return.

## Stage 2 — Public exhibition

### Wave 2.1 — Establish the read path

**2.1A · Lead.** Own hub entry points, design tokens, the initial static
render, strict catalog schema, route contract, approved asset manifest and
the transition between the hub and a separately hosted story. Prove one
real scene citation in a clean browser. Distinguish direct player entry from
the [scene preview fallback](community-hub/repository.md#what-crosses-the-boundary).
Freeze interfaces before branching.

### Wave 2.2 — Build the first edition

| Session  | Owns                                                            | Demonstration                                                                                                                                                                                |
| -------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **2.2A** | Homepage, 3D scene, materials and motion                        | Production version of the selected interaction. Progressive loading, accessible DOM actions, resource disposal and poster parity. Demonstrate a second contributor without per-story code.   |
| **2.2B** | Story page, scene links, share controls and reader handoff      | Enter from a cold URL, inspect evidence, open sources, share and return. Test unsupported navigation, missing ID, unavailable WebGL and long phone sheets.                                   |
| **2.2C** | Explore, search, profiles, trails, poster generator and recipes | Browse by place, topic and technique. Restore list position. Generate cleared previews for social links. Each recipe names compatible tools and credits. Showcase a debut beside a flagship. |

### Wave 2.3 — Rehearse discovery and sharing

**2.3A · Lead and owner review.** Run [verification](#verification) against
the assembled site. Follow a share from a clean browser to the creator,
recipe and another work. Compare first-screen recordings with the selected
prototype. Prepare a static public edition and rehearse rollback.

**Done when** three cleared works from different story types are discoverable,
every listed scene resolves to the promised experience, and the owner
accepts the complete journey in both motion modes. A hub deployment needs
no npm release. This is the **first independently releasable slice**.

## Stage 3 — Creator publishing

### Wave 3.1 — Define one contribution

**3.1A · Lead.** Establish the [publication contract](community-hub/publishing.md#publish-from-the-package),
invite identity, roles, migrations, storage boundaries, job lifecycle, baseline
display terms and decision records. Own shared API routes, adapters and
fixtures for a valid project, a leak, a rejected build and a second edition.

### Wave 3.2 — From folder to byline

| Session  | Owns                                                      | Demonstration                                                                                                                                                                               |
| -------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **3.2A** | Local preparation, file picker, compatibility guide       | Show exactly what leaves disk. Submit a project built with the supported installed CLI. An unsupported version, stale lock or sensitive property gets an actionable remedy.                 |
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

- **Every production wave.** In a clean hub checkout install from the hub
  lockfile, build, test and lint. Test with reviewed local fixtures and
  network access disabled after install. Verify the hub deploys and rolls
  back without a package checkout, release token or matching source branch.
- **Visual waves.** Build real examples with the supported installed tool.
  Inspect Playwright screenshots and recordings. Verify keyboard and touch,
  reduced motion, failure and slow loading. Follow the
  [motion review](community-hub/experience.md#review-the-motion). Separate
  hardware timing from emulation and headless checks.
- **Hosted waves.** Run the [compatibility checks](community-hub/repository.md#release-independence)
  and test two unrelated accounts, a moderator and a guest. Include direct
  resource requests, search, cached previews, blocked users, retries,
  deletion and backup restore. Report unrun checks, unverified devices
  and outstanding rights explicitly.
