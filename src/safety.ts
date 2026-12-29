const BLOCKED_PATTERNS = [
  /rm\s+-rf/i,
  /sudo\s+/i,
  /mkfs/i,
  /dd\s+if=/i,
  />\s*\/dev\/sd/i,
  /chmod\s+777/i,
  /curl.*\|\s*(bash|sh)/i,
  /wget.*\|\s*(bash|sh)/i,
];

export function validateCommandSafety(cmd: string): { safe: boolean; reason?: string } {
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(cmd)) {
      return {
        safe: false,
        reason: `Blocked potentially destructive pattern matching: ${pattern.source}`,
      };
    }
  }
  return { safe: true };
}
