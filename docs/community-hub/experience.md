# The first minute in MapBard

Design brief for the [community plan](../community-hub.md). **MapBard Atlas**
is a working title. Keep the recognizable [illustrated covers](../../examples/atlas/covers.mjs).
Let the first gesture take a visitor inside one.

## Three ways in

| Direction               | What fills the screen                                                                                                            | Why someone returns                                                         | Weakness and decision                                                                                      |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **An atlas that opens** | A single illuminated map plate. The rim expands beyond the screen to reveal a playable story.                                    | Each issue has a different visual signature and a guest curator.            | Hard to art-direct at scale. Prototype as home and test an ordinary upload beside Beryl.                   |
| **A screening room**    | Wide scenes cut together by an editor. A strip of stills underneath lets the reader choose the next cut.                         | A short program can premiere a new author alongside a favorite.             | Cropping can hide the map key. Test as a rival home, then consider it for trails and the story page.       |
| **A shared worktable**  | A finished scene beside its recipe, with alternate takes by other authors. A reader can trace each version back to the original. | Authors can answer a specific visual problem and get credit for a solution. | Few remixes at launch. Start with a single “How this was made” link. Expand when real related works exist. |

An always-spinning globe would make these ten stories harder to scan and
use the graphics budget before anyone reads. Keep geography useful with
a place index and a small optional locator made from approved public extents.
Give the largest space to the work. Move membership, ratings and discussion
off the opening frame.

## Compose the opening

Use the atlas’s ink sea `#081930`, shelf blue `#183B59`, sea glass `#9CF9D2`,
paper white `#FCF9ED` and lantern amber `#FFBD65`. Let the selected plate
supply the accent after a contrast check. Keep colors inside a story under
the author’s control. Use the bundled OFL Source Serif 4 for headlines
(72–88 px wide screens, 36–44 px phones) and Inter for controls, credits
and prose (16–20 px). Left-align text with a clear margin. Keep the
intro within three short lines when possible.

Desktop, opening study A. The circle can extend past the right edge as long
as its labels and destination stay visible. The next work peeks up from below.

```text
MapBard        Explore     Trails     Make a story              Search

                                                  .--------.
Caribbean Sea    June – July 2024              .-'          '-.
The storm that                               /  Texas          \
gathered twice                              |     ╰─╮           |
                                            |       ╰───●────── |
Follow Beryl from the Atlantic               \       Carriacou  /
to the Texas coast.                            '-.          .-'
                                                  '--------'
[Read story]     World atlas                           Next story

Where paths diverge            The last minutes of daylight     …
```

Study B puts the reader one step closer to a scene. On phones, keep the
current scene dominant and show the next thumbnail at the edge. Place
the title and action below the art. Give the reader a visible list alternative.

```text
MapBard                                           All scenes
┌──────────────────────────────────────────────────────────┐
│                    A bend in the Gulf                    │
│           actual frame with its original legend          │
└──────────────────────────────────────────────────────────┘
  Crossing        Islands        [Gulf turn]       Footprint
  The storm that gathered twice                 [Read scene]
```

## Choreography

These are proposed timings. The viewer controls the pace. Never delay an
action to finish an animation.

| Moment               | What moves                                                                                                                                                                              | How it works and what remains still                                                                                                                                                                |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First paint          | Show the complete Beryl plate immediately. One 1.4 s glint follows the actual track in time order, then rests.                                                                          | Draw over the existing SVG path with a short masked stroke. Keep every fix visible. This decorative reveal carries no wind or speed encoding. No audio or loop.                                    |
| Choose another story | The rim stays registered. Over 360 ms, dissolve the coast and replace the accent. For totality, reveal the predicted band. For the reef, uncover two dated frames with a measured wipe. | Use two prepared layers. Preserve each projection, year, scale and credit. Do not morph one coastline into another or interpolate observations. Cancel on the next choice.                         |
| Open a story         | In 520 ms the circle opens to the edges. Crossfade to the actual authored frame as the byline slips into the margin.                                                                    | Animate a mask over a prepared poster. Hand over to one ready player at the same reading position. The illustration and the map have different projections. Cut between them while the mask opens. |
| Explore the reef     | At **The south lost most**, drag the real divider or select a region to compare it. Open the percentage-point calculation.                                                              | The existing player owns the interaction. The hub folds away. No second scroll animation, social rail over the legend or custom map re-creation.                                                   |
| Share or discuss     | **Share scene** opens a postcard with the scene title, author, place, edition and link. **Discuss** opens a separate reading surface.                                                   | Keep the scene address and restore focus on close. Use a cleared still with alt text. Default to a text link where image use is unavailable.                                                       |
| Return               | Close back to the same plate in 320 ms. On a trail, the next work comes into view.                                                                                                      | Restore the originating query, scroll, focus and selected item. A cold link has a normal route to the collection.                                                                                  |

Use one dominant effect per transition. For reduced motion, render the final
frame at once with no zoom, streak or autoplay. Show the poster, title and
reading link if scripting fails. If WebGL is unavailable, offer credited
stills, narration and sources where cleared, explain the limitation and
keep the collection accessible. Slow loads keep a working Back control
and an explicit retry. No fake progress.

**Cover rule for everyone.** The creator picks a scene and checks portrait,
landscape and share previews. Default to a real frame with a separately
typeset title and byline. Preserve the complete frame if a crop would
remove context, legends or units. Offer the circular illustration only
where a reviewed template fits. Every cover links back to its sources.
No custom scripting, illustration commission or follower count required.

