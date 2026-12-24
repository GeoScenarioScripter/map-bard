# Model registry and inference boundary

These are candidate pins. There is no protocol tag or permission to spend money.
An agent review of the design cannot attest to provider access or human observations.

## Local pilot only

Use [Qwen2.5 Coder 7B Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/tree/13fb94bfda8c8cf22497dc57b78f391a9acb426a)
(Apache-2.0) with [llama.cpp b13681](https://github.com/ggml-org/llama.cpp/releases/tag/b13681)
(MIT, Windows CPU x64 zip SHA-256
786bab26212902096b83a302f2cc6b80e45ebde00129965084f0624902338d33).
The pilot uses a smaller, disjoint model that fits the available memory.
It tests the measurement pipeline. It cannot support effects or power estimates.
T4, T5, T7 and T8 are designated evaluation domains with planned pilot exposure.
Keep T6 and T9 distinct in reporting. Keep all pilot trajectories outside v1.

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

## Proposed confirmatory matrix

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
