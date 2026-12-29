# EnvFix (envfix)

A zero-pipe AI terminal CLI that diagnoses build, runtime, and dependency errors using local environment context, shell safety guardrails, and persistent SQLite caching.

## Overview

Instead of copy-pasting stack traces into a browser, EnvFix inspects your OS, runtime versions, recent git diff changes, and project manifests right in the terminal:

- **Zero-Pipe Capture:** Re-runs your last failed command via the `fix` shell shortcut.
- **Context-Aware Fixes:** Reads `package.json`, `requirements.txt`, `Dockerfile`, and `git diff --stat`.
- **Structured Output:** Uses `zod` schemas to enforce predictable root-cause and fix JSON.
- **Safety & Privacy:** Blocks destructive commands (`rm -rf`, `sudo`, `curl | sh`) and redacts API keys before sending logs.
- **Local SQLite Cache:** Deduplicates errors with SHA-256 and a 30-day TTL, cutting repeat lookup time by ~80-85%.

## Architecture & Flow

```mermaid
flowchart TD
    A[Failing Command] -->|fix wrapper / pipe / CLI arg| B[Context Collector<br/>src/collector.ts]
    B -->|OS, Runtimes, git diff & Manifests| C{SQLite Cache<br/>src/cache.ts}
    C -->|HIT ~330ms| F[Safety Guardrail<br/>src/safety.ts]
    C -->|MISS ~2,114ms| D[Secret Scrubber & LLM<br/>src/diagnoser.ts]
    D --> E[(SQLite DB • 30d TTL)]
    E --> F
    F -->|Safe| G{Confirm Y/n or --yes}
    G -->|Approved| H[Run Fix Command]
```

## Tech Stack

- **Runtime & Language:** Node.js v24+ and TypeScript (ES2022)
- **LLM SDK & Schema:** `openai` SDK + `zod` structured outputs
- **Storage:** Built-in `node:sqlite` with SHA-256 hashing
- **Testing & CI:** `tsx` unit/eval suites + GitHub Actions

## Installation & Setup

1. **Build & link globally:**
```bash
npm install && npm run build && npm link
```

2. **Configure `.env`** (copy from `.env.example`):
- **Google AI Studio:** `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/` | `LLM_MODEL=gemini-3.5-flash-lite`
- **OpenAI:** `LLM_BASE_URL=https://api.openai.com/v1` | `LLM_MODEL=gpt-4o-mini`
- **Anthropic:** `LLM_BASE_URL=https://api.anthropic.com/v1/` | `LLM_MODEL=claude-haiku-4-5`
- **Ollama (Local):** `LLM_BASE_URL=http://localhost:11434/v1` | `LLM_MODEL=qwen2.5-coder`

3. **Add the `fix` shortcut to `~/.bashrc`:**
```bash
fix() {
  local last_cmd=$(fc -ln -2 -2 | sed "s/^[[:space:]]*//")
  echo "Re-running: $last_cmd"
  local err_log=$(eval "$last_cmd" 2>&1)
  envfix "$err_log"
}
```

## Usage & Flags

- `node app.js` then `fix` — Zero-pipe diagnosis with interactive `[Y/n]` prompt
- `envfix "Error: Cannot find module express"` — Direct error diagnosis
- `npm run build 2>&1 | envfix --yes` — Piped input with auto-execution
- `node app.js 2>&1 | envfix --verbose` — Debug mode (prints context & cache HIT/MISS)

## Benchmarks & Trade-offs

- **Cold LLM Diagnosis:** ~2,114 ms
- **Warm SQLite Cache HIT:** ~330–445 ms (0 API tokens)
- **Safety Guardrail Suite (`npm test`):** 100% destructive commands blocked
- **Trade-off:** Runtime version checks run before SQLite lookup (~300ms on Windows); checking SQLite first is planned to drop warm latency under 50ms.

## Future Enhancements

- **Cache-First Fast Path & `--clear-cache`:** Check SQLite before spawning runtime checks and allow manual cache resets.
- **Multi-Step Auto-Retry:** Re-diagnose secondary errors (up to 2 retries) when an approved fix fails.
- **Cross-Shell Installer (`--init-shell`):** Auto-configure Bash, Zsh, or PowerShell wrappers.
