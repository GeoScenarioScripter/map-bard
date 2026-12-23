# Experiment execution decisions

## 2026-12-23 · Stage 1

- Use the [execution plan](../experiment-readiness.md) and branch from `c808c07`. The owner delegated technical decisions and requested expert agent review. Record those assessments as agent reviews. Human participant results, external rater reliability and ethics approval require their own evidence.
- The owner authorized the Stage 1 feature push, draft PR, and release version changes. Freeze local tarballs after testing. npm publication is separate from the experiment.
- Count codes directly in [DiagnosticSchema](../../packages/schema/src/diagnostics.ts). The baseline has 32. Adding all 12 named codes gives 44. Stage 2 coverage must track the actual enum.
- Compare the complete diagnostic baseline. On a Linux build of `c808c07`, loading, compiling and critiquing the nine CI projects gave five `TEXT_OVERFLOW_LIKELY` warnings. Both Potomac themes have one on `inspect-gauges`. The comparison gallery has one each on `swipe` and `synced`. The chapter gallery has one on `chart`. The other five projects have none. Keep those checks enabled. The baseline core gzip size is 421,227 bytes (411.4 KiB).
- Run Linux goldens in the pinned Playwright 1.64.1 Noble container with networking disabled and dependencies from the pnpm cache. Keep the golden thresholds unchanged. Record refresh rate, GPU and blank control for local probes. The available Windows display reports 60 Hz Intel Arc 140V. There are no repository self-hosted GitHub runners. Do not infer 144 Hz performance from this machine or reuse M2 results.
