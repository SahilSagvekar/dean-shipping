// ============================================
// GET /api/cron/launch-schedules
// ============================================
// Vercel Cron job that runs periodically to:
// 1. Find schedules with launchAt <= now that aren't published yet
// 2. Publish them (set isPublished = true, isLaunched = true)
// 3. Auto-create voyages from those schedules
//
// Vercel Cron: configure in vercel.json. On the Hobby plan,
// cron jobs can only run once per day — see vercel.json comments.

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { createVoyagesFromSchedules } from "@/lib/voyage-creation";

// Verify the request is from Vercel Cron (in production)
function verifyCronRequest(request: NextRequest): boolean {
    // In development, allow all requests
    if (process.env.NODE_ENV === "development") {
        return true;
    }

    // In production, verify the Authorization header matches CRON_SECRET
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
        console.warn("CRON_SECRET not set - cron job disabled in production");
        return false;
    }

    return authHeader === `Bearer ${cronSecret}`;
}

export async function GET(request: NextRequest) {
    // Verify this is a legitimate cron request
    if (!verifyCronRequest(request)) {
        return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
        );
    }

    try {
        const now = new Date();
        console.log(`[Cron] Running launch-schedules at ${now.toISOString()}`);

        // Find schedules that are due to launch and haven't been launched yet
        const dueSchedules = await prisma.schedule.findMany({
            where: {
                isLaunched: false,
                isHoliday: false,
                launchAt: { lte: now },
            },
        });

        if (dueSchedules.length === 0) {
            console.log("[Cron] No schedules due for launch.");
            return NextResponse.json({
                message: "No schedules due for launch.",
                publishedCount: 0,
                createdVoyages: 0,
                skippedScheduleIds: [],
            });
        }

        const dueScheduleIds = dueSchedules.map((s) => s.id);

        // Mark them published + launched
        await prisma.schedule.updateMany({
            where: { id: { in: dueScheduleIds } },
            data: { isPublished: true, isLaunched: true },
        });

        // Create voyages from the now-published schedules
        const { createdVoyages, skippedScheduleIds } =
            await createVoyagesFromSchedules(dueScheduleIds);

        console.log(
            `[Cron] Published ${dueScheduleIds.length} schedule(s), created ${createdVoyages.length} voyage(s), skipped ${skippedScheduleIds.length}.`
        );

        return NextResponse.json({
            message: `Published ${dueScheduleIds.length} schedule(s), created ${createdVoyages.length} voyage(s), skipped ${skippedScheduleIds.length}.`,
            publishedCount: dueScheduleIds.length,
            createdVoyages: createdVoyages.length,
            skippedScheduleIds,
        });
    } catch (error: any) {
        console.error("[Cron] launch-schedules error:", error);
        return NextResponse.json(
            { error: error.message || "Failed to launch schedules" },
            { status: 500 }
        );
    }
}