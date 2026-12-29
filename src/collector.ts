import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const TARGET_FILES = [
  "package.json",
  "requirements.txt",
  "pyproject.toml",
  "Dockerfile",
  "docker-compose.yml",
  ".nvmrc",
  ".python-version",
];
export interface EnvContext {
  os: string;
  nodeVersion: string;
  pythonVersion: string;
  dockerVersion: string;
  gitDiff: string;
  configFiles: Record<string, string>;
}
export function collectContext(cwd: string): EnvContext {
  const files: Record<string, string> = {};

  for (const file of TARGET_FILES) {
    const fullPath = path.join(cwd, file);
    if (fs.existsSync(fullPath)) {
      files[file] = fs.readFileSync(fullPath, "utf-8").slice(0, 4000);
    }
  }

  const getVersion = (cmd: string) => {
    try {
      return execSync(cmd, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    } catch {
      return "not installed";
    }
  };

  return {
    os: `${process.platform} (${process.arch})`,
    nodeVersion: process.version,
    pythonVersion: getVersion("python3 --version"),
    dockerVersion: getVersion("docker --version"),
    gitDiff: getVersion("git diff --stat").slice(0, 1500),
    configFiles: files,
  };
}
