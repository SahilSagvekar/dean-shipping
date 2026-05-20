// ============================================
// GET  /api/custom-categories - List all custom categories
// POST /api/custom-categories - Create a new custom category
// ============================================

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdmin, createAuditLog, getClientIp } from "@/lib/auth";

export async function GET() {
    const categories = await prisma.customPriceCategory.findMany({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
        select: {
            id: true,
            name: true,
            icon: true,
            createdAt: true,
        },
    });

    return NextResponse.json({ categories });
}

export async function POST(request: NextRequest) {
    const result = await requireAdmin(request);
    if (result instanceof NextResponse) return result;

    try {
        const body = await request.json();
        const { name, icon } = body;

        if (!name || typeof name !== "string" || name.trim().length === 0) {
            return NextResponse.json({ error: "Category name is required" }, { status: 400 });
        }

        const trimmedName = name.trim();

        if (trimmedName.length > 50) {
            return NextResponse.json(
                { error: "Category name must be under 50 characters" },
                { status: 400 }
            );
        }

        // Check for duplicate
        const existing = await prisma.customPriceCategory.findFirst({
            where: { name: { equals: trimmedName, mode: "insensitive" }, isActive: true },
        });

        if (existing) {
            return NextResponse.json(
                { error: `Category "${trimmedName}" already exists` },
                { status: 409 }
            );
        }

        const category = await prisma.customPriceCategory.create({
            data: {
                name: trimmedName,
                icon: icon || null,
            },
        });

        await createAuditLog({
            userId: result.user.id,
            action: "CREATE_CUSTOM_CATEGORY",
            entity: "custom_price_category",
            entityId: category.id,
            newValue: { name: trimmedName },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({ category }, { status: 201 });
    } catch (error) {
        console.error("Create custom category error:", error);
        return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
    }
}