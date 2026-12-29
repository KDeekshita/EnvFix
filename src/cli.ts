#!/usr/bin/env node
import path from "path";
import readline from "readline";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import dotenv from "dotenv";
import { collectContext } from "./collector.js";
import { diagnoseError } from "./diagnoser.js";
import { validateCommandSafety } from "./safety.js";
import { getCachedDiagnosis, saveDiagnosisToCache } from "./cache.js";

const flags = new Set(process.argv.slice(2).filter((arg) => arg.startsWith("-")));
const isVerbose = flags.has("--verbose");
const autoApprove = flags.has("--yes") || flags.has("-y");

// Hide Node's built-in SQLite notice unless --verbose is passed
if (!isVerbose) {
  const emitWarning = process.emitWarning.bind(process);
  process.emitWarning = ((warning: string | Error, ...args: unknown[]) => {
    const message = typeof warning === "string" ? warning : warning.message;
    if (message.includes("SQLite is an experimental feature")) return;
    return (emitWarning as (...a: unknown[]) => void)(warning, ...args);
  }) as typeof process.emitWarning;
}

// Load .env from the CLI folder so `envfix` works from any directory
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: !isVerbose });

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";

  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

function askConfirmation(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      const choice = answer.trim().toLowerCase();
      resolve(choice === "" || choice === "y");
    });
  });
}

async function run(): Promise<void> {
  const startTime = performance.now();
  const textArgs = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
  const errorLog = (await readStdin()) || textArgs.join(" ");

  if (!errorLog.trim()) {
    console.error('Usage: <failing-command> 2>&1 | envfix [--yes] [--verbose]  OR  envfix "<error>"');
    process.exit(1);
  }

  const context = collectContext(process.cwd());
  if (isVerbose) {
    console.log("[Debug] Environment Context:", JSON.stringify(context, null, 2));
  }

    let diagnosis = getCachedDiagnosis(errorLog, context.configFiles);
    if (isVerbose) console.log(`[Debug] Cache: ${diagnosis ? "HIT" : "MISS"}`);
    let source = "SQLite Cache";

  if (!diagnosis) {
    source = "LLM Engine";
    process.stdout.write("Diagnosing error...\r");
    diagnosis = await diagnoseError(errorLog, context);

    if (!diagnosis) {
      console.error("Could not generate a diagnosis.");
      process.exit(1);
    }

    saveDiagnosisToCache(errorLog, context.configFiles, diagnosis);
  }

  const elapsedMs = Math.round(performance.now() - startTime);
  const divider = "─".repeat(52);

  console.log(`\n${divider}`);
  console.log(`EnvFix Diagnosis  •  ${source} (${elapsedMs}ms)`);
  console.log(`${divider}\n`);
  console.log(`Root Cause:\n  ${diagnosis.rootCause}\n`);

  if (diagnosis.conflictDetails) {
    console.log(`Conflict:\n  ${diagnosis.conflictDetails}\n`);
  }

  if (diagnosis.fixCommands.length > 0) {
    console.log("Suggested Fix:");
    for (const cmd of diagnosis.fixCommands) {
      const safety = validateCommandSafety(cmd);
      if (!safety.safe) {
        console.error(`\n[BLOCKED] Unsafe command: "${cmd}" (${safety.reason})`);
        process.exit(1);
      }
      console.log(`  $ ${cmd}`);
    }

    const shouldRun =
      autoApprove || (process.stdin.isTTY && (await askConfirmation("\nRun suggested command(s)? [Y/n]: ")));

    if (shouldRun) {
      for (const cmd of diagnosis.fixCommands) {
        console.log(`\n> ${cmd}`);
        execSync(cmd, { stdio: "inherit" });
      }
    } else if (!process.stdin.isTTY) {
      console.log("\nTip: Re-run with --yes to execute suggested command(s) automatically.");
    }
  }

  if (diagnosis.requiresManualEdit && diagnosis.manualInstructions) {
    console.log(`\nManual Step Required:\n  ${diagnosis.manualInstructions}`);
  }
}

run();
