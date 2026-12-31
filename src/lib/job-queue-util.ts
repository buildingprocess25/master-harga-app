import crypto from "node:crypto";

export const JOB_TYPES = {
  EVALUASI_TIMEOUT_KUORUM: "EVALUASI_TIMEOUT_KUORUM",
  BULK_SUBMIT_SURVEI_TAHUNAN: "BULK_SUBMIT_SURVEI_TAHUNAN",
} as const;

export type JobType = (typeof JOB_TYPES)[keyof typeof JOB_TYPES];

export const STALE_LOCK_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 15 * 60_000;

const BACKOFF_STEPS_MS = [30_000, 120_000, 300_000];

export function hitungBackoffMs(attempts: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempts));
  const step = BACKOFF_STEPS_MS[safeAttempt - 1];
  if (step !== undefined) {
    return Math.min(step, MAX_BACKOFF_MS);
  }
  return Math.min(MAX_BACKOFF_MS, 30_000 * 2 ** (safeAttempt - 1));
}

export function tentukanStatusSetelahGagal(
  attempts: number,
  maxAttempts: number,
  now: Date = new Date()
): { status: "PENDING" | "FAILED"; runAt: Date } {
  if (attempts >= maxAttempts) {
    return { status: "FAILED", runAt: now };
  }
  return {
    status: "PENDING",
    runAt: new Date(now.getTime() + hitungBackoffMs(attempts)),
  };
}

export function isStaleLock(
  lockedAt: Date | null | undefined,
  now: Date = new Date(),
  staleMs: number = STALE_LOCK_MS
): boolean {
  if (!lockedAt) return false;
  return now.getTime() - lockedAt.getTime() > staleMs;
}

export function validasiCronSecret(
  authHeader: string | null | undefined,
  expectedSecret: string | undefined
): boolean {
  const secret = (expectedSecret || "").trim();
  if (!secret) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;

  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided) return false;

  const bufA = Buffer.from(provided, "utf8");
  const bufB = Buffer.from(secret, "utf8");
  if (bufA.length !== bufB.length) return false;

  return crypto.timingSafeEqual(bufA, bufB);
}
