# Publishing, permission and community records

Implementation brief for [Stages 2–5](../community-hub.md#execution). These are
proposed defaults. Keep the first edition static. Add the service when
the first guest needs to publish.

## Publish from the package

**Local work stays local by default.** Continue using `init`, `add`, `lock`,
`check`, `preview` and `build --offline`. No background sync, account check
or telemetry in the CLI, compiler or standalone player. The first hub
submission uses a browser file review. Consider a separate, explicit CLI
upload command only after watching creators repeat the workflow.

1. **Prepare.** Show a version-aware checklist based on `mapbard --json capabilities`.
   Accept supported 0.2 and 0.3 plain-file projects with fresh locks.
   Test a released 0.5.0 installation on a 0.2 project and a pinned workspace
   build on the 0.3 atlas. Name the required build for every recipe. Reject
   unknown formats with a diagnostic, path and remedy. Offer a non-destructive
   migration guide when supported.
2. **Review locally.** Read the manifest, story, lock and explicitly referenced
   local files. Show names, sizes, fields, source notices, sample records,
   geographic precision, calculated evidence and the intended public payload.
   Exclude secrets, unreferenced files, build products and project history.
   Get explicit confirmation before sending selected files. A creator with
   confidential rows must prepare a separate, cleared input, relock and check
   locally. Decline hosting if the reader would receive restricted material.
3. **Rebuild in isolation.** Accept data and declarations only. Validate paths,
   types, schema versions, semantic references, lock freshness, media and
   budgets again on the server. Use a pinned compiler and renderer via public
   package exports in a disposable worker without credentials or network.
   Reject remote dependencies for the first hosted format. Cap input and
   expanded sizes, CPU, memory, run time and concurrent jobs. Run offline
   browser checks. Never run uploaded HTML, JS, plugins or install scripts.
4. **Preview privately.** Show the actual hosted candidate on desktop and
   phone, including data disclosure, poster, credits, warnings and terms.
   Resolve errors before review. The author confirms the exact build.
   An editor approves it or returns diagnostics and a note. Changed bytes
   require a fresh review. No draft, failed build or pending preview in
   public storage, search, link unfurls or public caches.
5. **Publish an edition.** Promote atomically. Keep a stable work address and
   immutable edition content with a mutable availability state. Record the
   parent, source and artifact hashes, project and compiled versions, build
   tools, checks, credits and terms snapshot. A correction creates a new
   edition and change note. Retries deduplicate. A failed update leaves the
   current edition live.

The [atlas builder](../../examples/scripts/build-atlas.mjs) already shows how
to assemble a trusted offline build. The [renderer payload](../../packages/renderer/src/compiled.ts)
includes source features, derived data and evidence. At `7877f05`, **24 of
50** atlas data declarations lack `attribution.license`, including ten
MapBard grids. Counted across `resources.data` in the ten
[listed projects](../../examples/atlas/editions.mjs). This flags missing
metadata. Review actual rights separately for the story, data, maps, fonts,
models, media, stills and each proposed use. A credit or public URL alone
does not clear a use. Keep uncertain material local pending review.

## Keep the reader separate

Use one private TypeScript workspace, proposed as `packages/hub`, with
server-rendered HTML, CSS, small browser modules and static catalog output.
Start with filesystem fixtures. For contributions add one Node application,
a relational database for accounts, permissions, search and jobs, a private
artifact store and an isolated worker. Use a transactional publish job and
ordinary database search before adding more services. Prefer self-hostable
components under the repository’s dependency policy. Record exact versions
and licenses at selection. No required third-party key or model.

- **Identity.** Invite-only local accounts for the beta with a maintained
  authentication library, revocable sessions, explicit recovery and separate
  creator, editor and moderator privileges. Guests read without an account.
  Keep private account data apart from the public byline.
- **Contracts.** Version hub-only metadata and events with strict Zod schemas
  in the private workspace. Validate incoming writes and generated catalogs.
  Keep comments, ratings, grants and login data out of `story.json`,
  `mapbard.lock.json` and the published bundle. Changes to shared package
  contracts require coordinated schema, compiler, CLI and player work.
- **Addresses.** A proposed `/works/{work}` resolves the latest available
  edition. `/works/{work}/editions/{edition}/scenes/{sceneId}` opens the exact
  authored scene. Share this address from the player. Use stable IDs, never
  scroll pixels or array offsets. Pin comments, ratings, trails and grants
  to the edition. A missing scene offers the edition index. A removed
  edition shows a neutral notice. Never silently redirect a citation.
- **Playback.** Serve generated stories on a separate cookie-free origin.
  A hosted-only adapter validates a scene ID against the loaded edition,
  scrolls to its resting section after layout, confirms the active scene
  and releases control to normal [scroll tracking](../../packages/renderer/player/scroll.ts).
  Exchange only validated readiness, navigation and scene changes between
  expected frame and host origins. Test chapters, Back, resizing and rapid
  revisits. Keep `MAPBARD_CAPTURE` for QA. No player fork or capture controls
  in public navigation. Keep standalone `file://` playback unchanged.

## Permission to distribute

Treat visibility, hosting and reuse separately. Only publish after confirming
the right to serve every browser-visible byte. The default for a cleared
public edition is **read here and share its link**. Additional hub delivery
needs a documented basis for the exact action and all included material.
The hub’s controls govern what it serves. They cannot prevent copying
browser-visible bytes or override independent licenses.

| Requested use      | Default and scope                                                                               | Receipt or fallback                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Read and link      | Public, approved edition only. A trail references a link.                                       | Byline, edition and source credits. Use text when a preview image is uncleared.                                     |
| Repost a still     | Off. Select a cleared frame and permitted destination.                                          | Supply caption, credit and canonical scene link. Otherwise offer the link alone.                                    |
| Embed              | Off. Exact edition, named site, scope and optional end date.                                    | Serve a revocable hosted frame with attribution and an accessible link. Refuse other origins.                       |
| Distribute offline | Off. Separately clear all bytes for portable redistribution.                                    | Edition archive with checksums, notices and credits. State that delivered copies cannot be recalled.                |
| Adapt a recipe     | Enable per approved recipe. Specify the portions that can travel.                               | Versioned instructions or template, data requirements and credit. Omit underlying data unless separately cleared.   |
| Fork a project     | Off. Require permission for editable sources, assets, modification and intended redistribution. | Reviewed plain files, lock, parent edition, attribution and required terms. Recheck every child before publication. |

**One worked case.** A teacher requests the reef comparison for a class
website. Record the requester, edition, action, destination, purpose and
duration. Show any unresolved rights first. If cleared, the author can
approve only the named embed. The teacher receives a credited frame.
A request for the source rows or a different site still fails. A new
edition needs a new decision. If rights remain unclear, offer a public
link only when the original publication is cleared.

Store the decision maker, scope, terms version, supporting resource decisions,
timestamp, expiry and status. Respect applicable standing permissions.
Check at issuance and delivery, including direct artifact requests. On
withdrawal, stop future hub delivery where applicable, invalidate caches,
update search, trails, previews and embeds, notify affected partners and
review derivatives under their own terms. Preserve a minimal decision
history. Do not promise recall of copies already distributed.

**Moderation travels with the work.** Provide reporting for abuse, factual
concerns, sensitive locations and rights disputes. Allow mute, block and
thread closure. Rate-limit writes, reject self-votes, queue suspicious
activity and exclude invalid votes from aggregates. A moderator can
temporarily hide content, record reasons, notify the parties, hear an
appeal and restore it. Restrict case details to authorized reviewers.
Rehearse one emergency removal before accepting guests.

## Records that earn their keep

Use the records needed to operate the community. Start without a tracking
SDK or a research dashboard. Retain versioned evidence of **what people
could see**, **what they chose to do** and **what changed**.

| Record              | Minimum useful fields                                                                                                                          | Product use                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Publication         | Work, edition, parent, artifact hash, tool versions, scene IDs, checks, credit and terms revisions, availability dates                         | Reproduce an edition, attribute a remix and explain a correction        |
| Participation       | Internal actor ID, target edition and optional scene, action, server time, state and revision. Ratings include the question version and scale. | Return to a thread, update a vote, remove spam and find unanswered work |
| Editorial placement | Work, edition, issue or trail, position, surface and start/end                                                                                 | Distinguish a homepage feature from an unfeatured debut                 |
| Decisions           | Request or case ID, target, reviewer role, decision, scope, reason, timestamp, expiry and reversal                                             | Trace a grant, appeal or takedown                                       |

Give each change an ID, schema version and UTC timestamp. Deduplicate retries.
Keep current state and the minimal change history needed for corrections.
Separate private text and identity from counts. Use pseudonymous identifiers
internally. Restrict raw access, document retention and deletion per record
class before beta, honor deletion and export requests, and test that removed
content stays removed after restore. Do not collect precise reader location,
fingerprints, scroll traces or raw comment text for analytics.

**Weekly editorial review.** Start with three counts and always show the
denominator, period, exclusions and missing data. Exclude tests, seeded
examples, self-actions and removed spam. Break out staff responses and
featured work. Keep a versioned aggregate export with the query definition
and snapshot date. Suppress small groups in public reports.

1. **Debuts answered.** Of first publications with seven days of follow-up,
   how many received a non-author comment in that week? Read a sample for
   usefulness. A count alone cannot establish quality.
2. **Creators returning.** Of first-time creators with 30 days of follow-up,
   how many published another work or a substantive revision within 30 days?
   Separate revisions from new works. Exclude metadata-only edits.
3. **Credited reuse.** Of eligible requests decided this period, how many
   were granted? Show confirmed deliveries and published descendants
   separately. A permission grant is not proof of use.

**Paper later.** Community ratings are self-selected opinions. They cannot
establish factual accuracy, comprehension or causal effects. Keep production
records separate from the [M3 protocol](../experiment-readiness.md), held-out
tasks and blind reviews. Any later study needs its own prospective purpose,
consent, withdrawal path, access and retention review, versioned instruments
and sampling design. No automatic enrollment, retrospective repurposing of
private activity or research prompts in the reading flow.
