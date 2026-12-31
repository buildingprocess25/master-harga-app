import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { JOB_TYPES, validasiCronSecret } from "@/lib/job-queue-util";
import { enqueueJob, processPendingJobs } from "@/lib/services/job-queue-service";

async function isAuthorized(request: NextRequest): Promise<boolean> {
  if (
    validasiCronSecret(
      request.headers.get("authorization"),
      process.env.CRON_SECRET
    )
  ) {
    return true;
  }

  const user = await getSessionUser();
  return Boolean(
    user && (user.role === "ADMIN" || user.role === "SB_SPECIALIST")
  );
}

async function handleProcess(request: NextRequest) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json(
      { success: false, message: "Tidak diizinkan menjalankan worker job." },
      { status: 401 }
    );
  }

  try {
    const sp = request.nextUrl.searchParams;
    const rawLimit = Number.parseInt(sp.get("limit") || "5", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(10, rawLimit))
      : 5;
    const enqueueSla =
      sp.get("enqueueSla") === "1" || sp.get("enqueueSla") === "true";

    if (enqueueSla) {
      await enqueueJob({
        type: JOB_TYPES.EVALUASI_TIMEOUT_KUORUM,
        dedupeKey: "sla-kuorum-periodic",
        payload: {},
      });
    }

    const summary = await processPendingJobs(limit);
    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    console.error("Worker Job Process Error:", error);
    return NextResponse.json(
      { success: false, message: "Gagal memproses antrean background job." },
      { status: 500 }
    );
  }
}

/**
 * GET /api/internal/jobs/process
 * Kompatibel dengan Vercel Cron (Staging) dengan header Authorization: Bearer <CRON_SECRET>.
 */
export async function GET(request: NextRequest) {
  return handleProcess(request);
}

/**
 * POST /api/internal/jobs/process
 * Kompatibel dengan Dokploy Scheduled Job (Production VPS Docker) atau pemicu manual ADMIN/S&B.
 */
export async function POST(request: NextRequest) {
  return handleProcess(request);
}
