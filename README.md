# EnvFix — Terminal Error Debugger CLI

A command-line tool (`envfix`) that diagnoses build, runtime, and dependency errors using your local environment context, blocks unsafe shell commands, and caches fixes locally in SQLite.

## Overview

Instead of copying stack traces into a browser, EnvFix inspects your OS, runtime versions, recent `git diff` changes, and project manifests right in the terminal:

- **One-Command Capture:** Type `fix` after any failed command to capture its error automatically (no `2>&1 |` piping required).
- **Context-Aware Fixes:** Reads `package.json`, `requirements.txt`, `Dockerfile`, and `git diff --stat` before diagnosing.
- **Structured Output:** Uses `zod` schemas to return a clear root cause, conflict summary, and ordered repair commands.
- **Safety & Privacy:** Blocks destructive commands (`rm -rf`, `sudo`, `curl | sh`) and redacts API keys before sending logs.
- **Local SQLite Cache:** Deduplicates errors with SHA-256 and a 30-day TTL, cutting repeat lookup time by ~80-85%.

## Architecture & Flow

```mermaid
flowchart TD
    A[Failing Command] -->|fix shortcut / pipe / CLI arg| B[Context Collector<br/>src/collector.ts]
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

**Prerequisites:** Node.js v22.5+ (required for built-in `node:sqlite`) and an API key from Google AI Studio, OpenAI, Anthropic, or a local Ollama install.

### Step 1: Clone, Install & Link Globally
```bash
git clone https://github.com/KDeekshita/EnvFix.git
cd env-debugger
npm install
npm run build
npm link
```

### Step 2: Configure Environment Variables
Create your `.env` file from the template:
```bash
cp .env.example .env
```
Open `.env` and set your preferred provider:
- **Google AI Studio (Free tier):** `LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/` | `LLM_MODEL=gemini-3.5-flash-lite`
- **OpenAI:** `LLM_BASE_URL=https://api.openai.com/v1` | `LLM_MODEL=gpt-4o-mini`
- **Anthropic:** `LLM_BASE_URL=https://api.anthropic.com/v1/` | `LLM_MODEL=claude-haiku-4-5`
- **Ollama (Offline/Local):** `LLM_BASE_URL=http://localhost:11434/v1` | `LLM_MODEL=qwen2.5-coder`

### Step 3: Add the `fix` Shell Shortcut (Optional)
Add this function to `~/.bashrc` (Git Bash / Linux) or `~/.zshrc` (macOS) so you can run `fix` right after any failed command:
```bash
cat << 'EOF' >> ~/.bashrc
fix() {
  local last_cmd=$(fc -ln -2 -2 | sed "s/^[[:space:]]*//")
  echo "Re-running: $last_cmd"
  local err_log=$(eval "$last_cmd" 2>&1)
  envfix "$err_log"
}
EOF
source ~/.bashrc
```
*(Note: On Zsh, replace `fc -ln -2 -2` with `fc -ln -1`.)*

### Step 4: Verify Setup
```bash
npm test
envfix "Error: Cannot find module 'express'"
```

## Usage & Flags

- `node app.js` then `fix` — Automatic error capture with interactive `[Y/n]` prompt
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
