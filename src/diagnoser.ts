import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { EnvContext } from "./collector.js";

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const MAX_LOG_CHARS = 6000;

export const DiagnosisSchema = z.object({
  rootCause: z.string().describe("1-2 sentence explanation of why the command failed"),
  conflictDetails: z.string().nullable().describe("Specific package, runtime, or version mismatch, or null"),
  fixCommands: z.array(z.string()).describe("Ordered, non-destructive shell commands to fix the issue"),
  requiresManualEdit: z.boolean().describe("True if a file must be edited manually instead of via CLI"),
  manualInstructions: z.string().nullable().describe("Exact manual file changes needed, or null"),
});

export type DiagnosisResult = z.infer<typeof DiagnosisSchema>;

function createLLMClient(): OpenAI {
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing LLM_API_KEY in .env file.");
  }

  return new OpenAI({
    apiKey,
    baseURL: process.env.LLM_BASE_URL || DEFAULT_BASE_URL,
  });
}

function redactSecrets(text: string): string {
  return text
    .replace(/(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,})/g, "[REDACTED_KEY]")
    .replace(/(Bearer\s+)[0-9A-Za-z._-]+/gi, "$1[REDACTED_TOKEN]")
    .replace(/((?:API_KEY|SECRET|PASSWORD|TOKEN)\s*[=:]\s*)[^\s"\x27]+/gi, "$1[REDACTED]");
}

function buildPrompt(errorLog: string, context: EnvContext): string {
  return [
    "Analyze this terminal error and local environment, then provide the root cause and safe repair commands.",
    "",
    `OS: ${context.os}`,
    `Node: ${context.nodeVersion}`,
    `Python: ${context.pythonVersion}`,
    `Docker: ${context.dockerVersion}`,
    `Recent Git Changes: ${context.gitDiff || "none"}`,
    "",
    "Config Files:",
    JSON.stringify(context.configFiles, null, 2),
    "",
    "Terminal Error Output:",
    redactSecrets(errorLog.slice(-MAX_LOG_CHARS)),
  ].join("\n");
}

export async function diagnoseError(
  errorLog: string,
  context: EnvContext
): Promise<DiagnosisResult | null> {
  const client = createLLMClient();
  const model = process.env.LLM_MODEL || DEFAULT_MODEL;

  const response = await client.chat.completions.parse({
    model,
    messages: [{ role: "user", content: buildPrompt(errorLog, context) }],
    response_format: zodResponseFormat(DiagnosisSchema, "env_diagnosis"),
  });

  return response.choices[0].message.parsed;
}
