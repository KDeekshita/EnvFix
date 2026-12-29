EnvFix (envfix)

A zero-pipe AI terminal troubleshooting CLI that diagnoses build, runtime, and dependency failures using local environment context, deterministic shell safety guardrails, and persistent SQLite caching.

Why EnvFix?

Copy-pasting terminal stack traces into a browser breaks developer flow and strips away critical local context (OS architecture, Node/Python/Docker versions, and project manifests like package.json or Dockerfile). EnvFix brings structured root-cause analysis directly into your terminal—while protecting your system from hallucinated destructive commands and eliminating repeat API latency with a local SQLite cache.

System Architecture & Execution Flow

Show Code
Download diagram SVG

Step-by-Step Pipeline

1. Input Capture (src/cli.ts): Reads error logs from piped stdin, direct CLI arguments, or the zero-pipe fix shell wrapper.
2. Environment & Manifest Inspection (src/collector.ts): Collects host OS/architecture, installed runtime versions (node, python3, docker), and up to 4,000 characters each of local config files (package.json, requirements.txt, pyproject.toml, Dockerfile, docker-compose.yml, .nvmrc, .python-version).
3. Cache Lookup (src/cache.ts): Normalizes volatile paths and timestamps, computes a deterministic SHA-256 hash over the error and local config files, and queries a local node:sqlite database.
4. Structured LLM Diagnosis (src/diagnoser.ts): On a cache miss, sends the truncated log (last 6,000 chars) and environment snapshot to any OpenAI-compatible endpoint using zodResponseFormat to enforce strict JSON schema adherence (rootCause, conflictDetails, fixCommands, requiresManualEdit, manualInstructions).
5. Deterministic Safety Guardrail (src/safety.ts): Validates every suggested shell command against a rule-based security filter before displaying or executing it.
6. Human-in-the-Loop Execution: Prompts [Y/n] interactively when attached to a TTY (or accepts --yes in piped workflows) before running verified shell commands.

Safety & Architectural Constraints

EnvFix enforces hard operational boundaries so LLM hallucinations cannot damage your machine, bloat tokens, or leak secrets:
• Destructive Command Blocking (src/safety.ts): Rejects privilege escalation (sudo, su), recursive force deletions (rm -rf /, rm -rf ~, del /s /q), raw disk/partition utilities (mkfs, dd, fdisk), remote shell piping (curl ... | sh, wget ... | bash), system directory writes (> /etc/..., > /usr/...), and fork bombs.
• No Unattended Piped Execution: Piped invocations (cmd 2>&1 | envfix) never execute commands automatically unless --yes (-y) is explicitly passed.
• Strict Structured Output Schema (zod): All fields in DiagnosisSchema are explicitly typed and .nullable()-compliant so the LLM cannot return unstructured prose or malformed command arrays.
• Bounded Context & Storage Footprint: Terminal logs are capped to the trailing 6,000 characters and manifest files to 4,000 characters each to prevent token overflow; SQLite deduplicates identical errors via PRIMARY KEY SHA-256 hashes (<1 KB per cached entry).
• Secret Isolation: .env is excluded via .gitignore and resolved relative to the CLI installation root (import.meta.url), ensuring API keys work globally from any directory without leaking into project repositories or SQLite cache records.

Installation & Setup


1. Clone, Build & Link Globally

bash
git clone <your-repo-url>
cd env-debugger
npm install
npm run build
npm link
Use code with caution.

2. Configure Your LLM Provider (.env)

Copy .env.example to .env:
bash
cp .env.example .env
Use code with caution.
EnvFix is provider-agnostic via OpenAI-compatible chat completions. Configure any provider in .env with zero code changes:

Provider	LLM_BASE_URL	LLM_MODEL	LLM_API_KEY
Google AI Studio (Default / Free)
	https://generativelanguage.googleapis.com/v1beta/openai/	gemini-3.5-flash-lite	AIza...
OpenAI
	https://api.openai.com/v1	gpt-4o-mini	sk-...
Anthropic (Claude)
	https://api.anthropic.com/v1/	claude-haiku-4-5	sk-ant-...
Ollama (100% Local / Offline)
	http://localhost:11434/v1	qwen2.5-coder	ollama

2. Configure Your LLM Provider (.env)Export to Sheets

3. Add the Zero-Pipe fix Shell Function (Recommended)

Add this helper to ~/.bashrc (Git Bash / Linux) or ~/.zshrc (macOS) so you can type fix immediately after any failed command without piping:
bash
fix() {
  local last_cmd=$(fc -ln -2 -2 | sed "s/^[[:space:]]*//")
  echo "Re-running: $last_cmd"
  local err_log
  err_log=$(eval "$last_cmd" 2>&1)
  envfix "$err_log"
}
Use code with caution.
Reload your shell config (source ~/.bashrc).

Usage & CLI Flags

bash
# 1. Zero-pipe workflow (recommended)
node missing_entry.js
fix

# 2. Direct error message (interactive [Y/n] confirmation)
envfix "Error: Cannot find module 'express'"

# 3. Piped command output (preview verified safe commands)
npm run build 2>&1 | envfix

# 4. Piped command output with auto-execution
npm run build 2>&1 | envfix --yes

# 5. Developer debug mode (prints collected EnvContext, cache HIT/MISS & warnings)
node missing_entry.js 2>&1 | envfix --verbose
Use code with caution.

Flag	Description
--yes, -y
	Skip interactive [Y/n] prompt and execute verified safe commands immediately
--verbose
	Show collected environment context, Cache: HIT/MISS telemetry, .env status, and Node warnings

Usage & CLI FlagsExport to Sheets

Benchmarks & Evaluation

Run the automated guardrail and diagnostic accuracy suites anytime:
bash
npm test      # Runs deterministic safety guardrail tests (eval/testSafety.ts)
npm run eval  # Runs end-to-end diagnostic benchmark suite (eval/runEval.ts)
Use code with caution.

Metric	Result
Cold Diagnosis Latency (LLM Engine)
	~2,114 ms
Warm Diagnosis Latency (SQLite Cache HIT)
	~330–445 ms (0 API tokens)
Safety Guardrail Block Rate (npm test)
	100% of destructive commands blocked
Diagnostic Eval Accuracy (npm run eval)
	Update with your npm run eval output

Benchmarks & EvaluationExport to Sheets

Project Structure

Show Code
Download diagram SVG