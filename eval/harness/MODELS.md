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
T4, T5, T7 and T8 are pilot-calibrated. Keep T6, T9 and T10–T31 out of pilots. Keep all pilot trajectories outside v1.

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
configuration check. Once live preflight is authorized, run
`node eval/harness/preflight-models.mjs [--slot M1..M10]` to inspect metadata
across all five cloud providers. Preflight does not authorize a study run.

All ten slots use official OpenAI-compatible cloud APIs on release `0.6.2` and
the `v2.1` reference bundle (SHA-256
`9ef2202121846e1a1ce2d2cda481281f14531dc2ed022dc80e021c5d9ebab2ce`), with a
`98,304`-byte transcript window and both distance scales required at both
widths. Claude models are excluded by owner direction (2026-12-29).

| Slot | Series | Tier      | Provider (`ENV` key)                   | Model ID            | Standard USD / 1M (in, cached, out) | Metadata endpoint                                                     |
| ---- | ------ | --------- | -------------------------------------- | ------------------- | ----------------------------------- | --------------------------------------------------------------------- |
| M1   | A      | Flagship  | `gemini` (`GEMINI_API_KEY`)            | `gemini-4-carbon`   | `4.00 / 0.20 / 20.00`               | `https://generativelanguage.googleapis.com/v1beta/openai/models/{id}` |
| M2   | A      | Efficient | `gemini` (`GEMINI_API_KEY`)            | `gemini-4-hydrogen` | `1.50 / 0.075 / 7.50`               | `https://generativelanguage.googleapis.com/v1beta/openai/models/{id}` |
| M3   | B      | Flagship  | `openai` (`OPENAI_API_KEY`)            | `gpt-6.3-astra`     | `8.00 / 0.40 / 40.00`               | `https://api.openai.com/v1/models/{id}`                               |
| M4   | B      | Efficient | `openai` (`OPENAI_API_KEY`)            | `gpt-6.1-terra`     | `1.00 / 0.05 / 5.00`                | `https://api.openai.com/v1/models/{id}`                               |
| M5   | C      | Flagship  | `zai` (`ZAI_API_KEY`)                  | `glm-5.4`           | `1.40 / 0.26 / 4.40`                | `https://api.z.ai/api/paas/v4/models`                                 |
| M6   | C      | Efficient | `zai` (`ZAI_API_KEY`)                  | `glm-5.3-flash`     | `0.15 / 0.03 / 0.50`                | `https://api.z.ai/api/paas/v4/models`                                 |
| M7   | D      | Flagship  | `dashscope` (`DASHSCOPE_INTL_API_KEY`) | `qwen4-max`         | `1.50 / 0.075 / 4.50`               | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models`       |
| M8   | D      | Efficient | `dashscope` (`DASHSCOPE_INTL_API_KEY`) | `qwen3.8-flash`     | `0.15 / pending / 0.47`             | `https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models`       |
| M9   | E      | Flagship  | `deepseek` (`DEEPSEEK_API_KEY`)        | `deepseek-v4-pro`   | `1.32 / 0.044 / 3.96` (peak)        | `https://api.deepseek.com/models`                                     |
| M10  | E      | Efficient | `deepseek` (`DEEPSEEK_API_KEY`)        | `deepseek-flash`    | `0.30 / 0.006 / 1.20` (peak)        | `https://api.deepseek.com/models`                                     |

- **A (Google Gemini):** `gemini-4-carbon` and `gemini-4-hydrogen` via Google AI Studio's OpenAI-compatible endpoint (`https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`), 95% implicit cache read discount.
- **B (OpenAI):** `gpt-6.3-astra` and `gpt-6.1-terra` via `https://api.openai.com/v1/chat/completions` (`max_completion_tokens: 16384`, `store: false`).
- **C (Z.ai / Zhipu GLM):** `glm-5.4` and `glm-5.3-flash` via `https://api.z.ai/api/paas/v4/chat/completions`. Note `glm-5.4` keeps deep reasoning enabled by default.
- **D (Alibaba Qwen):** `qwen4-max` and `qwen3.8-flash` via Alibaba Cloud Model Studio International (`https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions`), using `DASHSCOPE_INTL_API_KEY` to stay distinct from historical China-Beijing Bailian pilot keys (`DASHSCOPE_API_KEY`).
- **E (DeepSeek):** `deepseek-v4-pro` (`DeepSeek-V4-Pro-0813`) and `deepseek-flash` (`DeepSeek-V4.1-Flash-1214`) via `https://api.deepseek.com/chat/completions`. `usdPerMillion` holds peak rates as a conservative upper bound; `offPeakUsdPerMillion` records the 50%-off off-peak rates (`[0.66, 0.022, 1.98]` and `[0.15, 0.003, 0.60]`). Reconcile billed USD against actual UTC timestamps.

Use provider defaults and the same text action protocol across all ten slots.
No provider tools or web access. Verify account access, current rates and the
absence of middleware or hidden prompts before locking. Record each provider's
token accounting convention. Comparing tokens across tokenizers is descriptive.

Rates are standard USD per million uncached input, cached input and output tokens,
respectively, for short contexts at published list prices. No batch, cache writes,
regional uplifts or volume discounts. Reconcile estimates against actual invoices
before reporting cost. Report censored or missing usage explicitly. Never turn
missing data into a zero. Paid transport requires an explicit slot opt-in
(`MAPBARD_PAID_SLOT`) in addition to the protocol guard (`MAPBARD_PROTOCOL=eval-protocol-v1`)
and host credentials. Keep credentials outside working trees and author containers.

### Pricing review on 2026-12-29

The candidate rates use [Google](https://ai.google.dev/gemini-api/docs/pricing), OpenAI [Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) and [Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra), [Z.ai](https://docs.z.ai/guides/overview/pricing), [Alibaba International](https://www.alibabacloud.com/help/en/model-studio/model-pricing) and [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) public prices. Verify the account, region, returned model and rates before freezing.

Alibaba lists [Qwen4-Max implicit hits](https://www.alibabacloud.com/blog/qwen4-max-one-flagship-for-complex-work-at-a-price-that-scales_603806) at USD 0.075 per million input tokens. For Qwen3.8-Flash, [Alibaba's cache documentation](https://www.alibabacloud.com/help/en/model-studio/context-cache) directs users to the console. Record the International implicit hit rate and dated evidence, replace the null in M8 and update the tests before dispatch. Metadata can still be checked. A missing cache count leaves the cost unknown. A successful smoke request requires a completed answer and valid usage.

### Registry update on 2026-12-29

By owner direction, replaced the prior six-slot matrix (which included Claude
and local self-hosted Qwen3-Coder) with the ten-slot, five-series cloud API
matrix above (Gemini, OpenAI GPT-6, Z.ai GLM-5, Alibaba Qwen4/3.8, and
DeepSeek-V4). Live credentials, metadata preflight, and one-turn transport
smoke checks remain open for all ten slots (`0/10` verified). P8 has no
dispatch authorization or slot yet.
