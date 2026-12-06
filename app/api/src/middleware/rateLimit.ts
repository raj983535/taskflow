import type { Request, Response, NextFunction, RequestHandler } from "express";

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
  now?: () => number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Lightweight in-memory fixed-window rate limiter to protect sensitive endpoints
 * such as login and registration against brute-force or automated abuse.
 */
export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const {
    windowMs,
    maxRequests,
    message = "Too many requests. Please try again later.",
    now = () => Date.now(),
  } = options;

  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const currentTime = now();
    const key = req.ip || req.socket.remoteAddress || "unknown";

    // Lazy cleanup when map grows to keep memory bounded
    if (buckets.size > 1000) {
      for (const [k, bucket] of buckets.entries()) {
        if (bucket.resetAt <= currentTime) {
          buckets.delete(k);
        }
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= currentTime) {
      bucket = { count: 0, resetAt: currentTime + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (bucket.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ message });
      return;
    }

    next();
  };
}
