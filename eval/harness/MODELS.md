# Model registry and inference boundary

These are candidate pins. There is no protocol tag or authorization for paid confirmatory runs.
An agent review of the design cannot attest to provider access or human observations.

## P1 local pilot

Use [Qwen2.5 Coder 7B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/tree/13fb94bfda8c8cf22497dc57b78f391a9acb426a)
(Apache-2.0) with [llama.cpp b13681](https://github.com/ggml-org/llama.cpp/releases/tag/b13681)
(MIT, Windows CPU x64 zip SHA-256
786bab26212902096b83a302f2cc6b80e45ebde00129965084f0624902338d33).
The pilot uses a smaller, disjoint model that fits the available memory.
It tests the measurement pipeline. It cannot support effects or power estimates.
T4, T5, T7 and T8 are pilot-calibrated. Keep T6, T9 and T10–T13 out of pilots. Keep all pilot trajectories outside v1.

Set MAPBARD_PILOT_FILE to the absolute GGUF path. Verify the digest in
[models.json](models.json) before launch. Use a loopback-only server without tools.
From the host, run the following command with the GGUF path substituted for FILE.

```sh
llama-server -m FILE --host 127.0.0.1 --port 18931 -c 32768 -np 1 -t 6 --alias Qwen/Qwen2.5-Coder-7B-Instruct-GGUF@13fb94bfda8c8cf22497dc57b78f391a9acb426a
```

A fresh conversation starts every run. Only the host broker contacts the model.
The pilot uses greedy sampling and a JSON action grammar. The broker retains
instructions and task text, then the most recent complete pairs within 27,000
UTF-8 bytes including a 64-byte allowance per message. Log discarded pair counts.
Each response has a 4,096-token cap. Malformed actions consume a turn.

## Replacement pilots

Use the [prospective procedure](../../docs/m3-eval/3.3A.md) and keep every
qualification, partial attempt and matrix in its own new external directory.
Point MAPBARD_RUNTIME at the [historical runtime](../../docs/m3-eval/3.1A.md#runtime)
for P2–P6 or the [0.6.1 consumer](../../docs/m3-eval/wave-3.9.md#lead-integration-and-061-freeze)
for P7.

| Slot | Author                   | Host configuration                                                     |
| ---- | ------------------------ | ---------------------------------------------------------------------- |
| P2   | deepseek-v4.1-flash-1214 | Beijing Bailian, first choice                                          |
| P3   | deepseek-v4.1-flash-1017 | Same account, only after P2 quota exhaustion                           |
| P4   | glm-5.4                  | Same account, only after P3 quota exhaustion                           |
| P5   | gpt-6.1-terra            | Delegated Codex CLI 0.160.1, low effort                                |
| P6   | gpt-6.1-terra            | Same CLI and effort, [revised context](../../docs/m3-eval/3.5A.md)     |
| P7   | gpt-6.1-terra            | Same CLI and effort, [v2 layout brief](../../docs/m3-eval/wave-3.9.md) |

P1–P6 use release 0.6.0. Keep P6 on its original v1 syntax bundle. For
`pilot-v7` use a fresh 0.6.1 runtime and a new neutral qualification.
P7 retains the v2 layout brief and arm-specific syntax supplements
with a 98,304-byte transcript window. The bundle SHA-256 is
`d646c2dc3e995f83fd727305b64c878d55cb8c1c6a11f428811551f48298f7b4`.
P6 and P7 dispatch T4 first in each of five periods, retaining the
original task order in each archived period. Each cell has 25 turns and 900 seconds.

For P2–P4 supply DASHSCOPE_API_KEY through the host environment and set
MAPBARD_PAID_SLOT to the exact slot. Use the [Beijing DashScope endpoint](https://help.aliyun.com/zh/model-studio/regions)
with non-thinking JSON output, temperature zero and up to 16,384 output tokens.
Confirm [pricing and allowance](https://help.aliyun.com/zh/model-studio/model-pricing)
for the account first. Bailian can automatically charge after free usage.
An HTTP quota error stops a cohort. Launch a new one only after independently
qualifying the next slot. The harness never switches silently. Reconcile
actual CNY charges separately. Unknown USD is null.

For P5, P6 or P7 set MAPBARD_DELEGATED_SLOT to the chosen slot and MAPBARD_CODEX to the absolute
path of the signed-in CLI executable. Use a fresh read-only process per turn
with the bounded transcript and no direct project access. Never pass a
provider key to this process. Treat the CLI model ID as requested, with
provider-managed sampling and context. Count CLI-reported tokens separately.

For any replacement use the same SLOT and set MAPBARD_QUALIFICATION to
the absolute path of QUALIFICATION after the neutral trial. Use the lowercase
SHA-256 of its run.json for DIGEST. The matrix runs five concurrent processes
per period and stops after any period with a worker fault.

```sh
node eval/harness/qualify.mjs SLOT QUALIFICATION
node eval/harness/pilot-matrix.mjs SLOT MATRIX DIGEST
```

## Proposed confirmatory matrix

Use `node eval/harness/preflight-models.mjs --dry-run` for an offline
configuration check. Once live preflight is authorized, inspect the two
loopback deployments separately using `--slot M5` or `--slot M6` with
the corresponding checkpoint loaded. Preflight does not authorize a study run.

For M5 set `MAPBARD_M5_GGUF_FILE` to the absolute path reported by the
local server and `MAPBARD_M5_GGUF_SHA256` to the independently verified
lowercase digest. Use `MAPBARD_M6_GGUF_FILE` and `MAPBARD_M6_GGUF_SHA256`
for M6. The probe hashes only the operator-specified file when the paths
match. Keep build, precision, hardware and provenance records separately.
Cloud probes use the slot's model metadata endpoint. A live check exits
with status 1 for warnings or a missing match, including the M1 legacy
warning. Review the JSON report before drawing conclusions about access.

- A uses [Opus 5.5](https://platform.claude.com/docs/en/models/opus-5-5/overview)
  and [Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview).
  These [versioned IDs](https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions)
  identify releases without a date suffix.
- B uses dated snapshots of [GPT-5.4](https://developers.openai.com/api/docs/models/gpt-5.4)
  and [GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini).
- C uses original [480B](https://huggingface.co/Qwen/Qwen3-Coder-480B-A35B-Instruct/tree/9d90cf8fca1bf7b7acca42d3fc9ae694a2194069)
  and [30B](https://huggingface.co/Qwen/Qwen3-Coder-30B-A3B-Instruct/tree/b2cff646eb4bb1d68355c01b18ae02e7cf42d120)
  Qwen3 Coder checkpoints. Archive the serving build, precision, launch configuration,
  hashes and hardware before freeze. Serve each on loopback port 18931 under its
  exact id@revision. The returned name alone cannot authenticate weights.

Use provider defaults and the same text action protocol across the six slots.
No provider tools or web access. Verify account access, current rates and the
absence of middleware or hidden prompts before locking. Record each provider's
token accounting convention. Comparing tokens across tokenizers is descriptive.
Series and access mode are confounded. Do not infer a separate openness effect.

Rates are standard USD per million uncached input, cached input and output tokens,
respectively, for short contexts at the linked prices. No batch, cache writes,
regional uplifts or volume discounts. Reconcile estimates against actual usage
before reporting cost. Zero local API charge excludes power and hardware.
Omit those observations from USD efficiency ratios pending a compute cost basis.
Report censored or missing usage explicitly. Never turn missing data into a zero.
Paid transport requires an explicit slot opt-in in addition to the protocol guard
and host credentials. Keep credentials outside working trees and author containers.

### Catalog review on 2026-12-24

The public [Anthropic rates](https://platform.claude.com/docs/en/about-claude/pricing)
and the two OpenAI model pages above agree with all four short-context price
triples. Opus 5.5 is listed as legacy. Both pinned Qwen revision pages resolve.
The owner approved all three proposed pairs subject to access checks.
Neither API key was configured in process, user or machine environment
variables. There was no listener on port 18931 at review time.
The Codex subscription cannot verify API entitlements. No live M1–M6 requests,
server attestation, hardware qualification or provider billing review took place.

### Catalog review on 2026-12-26

The [Wave 3.10C check](../../docs/m3-eval/3.10C-blinding-and-models.md)
confirmed all four published short-context price triples, both dated OpenAI
snapshots and both Qwen revision pages. Anthropic's
[lifecycle table](https://platform.claude.com/docs/en/about-claude/model-deprecations)
lists Opus 5.5 and Haiku 5.5 as active. The M1 warning reflects the December 24
review and remains flagged for the owner. All pins are unchanged.

The metadata-only preflight exited 1 with no live slot verified. Both API
credentials were absent and no server listened on loopback port 18931.
Account entitlements and serving conditions remain open.

## Wave 3.11 access decision

The owner blocked M1 on 2026-12-27 pending a verified supported replacement. Keep its ID for provenance. The metadata checker skips that slot and transport refuses it. Do not substitute another model or reclassify a dry run as an access check. The other five slots still require access, pricing and serving review. P8 has no dispatch authorization or slot.

M1–M6 plans now use 0.6.2 and the v2.1 reference bundle, SHA-256
`9ef2202121846e1a1ce2d2cda481281f14531dc2ed022dc80e021c5d9ebab2ce`. Both scales are required at both widths. See the [runtime and gate record](../../docs/m3-eval/3.11D.md).

### Serving and cost evidence

Serve M5 at loopback port 18931 with the pinned ID and revision. Set `MAPBARD_M5_DIRECTORY` to the absolute local model directory, `MAPBARD_M5_MANIFEST` to an independently reviewed JSON file and `MAPBARD_M5_MANIFEST_SHA256` to its approved digest. The file must record model, revision, vllm version, precision, contextTokens, tensorParallel, a gpus array, indexSha256 and a shards object keyed by safetensors filename with SHA-256 values. The checker compares the server's reported root, alias, context and version, validates the index, then hashes all indexed shards. Verify actual GPU use, precision, allocation and launch configuration independently. The operator declaration alone cannot attest hardware. M6 still requires a configured GGUF and digest.

For a local cost estimate supply `MAPBARD_M5_COST` or `MAPBARD_M6_COST` as JSON. Use basis `gpu-hour` with gpus, usdPerGpuHour excluding energy, systemWatts and usdPerKwh, or basis `serverless` with usdPerSecond inclusive of energy. Document the rates, measured power, currency date and dedicated allocation before freeze. Each turn uses elapsed inference time. Missing rates leave USD unknown. Keep allocated estimates distinct from invoiced cloud charges and reconcile both separately.
