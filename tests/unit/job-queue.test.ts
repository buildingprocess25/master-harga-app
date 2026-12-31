import { describe, expect, it } from "vitest";
import {
  STALE_LOCK_MS,
  hitungBackoffMs,
  isStaleLock,
  tentukanStatusSetelahGagal,
  validasiCronSecret,
} from "@/lib/job-queue-util";

describe("job-queue-util", () => {
  it("menghitung exponential backoff dengan batas maksimum 15 menit", () => {
    expect(hitungBackoffMs(1)).toBe(30_000);
    expect(hitungBackoffMs(2)).toBe(120_000);
    expect(hitungBackoffMs(3)).toBe(300_000);
    expect(hitungBackoffMs(10)).toBe(15 * 60_000);
  });

  it("menentukan status PENDING saat masih boleh retry dan FAILED saat attempts mencapai maxAttempts", () => {
    const now = new Date("2026-12-31T00:00:00.000Z");

    const retry = tentukanStatusSetelahGagal(1, 3, now);
    expect(retry.status).toBe("PENDING");
    expect(retry.runAt.getTime()).toBe(now.getTime() + 30_000);

    const terminal = tentukanStatusSetelahGagal(3, 3, now);
    expect(terminal.status).toBe("FAILED");
    expect(terminal.runAt.getTime()).toBe(now.getTime());
  });

  it("mendeteksi stale lock dengan benar", () => {
    const now = new Date("2026-12-31T01:00:00.000Z");
    expect(isStaleLock(null, now)).toBe(false);
    expect(
      isStaleLock(new Date(now.getTime() - STALE_LOCK_MS + 1_000), now)
    ).toBe(false);
    expect(
      isStaleLock(new Date(now.getTime() - STALE_LOCK_MS - 1_000), now)
    ).toBe(true);
  });

  it("memvalidasi header Bearer CRON_SECRET secara ketat", () => {
    expect(validasiCronSecret("Bearer rahasia-123", "rahasia-123")).toBe(true);
    expect(validasiCronSecret("Bearer salah", "rahasia-123")).toBe(false);
    expect(validasiCronSecret("Basic rahasia-123", "rahasia-123")).toBe(false);
    expect(validasiCronSecret("Bearer rahasia-123", "")).toBe(false);
    expect(validasiCronSecret(null, "rahasia-123")).toBe(false);
  });
});
