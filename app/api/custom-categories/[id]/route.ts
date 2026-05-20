// ============================================
// DELETE /api/custom-categories/[id] - Soft delete a custom category
// PATCH  /api/custom-categories/[id] - Rename a custom category
// ============================================

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin, createAuditLog, getClientIp } from "@/lib/auth";

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const result = await requireAdmin(request);
    if (result instanceof NextResponse) return result;

    const { id } = await params;
    const body = await request.json();
    const { name } = body;

    if (!name || name.trim().length === 0) {
        return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    try {
        const category = await prisma.customPriceCategory.update({
            where: { id },
            data: { name: name.trim() },
        });

        await createAuditLog({
            userId: result.user.id,
            action: "UPDATE_CUSTOM_CATEGORY",
            entity: "custom_price_category",
            entityId: id,
            newValue: { name: name.trim() },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({ category });
    } catch (error: any) {
        if (error.code === "P2025") {
            return NextResponse.json({ error: "Category not found" }, { status: 404 });
        }
        return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
    }
}

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const result = await requireAdmin(request);
    if (result instanceof NextResponse) return result;

    const { id } = await params;

    try {
        // Soft delete — prices under this category stay in DB
        await prisma.customPriceCategory.update({
            where: { id },
            data: { isActive: false },
        });

        await createAuditLog({
            userId: result.user.id,
            action: "DELETE_CUSTOM_CATEGORY",
            entity: "custom_price_category",
            entityId: id,
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({ message: "Category deleted" });
    } catch (error: any) {
        if (error.code === "P2025") {
            return NextResponse.json({ error: "Category not found" }, { status: 404 });
        }
        return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
    }
}