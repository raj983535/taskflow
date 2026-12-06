export type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_PATTERN =
  /password|passwordhash|token|tokenhash|cookie|authorization|secret|database_url|connectionstring/i;

/**
 * Recursively redacts sensitive fields so secrets are never written to logs.
 */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }

  if (typeof value === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = redactSensitive(val, depth + 1);
      }
    }
    return sanitized;
  }

  return value;
}

export function formatLogEntry(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>
): string {
  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    message,
  };

  if (meta) {
    Object.assign(entry, redactSensitive(meta) as Record<string, unknown>);
  }

  return JSON.stringify(entry);
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    console.log(formatLogEntry("info", message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    console.warn(formatLogEntry("warn", message, meta));
  },
  error(message: string, meta?: Record<string, unknown>) {
    console.error(formatLogEntry("error", message, meta));
  },
};
