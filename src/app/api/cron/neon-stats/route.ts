import { NextRequest, NextResponse } from "next/server";
import { getNeonClusterMetrics } from "@/lib/neonTelemetry";
import { sendNeonTelemetryReportEmail, VpsSyncReport } from "@/lib/email";

export const dynamic = "force-dynamic";

async function handleCron(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET?.trim();
    const urlSecret = req.nextUrl.searchParams.get("key");

    if (!cronSecret) {
      return NextResponse.json(
        { error: "CRON_SECRET non configuré sur le serveur." },
        { status: 503 }
      );
    }

    const isValidBearer = authHeader === `Bearer ${cronSecret}`;
    const isValidParam = urlSecret === cronSecret;
    if (!isValidBearer && !isValidParam) {
      return NextResponse.json(
        { error: "Non autorisé. Jeton CRON_SECRET manquant ou invalide." },
        { status: 401 }
      );
    }

    let syncReport: VpsSyncReport | undefined;
    if (req.method === "POST") {
      try {
        const body = await req.json();
        if (body?.syncReport && typeof body.syncReport === "object") {
          syncReport = body.syncReport as VpsSyncReport;
        }
      } catch {
        // Ignorer si aucun JSON fourni
      }
    }

    // Récupérer les métriques réelles du cluster Neon PostgreSQL
    const metrics = await getNeonClusterMetrics();

    // Déterminer si le seuil critique de 80% est dépassé
    const isStorageSaturated = metrics.storage.percentUsed >= 80;
    const isComputeSaturated = metrics.compute.percentUsed >= 80;
    const isCritical = isStorageSaturated || isComputeSaturated || syncReport?.status === "error";

    // Expédier l'email de rapport (avec bilan de synchro VPS -> Neon + état Neon)
    const emailResult = await sendNeonTelemetryReportEmail(metrics, isCritical, syncReport);

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      isCritical,
      saturation: {
        storagePercent: metrics.storage.percentUsed,
        computePercent: metrics.compute.percentUsed,
      },
      emailSent: emailResult.success,
      emailWarning: emailResult.warning,
      metrics: {
        storageUsedMB: metrics.storage.usedMB,
        storageTotalMB: metrics.storage.totalMB,
        computeUsedHours: metrics.compute.usedHours,
        computeMaxHours: metrics.compute.maxHours,
        pingMs: metrics.performance.pingMs,
        cacheHitRatio: metrics.performance.cacheHitRatio,
      },
    });
  } catch (error: any) {
    console.error("[CRON NEON-STATS ERROR]", error);
    return NextResponse.json(
      { success: false, error: error.message || "Erreur interne cron" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
