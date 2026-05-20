// ============================================
// GET /api/vat  - Get global VAT percentage
// PATCH /api/vat - Update global VAT percentage (admin only)
// ============================================
// VAT is stored in SystemSetting with key "GLOBAL_VAT".
// Default is 12 if not yet set.
// Once updated, all new bookings pick up the new value.

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin, createAuditLog, getClientIp } from "@/lib/auth";

const VAT_KEY = "GLOBAL_VAT";
const DEFAULT_VAT = 12;

export async function GET() {
    const setting = await prisma.systemSetting.findUnique({
        where: { key: VAT_KEY },
    });

    const vat = setting ? parseFloat(setting.value) : DEFAULT_VAT;
    return NextResponse.json({ vat });
}

export async function PATCH(request: NextRequest) {
    const result = await requireAdmin(request);
    if (result instanceof NextResponse) return result;

    try {
        const body = await request.json();
        const { vat } = body;

        if (vat === undefined || vat === null) {
            return NextResponse.json({ error: "vat field is required" }, { status: 400 });
        }

        const parsed = parseFloat(vat);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
            return NextResponse.json(
                { error: "VAT must be a number between 0 and 100" },
                { status: 400 }
            );
        }

        const setting = await prisma.systemSetting.upsert({
            where: { key: VAT_KEY },
            create: {
                key: VAT_KEY,
                value: String(parsed),
                type: "number",
                description: "Global VAT percentage applied to all bookings",
            },
            update: {
                value: String(parsed),
                type: "number",
            },
        });

        await createAuditLog({
            userId: result.user.id,
            action: "UPDATE_GLOBAL_VAT",
            entity: "system_setting",
            entityId: setting.id,
            newValue: { vat: parsed },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({ vat: parsed, message: "VAT updated successfully" });
    } catch (error) {
        console.error("Update VAT error:", error);
        return NextResponse.json({ error: "Failed to update VAT" }, { status: 500 });
    }
}