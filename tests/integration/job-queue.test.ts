import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => {},
    delete: () => {},
  }),
}));

import prisma from "@/lib/prisma";
import { JOB_TYPES } from "@/lib/job-queue-util";
import {
  enqueueJob,
  getJobStatus,
  processPendingJobs,
} from "@/lib/services/job-queue-service";
import {
  GET as processJobsGet,
  POST as processJobsPost,
} from "@/app/api/internal/jobs/process/route";

const TEST_CRON_SECRET = "test-cron-secret-sparta-2026";
let originalCronSecret: string | undefined;

describe("Integration: Background Job Queue & Endpoint Cron Worker", () => {
  beforeAll(() => {
    originalCronSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = TEST_CRON_SECRET;
  });

  beforeEach(async () => {
    await prisma.backgroundJob.deleteMany();
  });

  afterAll(async () => {
    await prisma.backgroundJob.deleteMany();
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
    }
  });

  it("menolak GET dan POST /api/internal/jobs/process dengan 401 jika tanpa atau salah CRON_SECRET", async () => {
    const reqNoAuthGet = new NextRequest(
      "http://localhost/api/internal/jobs/process",
      { method: "GET" }
    );
    const resNoAuthGet = await processJobsGet(reqNoAuthGet);
    expect(resNoAuthGet.status).toBe(401);

    const reqWrongAuthPost = new NextRequest(
      "http://localhost/api/internal/jobs/process",
      {
        method: "POST",
        headers: { Authorization: "Bearer secret-salah" },
      }
    );
    const resWrongAuthPost = await processJobsPost(reqWrongAuthPost);
    expect(resWrongAuthPost.status).toBe(401);
  });

  it("mendeduplikasi enqueueJob ketika dedupeKey yang sama masih PENDING", async () => {
    const first = await enqueueJob({
      type: JOB_TYPES.EVALUASI_TIMEOUT_KUORUM,
      dedupeKey: "sla-kuorum-dedupe-test",
      payload: {},
    });
    const second = await enqueueJob({
      type: JOB_TYPES.EVALUASI_TIMEOUT_KUORUM,
      dedupeKey: "sla-kuorum-dedupe-test",
      payload: {},
    });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.job.id).toBe(first.job.id);

    const count = await prisma.backgroundJob.count();
    expect(count).toBe(1);
  });

  it("memproses job EVALUASI_TIMEOUT_KUORUM via POST (Dokploy Cron) hingga status COMPLETED", async () => {
    const req = new NextRequest(
      "http://localhost/api/internal/jobs/process?enqueueSla=1&limit=5",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
      }
    );

    const res = await processJobsPost(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.claimed).toBe(1);
    expect(json.data.completed).toBe(1);
    expect(json.data.failed).toBe(0);

    const jobId = json.data.jobs[0].id as string;
    const saved = await getJobStatus(jobId);
    expect(saved?.status).toBe("COMPLETED");
    expect(saved?.attempts).toBe(1);
    expect(saved?.completedAt).not.toBeNull();
    expect(saved?.lastError).toBeNull();
  });

  it("memproses job EVALUASI_TIMEOUT_KUORUM via GET (Vercel Cron) hingga status COMPLETED", async () => {
    const req = new NextRequest(
      "http://localhost/api/internal/jobs/process?enqueueSla=1&limit=5",
      {
        method: "GET",
        headers: { Authorization: `Bearer ${TEST_CRON_SECRET}` },
      }
    );

    const res = await processJobsGet(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.claimed).toBe(1);
    expect(json.data.completed).toBe(1);
  });

  it("melakukan retry dengan backoff pada kegagalan pertama lalu FAILED saat mencapai maxAttempts", async () => {
    const before = Date.now();
    const enqueued = await enqueueJob({
      type: JOB_TYPES.BULK_SUBMIT_SURVEI_TAHUNAN,
      payload: { invalid: true },
      maxAttempts: 2,
    });

    const firstRun = await processPendingJobs(5);
    expect(firstRun.claimed).toBe(1);
    expect(firstRun.retried).toBe(1);
    expect(firstRun.failed).toBe(0);

    const afterFirst = await getJobStatus(enqueued.job.id);
    expect(afterFirst?.status).toBe("PENDING");
    expect(afterFirst?.attempts).toBe(1);
    expect(afterFirst?.lastError).toContain("tidak valid");
    expect(afterFirst!.runAt.getTime()).toBeGreaterThan(before + 20_000);

    // Paksa runAt ke masa lalu untuk mensimulasikan waktu backoff sudah lewat
    await prisma.backgroundJob.update({
      where: { id: enqueued.job.id },
      data: { runAt: new Date(Date.now() - 1_000) },
    });

    const secondRun = await processPendingJobs(5);
    expect(secondRun.claimed).toBe(1);
    expect(secondRun.retried).toBe(0);
    expect(secondRun.failed).toBe(1);

    const afterSecond = await getJobStatus(enqueued.job.id);
    expect(afterSecond?.status).toBe("FAILED");
    expect(afterSecond?.attempts).toBe(2);
    expect(afterSecond?.completedAt).not.toBeNull();
  });
});
