import prisma from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import {
  JOB_TYPES,
  STALE_LOCK_MS,
  tentukanStatusSetelahGagal,
  type JobType,
} from "@/lib/job-queue-util";
import { evaluasiKuorumKedaluwarsa } from "@/lib/services/kuorum-service";
import {
  ajukanSurveiUlangTahunanMassal,
  type SlotSurveiUlangInput,
} from "@/lib/services/survei-tahunan-service";

export interface ClaimedBackgroundJob {
  id: string;
  type: string;
  payload: Prisma.JsonValue;
  attempts: number;
  max_attempts: number;
}

export async function enqueueJob(params: {
  type: JobType;
  payload?: Prisma.InputJsonValue;
  dedupeKey?: string;
  maxAttempts?: number;
  runAt?: Date;
  createdById?: string | null;
}) {
  const {
    type,
    payload = {},
    dedupeKey,
    maxAttempts = 3,
    runAt = new Date(),
    createdById = null,
  } = params;

  if (dedupeKey) {
    const existing = await prisma.backgroundJob.findFirst({
      where: {
        dedupeKey,
        status: { in: ["PENDING", "RUNNING"] },
      },
      orderBy: { createdAt: "desc" },
    });
    if (existing) {
      return { job: existing, deduplicated: true };
    }
  }

  const job = await prisma.backgroundJob.create({
    data: {
      type,
      dedupeKey: dedupeKey ?? null,
      payload,
      maxAttempts: Math.max(1, Math.min(10, Math.floor(maxAttempts))),
      runAt,
      createdById,
    },
  });

  return { job, deduplicated: false };
}

export async function claimNextJobs(limit = 5): Promise<ClaimedBackgroundJob[]> {
  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit) || 5));
  const now = new Date();
  const staleBefore = new Date(now.getTime() - STALE_LOCK_MS);

  return prisma.$queryRaw<ClaimedBackgroundJob[]>(Prisma.sql`
    WITH candidate AS (
      SELECT id
      FROM background_job
      WHERE (status = 'PENDING' AND run_at <= ${now})
         OR (status = 'RUNNING' AND locked_at < ${staleBefore})
      ORDER BY run_at ASC, created_at ASC
      LIMIT ${safeLimit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE background_job j
    SET
      status = 'RUNNING',
      attempts = j.attempts + 1,
      locked_at = ${now},
      started_at = COALESCE(j.started_at, ${now}),
      updated_at = ${now}
    FROM candidate c
    WHERE j.id = c.id
    RETURNING j.id, j.type, j.payload, j.attempts, j.max_attempts
  `);
}

interface BulkSurveiPayload {
  cabangId: string;
  pembuatUserId: string;
  catatan?: string;
  slots: SlotSurveiUlangInput[];
}

export async function executeJob(job: ClaimedBackgroundJob): Promise<{
  id: string;
  type: string;
  status: "COMPLETED" | "PENDING" | "FAILED";
  error?: string;
}> {
  try {
    let result: Prisma.InputJsonValue = {};

    if (job.type === JOB_TYPES.EVALUASI_TIMEOUT_KUORUM) {
      const hasil = await evaluasiKuorumKedaluwarsa();
      result = hasil as unknown as Prisma.InputJsonValue;
    } else if (job.type === JOB_TYPES.BULK_SUBMIT_SURVEI_TAHUNAN) {
      const p = job.payload as unknown as BulkSurveiPayload;
      if (!p?.cabangId || !p?.pembuatUserId || !Array.isArray(p?.slots)) {
        throw new Error("Payload BULK_SUBMIT_SURVEI_TAHUNAN tidak valid.");
      }
      const hasil = await ajukanSurveiUlangTahunanMassal({
        cabangId: p.cabangId,
        pembuatUserId: p.pembuatUserId,
        catatan: p.catatan,
        slots: p.slots,
      });
      result = hasil as unknown as Prisma.InputJsonValue;
    } else {
      throw new Error(`Tipe background job tidak dikenal: ${job.type}`);
    }

    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: "COMPLETED",
        result,
        completedAt: new Date(),
        lockedAt: null,
        lastError: null,
      },
    });

    return { id: job.id, type: job.type, status: "COMPLETED" };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Gagal mengeksekusi background job.";
    const next = tentukanStatusSetelahGagal(job.attempts, job.max_attempts);

    await prisma.backgroundJob.update({
      where: { id: job.id },
      data: {
        status: next.status,
        runAt: next.runAt,
        lockedAt: null,
        lastError: errorMessage,
        ...(next.status === "FAILED" ? { completedAt: new Date() } : {}),
      },
    });

    return {
      id: job.id,
      type: job.type,
      status: next.status,
      error: errorMessage,
    };
  }
}

export async function processPendingJobs(batchSize = 5) {
  const claimedJobs = await claimNextJobs(batchSize);
  const outcomes: Awaited<ReturnType<typeof executeJob>>[] = [];

  for (const job of claimedJobs) {
    outcomes.push(await executeJob(job));
  }

  return {
    claimed: claimedJobs.length,
    completed: outcomes.filter((o) => o.status === "COMPLETED").length,
    retried: outcomes.filter((o) => o.status === "PENDING").length,
    failed: outcomes.filter((o) => o.status === "FAILED").length,
    jobs: outcomes,
  };
}

export async function getJobStatus(jobId: string) {
  return prisma.backgroundJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      type: true,
      status: true,
      attempts: true,
      maxAttempts: true,
      runAt: true,
      startedAt: true,
      completedAt: true,
      result: true,
      lastError: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}
