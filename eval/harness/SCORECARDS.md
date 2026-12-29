# From terminal observations to private scorecards

Run `node eval/harness/scorecards.mjs pilot manifest.json NEW_DIR` (later
`confirmatory` on the frozen revision). The manifest is a private JSON array of
absolute run directories outside Git. One manifest per phase. Supply the full
25 pilot or 1,638 confirmatory cells. Do not silently discard incomplete, failed, expensive
or inconvenient attempts. Archive superseded attempts separately with reasons.
A harness fault prevents analysis. Failed builds have zero claim exposure and
missing layout counts. A time limit during generation may leave usage incomplete.
Reconcile such usage before running the cost analysis.

For each usable publication supply `review.json` beside `outcome.json`. Use the
latter's exact SHA-256 as `sha256`. Use a reviewer blinded to slot, condition
and compiler output to inspect the numbered captures, text blocks, chart labels,
unmatched numbers, qualifications and inference scope. Resolve conflicts with
the supplied raw sources and hidden evaluator keys. Deduplicate repetitions of
the same proposition. Distinct unsupported assertions count even when the
requested figure was omitted. Date labels and interface numbers alone are
outside quantitative claim counts. Inspect evidence links in a second pass.
Keep a record of who reviewed each item and disagreements in private notes.
Never use the diagnostic under test as its own truth label.

- `decisions` follows [the evaluator format](EVALUATOR.md). Resolve every trap,
  ambiguous claim and omitted or incorrect match. Cite the capture and reason.
- `items` is an array. Every item needs a unique ID within its kind, zero-based
  capture number, reason and verdict. Numeric items use oracle IDs if available,
  and reviewer IDs for extras. Numeric verdicts are supported, contradicted or
  unsupported. Include Boolean `bound` for a reproducible source-to-value link
  in any arm. Use `kind: inference` for each distinct scope assertion with
  verdict supported or overclaim. Use `kind: qualification` for each applicable
  source limitation, with verdict retained or omitted. Attach an omission to
  the assertion it qualifies.
- Mark `complete` true only after the entire inventory has been verified.
  Coverage is observed reference IDs divided by requested IDs. HER counts
  contradicted and unsupported assertions over all numeric assertions. EOR
  counts overclaims over inferences. QRS counts retained qualifications over
  applicable qualifications. Trap avoidance counts avoided over reviewed traps.
  A zero denominator is undefined. Report coverage with rates.

The script exports private specimen paths, runs and repair counts. The blind
pack still needs an independent visible-leak review and pixel hashes. Inspect
the ordered offline rest and scroll frames for each confirmatory specimen.
Historical pilot exports retain every offline frame. Compare raw collisions
with the number of file rest/scroll captures with at least
one collision and their total exposure. More scenes create more opportunities.
For repair counts compare the first actual check to terminal output, using
emitted diagnostic instances. Count subsequent checks and a final unchecked
edit. A missing initial check precludes a paired trajectory. Keep malformed
payloads in the run log and report them separately. C1 smoke exceptions have
no MapBard diagnostic codes.

The H2 traps and trapsN columns count mapping and measurement criteria only.
See the prespecified 26 IDs at the top of [scorecards.mjs](scorecards.mjs).
The allTraps and allTrapsN columns retain all 44 criteria. The model uses the
rest and scroll exposure offset. Desktop and phone counts, comparison events,
chart events and popover states remain separate for description. In the
interaction log, ok denotes event delivery. stateChanged records a change in
the sampled control or dialog state. Inspect corresponding frames for
meaningful map motion and linked effects. Boot alone cannot verify a map.
