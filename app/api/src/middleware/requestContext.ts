import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { logger } from "../shared/logger.js";

export interface RequestWithId extends Request {
  requestId?: string;
}

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

/**
 * Attaches a correlation ID (`X-Request-Id`) to every request and logs structured
 * HTTP completion metrics without logging request bodies or cookies.
 */
export function requestContextMiddleware(
  req: RequestWithId,
  res: Response,
  next: NextFunction
): void {
  const incomingId = req.header("x-request-id");
  const requestId =
    incomingId && SAFE_REQUEST_ID_PATTERN.test(incomingId) ? incomingId : randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const startNs = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    const logMeta = {
      event: "http_request",
      requestId,
      method: req.method,
      path: req.originalUrl.split("?")[0],
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    };

    if (res.statusCode >= 500) {
      logger.error("HTTP request failed", logMeta);
    } else if (process.env.NODE_ENV !== "test") {
      logger.info("HTTP request completed", logMeta);
    }
  });

  next();
}
