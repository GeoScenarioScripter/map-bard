# A new front door for the community

Design brief for [Stages 1 and 2](../community-hub.md#execution). **Strata**
is a working wordmark. The package is credited in the making-of notes.
The hub's identity comes from the work on display.

## Creative direction

**Make the geography feel tangible.** Commission one interactive digital
sculpture per featured story, generated from approved geometry and a small
family of reusable materials. The interface should feel like a contemporary
design exhibition. The most memorable gesture lets someone take the
sculpture apart and see how the story was made.

Begin with one continuous scene, almost edge to edge. Give typography and
the object room to overlap in depth while protecting readable text. Let a
long shoreline run beyond the frame. A short title can sit high above it,
a long title wraps beneath it. Keep the byline and **Open story** available
throughout. No opening video to wait through.

| Study                     | Composition and interaction                                                                                                                                                                              | Why prototype it                                                                                                       | Main risk                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Cutaway** · recommended | Bright studio. An oblique, solid piece of ocean glass casts a soft indigo shadow. Pearl islands rise from its surface. Pull a pink storm track away from the coast, then bring the layers back together. | The object could only belong to this story. A still of it can carry the exhibition identity everywhere.                | Too much glass washes out the coastline. Compare opaque lacquer, tinted edges and a single refractive surface.      |
| **Night crossing**        | A low, wide camera looks along a luminous route toward a dark violet horizon. Large typography is locked to the upper edge. Move along named stops and the camera banks once, then settles.              | Test how motion and distance can tell the story before a click. Use a completely different silhouette from the studio. | Disorientation and battery cost. Limit travel, level the camera on exit and offer still compositions at every stop. |

Use Beryl in both studies to hold the content constant. Keep the original
examples as source material only. Design the navigation, typography, colors,
page structure and motion afresh. Reject a stock spinning globe, copied
component demos, a grid of glowing tiles or a sequence of recycled covers.

## Cutaway art direction

- **Materials.** Porcelain `#F3F3EF` background, carbon `#161523` text,
  mineral blue `#223DDF` glass, reflected lilac `#B7ACFA`, white ceramic
  `#FFFDF9` coast and a lacquer pink `#F02472` line. Reserve pink for the
  highlighted physical detail. Use dark ink for actionable text. Keep all
  authored choropleth and comparison palettes inside the published story.
- **Type.** Try locally licensed OFL Space Grotesk for the wordmark and
  compressed display setting, with a plain sans such as DM Sans for metadata,
  navigation and reading. Target 80–120 px headlines on wide screens and
  42–56 px on phones, with tight tracking and deliberate breaks. Test long
  titles, mixed scripts, two bylines and 200% zoom before locking the pair.
- **Composition.** Fill a 12-column stage with one perspective camera.
  Leave narrow safe bands for navigation and controls. The object crosses
  the center and casts a real contact shadow. Put the title close to the
  lower edge on the left. Place a small chapter selector on the right.
  A visible start of the next section invites native scrolling.
- **Mark.** Try three offset planes forming a compact S that appears again
  when the layers separate. Put the creator ahead of the platform in
  previews. Test the silhouette in monochrome and at avatar size.

```text
Desktop                                      Phone
Strata   Explore  Creators      Search        Strata          Explore
                                             Caribbean Sea    2024
             ╱ coastline ╱                         ╱ coast ╱
        ╱   storm path      ╱                   ╱   path    ╱
     ╱      ocean glass         ╱              ╱   glass      ╱
                                             [Separate layers]
The storm that                              The storm that
gathered twice        [Separate layers]      gathered twice
Byline   [Open story]       Scene index      Byline   [Open story]
                                             Scene index
New work from the community                  New work
```

On phones recompose for a shorter camera distance, fewer edge details and a
clear thumb target. The artwork can fill the width. Put live text outside
the artwork. No horizontal page drag, hover requirement or motion sensor.

## Motion score

Timings are starting values to tune on hardware. Keep the work usable
through every transition. One interruptible animation owns the camera.

| Trigger        | What happens                                                                                                                                                               | Interaction and fallback                                                                                                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrive         | Paint the complete composition with a high-quality still. If the 3D scene is ready promptly, a single 900 ms light sweep picks out bevels and the line settles into place. | Match camera, lighting and framing between still and live. A late upgrade has no entrance replay. No layout shift.                                                     |
| Inspect        | Pointer motion tilts the entire object by at most 5°. A short spring settles completely.                                                                                   | **Separate layers** raises the track and coast over 480 ms. Press again to reunite. Tap, keyboard and a labelled button offer the same state. Keep page scroll native. |
| Choose a scene | A grounded label names the scene. A 360 ms camera move isolates its real region. A single stroke follows the authored route in order.                                      | Support direct selection without dragging. Cancel into the current pose on a rapid change. Use an immediate still for reduced motion.                                  |
| Open story     | Level the camera in 550 ms and let the stage flatten into a full-width, approved frame. Hand off to the unchanged publication.                                             | Keep the byline and Back available. Keep the image stable on a slow load. Switch projections with a cut. Avoid a second running renderer.                              |
| Browse         | As the exhibition leaves view, the byline aligns with its first work in the index. Focus a work for a brief registered preview.                                            | Stop rendering outside the viewport. Tab and tap work without hover. Never attach a WebGL canvas to each result.                                                       |
| Return         | Restore selected work, pose, query and focus. A short reverse transition reconnects the reader to the exhibition.                                                          | Direct links have a normal route to Explore. No forced trip through the home animation.                                                                                |

On reduced motion, disable camera travel, tilt, automatic reveals and
continuous rendering. Supply paired composed stills for layered and joined
views. Missing WebGL, data saver, shader failure or a lost context leaves
a complete, navigable HTML page with a useful poster. Where the publication
itself requires WebGL, explain that and offer permitted text, stills and credits.

## Make a guest work look intentional

Use a short hub-owned art brief per release. Store the selected scene,
permitted simplified geometry, bounds, subject, material family, light
direction, focal point, accessible description, byline and approved poster
variants. The author selects a scene and approves the preview. A generated
starting composition must work without the author providing code or 3D assets.

| Work                          | Signature                                                                                                                                                   | Preserve                                                                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Hurricane Beryl               | Draw the line through actual fixes over a cut coastline. Catch the light on the turn in the Gulf.                                                           | Height separates layers for illustration. It encodes neither altitude nor wind. Never imply a damage footprint.           |
| Great Barrier Reef            | Pearl reef outlines between translucent panels. Separate the two labelled years with a lateral reveal.                                                      | The live divider and bars retain their shared scale. Cover materials imply no measured bleaching severity.                |
| East Asian ports              | Tiny machined port marks cast elongated shadows over the coast. Selecting a mark reveals the byline and corresponding scene title.                          | Use equal locator marks in the preview. Leave measured column heights and the TEU scale to the story.                     |
| A debut with no 3D-ready data | Make a full-bleed graphic poster from a cleared frame, fitted typography and an authored focal point. Offer a restrained depth transition around its edges. | No guessed outlines, synthetic observations or fabricated relief. If imagery is restricted use a typographic composition. |

**Below the feature.** Use an asymmetrical wall of new work, a wide guest
trail and an index that can switch to a compact list. Give titles and
bylines equal prominence on every work. On a creator profile let a chosen
composition become a shallow masthead. Carry the same material, signature
crop and credit into a permitted share image. Keep the composer, discussion,
permission dialogs and moderation screens calm and fast.

## Choose the smallest useful tools

These are candidates for the hub only. No dependencies have been selected
or installed. Record the exact version, source revision, license, transitive
dependencies, external assets and measured cost before adopting anything.
Use MIT, BSD, ISC or Apache-2.0 code, OFL fonts and self-hosted assets.

| Candidate                                                                                                             | Study                                                                                                                                          | Decision rule                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| [shadcn/ui registry](https://ui.shadcn.com/docs/registry)                                                             | Restyle accessible command search, sheets, dialogs and popovers around the hub tokens.                                                         | Inspect the copied source and keyboard behavior. Keep the component vocabulary out of the hero composition.         |
| [Three.js](https://threejs.org/docs/) with [React Three Fiber](https://r3f.docs.pmnd.rs/advanced/scaling-performance) | Use real meshes, bevels, occlusion, lights and shadows. Compare a small direct Three.js renderer with a lazy React scene that draws on demand. | Prefer the simpler implementation that matches the art direction, pauses at rest and disposes predictably.          |
| [threecn SceneContainer](https://threecn.dev/docs/scenes/scene-container)                                             | Try its theme and offline lighting setup as a starting rig. Evaluate it against the custom studio.                                             | Retain only useful setup after source review. Use our own geography and camera.                                     |
| [Atelier UI](https://github.com/whatisjery/atelier-ui)                                                                | Study its shared canvas and DOM alignment for the exhibition.                                                                                  | Benchmark against one dedicated hero canvas. Exclude premium components, required keys and global scroll overrides. |
| [Motion for React](https://motion.dev/docs/react-layout-animations)                                                   | Try a shared layout transition from byline to profile.                                                                                         | CSS or native animations suffice for simple state changes. Give Three.js exclusive ownership of the 3D camera.      |

## Rendering budget

Keep the poster and real text in the initial response. Lazy-load 3D only
after the feature is visible and device preferences allow it. Keep a
single exhibition canvas with bounded pixel ratio. Stop on idle or hidden
tabs. Release geometry, textures, listeners and the context before launching
the player. Never pass hub shaders, analytics, component code or fonts
through to the compiled publication.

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
  For example, Beryl’s recipe uses one fix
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

| Issue                    | Invitation                                                                                                   | Editor’s job                                                                             | Signal to watch                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Where paths diverge**  | Pair Beryl’s observed fixes with the predicted eclipse path. Ask which parts of each line were measured.     | Write the two transitions, show the qualifications and offer the path recipe.            | Did another person save or discuss the second scene? |
| **Two dates, one place** | Pair the reef divider with the electricity access story. Invite a creator to show two dates where they live. | Provide a data checklist and reserve a featured position for a debut.                    | Did a first-time author publish and receive a reply? |
| **Pass the map**         | A guest curator makes a three-scene trail, then passes the last scene to the next host as their opening.     | Credit all authors, invite a correction and highlight what changed in a follow-up issue. | Did another curator carry the sequence forward?      |
| **Take it to class**     | A teacher requests one scene for a lesson and shares a permitted adaptation back.                            | Test the embed, check credits and feature the adaptation alongside its source.           | Did an approved use lead to a credited return?       |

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

Run the same task on both studies. Explore Beryl, switch rapidly to the reef,
share its comparison, follow the link on a phone and return to the collection.
Then find the recipe using only the keyboard. Compare **which moment someone
remembers**, which action was unclear, whether the map stayed readable and
how much the effect cost. Record the owner’s choice and named defects.

- Capture first paint, midpoint, settled frame, interrupted transition and
  return at 1440×900 and 390×844. Check 768×1024 and 320×720 layouts,
  keyboard focus, touch, zoom, contrast and reduced motion. Include a real
  phone before claiming phone performance.
- Proposed cold budgets on both studies are **≤100 KiB gzip initial JS**
  and **≤500 KiB transferred through the poster** including fonts.
  Aim for a useful image within 2.5 s at 4 Mbps and 100 ms round-trip.
  Measure the optional 3D payload separately, initially targeting ≤450 KiB
  gzip JS and ≤1 MiB assets for one scene. Include framework costs.
  Report actuals before revising targets. No story players on browse.
- Profile the opening and reversal on hardware against a blank control.
  Target 60 fps, report p95 and p99 frame intervals, refresh rate and stalls
  over 50 ms. If over budget, remove extra layers first. Keep the typography,
  authored content, labels and accessible controls. Repeat ten open and
  return cycles and check that texture and context counts settle back
  to baseline. Simulate context loss during the transition.
- Judge distinctiveness, legibility, touch response and creator prominence
  independently. Hide the wordmark. Can a viewer still recognize this
  exhibition and name what the featured creator made? If all they remember
  is a shader, rework the composition before adding another effect.