## After the first click

- **Explore.** Start with one feature, a short trail, first publications and a
  searchable index. Filter by place, topic, technique and permission to reuse.
  Empty searches offer nearby terms or a way to clear filters. Keep a
  chronological view. Label editorial choices and let debuts rotate.
- **Read and respond.** A share points to an exact edition and scene.
  Example prompt on the reef scene — “Why use percentage points here?”
  The author can point to the underlined result, mark a correction and
  reference the revised edition. Keep notes in a margin on desktop and
  a separate sheet on phones, outside the player. Allow a story-wide
  thread, one level of replies, edits with an edited marker and removal.
- **Rate.** Ask “How clearly did this story explain its subject?” with
  1–5 labelled choices after reading, always optional. One current rating
  per member per edition, editable and retractable. Show count and
  distribution after five distinct eligible ratings, with “Be among the
  first to rate” below that. No self-ratings. Keep source accuracy reports
  separate. A quiet story can still lead the next issue.
- **Make.** Show the author’s short note, a scene breakdown, compatible CLI
  version, required data fields and a permitted recipe or request button.
  Example from [Beryl](../../examples/atlas/README.md#follow-a-path) — one fix
  per timestamp, one timestamp per line vertex, plus a warning about storm
  extent. Let someone try that technique with their own data and link
  their resulting story back to the teacher.
- **Collect.** A trail is an ordered set of credited scene links with a short
  introduction and a sentence explaining each transition. Private until
  published. Readers can save a single scene without publishing a trail.
  Profiles feature a selected work, stories, trails and credited adaptations.
  Follow a creator for new editions. Keep replies and releases in a quiet
  in-app inbox with mute controls.

## Give people a reason to return

Start with a small editorial calendar. The examples below are proposed
programs. Use only cleared material and real contributors.

| Issue                    | Invitation                                                                                                                                         | Editor’s job                                                                             | Signal to watch                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Where paths diverge**  | Pair Beryl’s observed fixes with the predicted eclipse path. Ask which parts of each line were measured.                                           | Write the two transitions, show the qualifications and offer the path recipe.            | Did another person save or discuss the second scene? |
| **Two dates, one place** | Pair the reef divider with [electricity access](../../examples/projects/connected/story.json). Invite a creator to show two dates where they live. | Provide a data checklist and reserve a featured position for a debut.                    | Did a first-time author publish and receive a reply? |
| **Pass the map**         | A guest curator makes a three-scene trail, then passes the last scene to the next host as their opening.                                           | Credit all authors, invite a correction and highlight what changed in a follow-up issue. | Did another curator carry the sequence forward?      |
| **Take it to class**     | A teacher requests one scene for a lesson and shares a permitted adaptation back.                                                                  | Test the embed, check credits and feature the adaptation alongside its source.           | Did an approved use lead to a credited return?       |

For the beta, pair each invited author with a willing reader. An editor
checks for unanswered first works after 48 hours and offers a specific
question. Identify staff replies. If moderation or feedback falls behind,
slow invitations. If readers save scenes but never make anything, simplify
one recipe and watch a newcomer try it before adding more features.
Never seed fake profiles, reviews or popularity.

## Experiments once people start contributing

Try one at a time. Each should work as a small editorial event before it
earns a permanent feature.

| If we see…                                     | Try…                                                                                                                                               | Keep it if…                                                                                                            |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Readers sharing a single frame outside the hub | A **moving postcard** with a short, captioned replay of a cleared scene, byline, source and link. Use only the authored motion.                    | Partners bring readers back to the complete story and the excerpt keeps the claim’s qualifications intact.             |
| Several authors covering one place             | **One place, many eyes.** Invite a local curator to pair two accounts. Switch between complete scenes with a shared locator and separate legends.  | Readers follow both bylines and the pairing adds context without suggesting incompatible measurements can be compared. |
| Creators asking for feedback before publishing | A **map clinic** with a private review link, one question from the creator and an optional before-and-after reveal once both versions are cleared. | Creators publish revisions and reviewers can see how their advice helped.                                              |
| Teachers assembling their own playlists        | **Atlas night.** Project a credited trail with keyboard advances and a scene link for the audience to take home.                                   | A second host can run the same program with the right permissions and no help from the team.                           |

## Review the motion

Run the same task on both studies. Open Beryl, switch rapidly to the reef,
share its comparison, follow the link on a phone and return to the collection.
Then find the recipe using only the keyboard. Compare **which moment someone
remembers**, which action was unclear, whether the map stayed readable and
how much the effect cost. Record the owner’s choice and named defects.

- Capture first paint, midpoint, settled frame, interrupted transition and
  return at 1440×900 and 390×844. Check 768×1024 and 320×720 layouts,
  keyboard focus, touch, zoom, contrast and reduced motion. Include a real
  phone before claiming phone performance.
- Proposed home budgets, measured cold on the same device and network
  profile for both studies, are **≤100 KiB gzip initial JS**, **≤500 KiB
  transferred through the first cover** including fonts, and **zero live
  maps on browse**. Aim for a visible cover within 2.5 s at 4 Mbps and
  100 ms round-trip. Lazy-load the rest. Report actuals before revising targets.
- Profile the opening and reversal on hardware against a blank control.
  Target 60 fps, report p95 and p99 frame intervals, refresh rate and stalls
  over 50 ms. If over budget, remove extra layers first. Keep the typography,
  authored content, labels, accessible controls and
  [player budgets](../visual-engine.md#rendering-architecture).
