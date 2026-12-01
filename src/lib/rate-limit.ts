interface Bucket {
  timestamps: number[];
}

const globalForRateLimit = globalThis as unknown as {
  __taRateBuckets?: Map<string, Bucket>;
};

function getBuckets(): Map<string, Bucket> {
  if (!globalForRateLimit.__taRateBuckets) {
    globalForRateLimit.__taRateBuckets = new Map();
  }
  return globalForRateLimit.__taRateBuckets;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  if (process.env.DISABLE_RATE_LIMIT === "1") {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  const now = Date.now();
  const buckets = getBuckets();
  const existing = buckets.get(key) ?? { timestamps: [] };
  const cutoff = now - windowMs;
  const fresh = existing.timestamps.filter((ts) => ts > cutoff);

  if (fresh.length >= maxRequests) {
    const oldest = fresh[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: fresh });
    return { allowed: false, retryAfterSeconds };
  }

  fresh.push(now);
  buckets.set(key, { timestamps: fresh });
  return { allowed: true, retryAfterSeconds: 0 };
}
