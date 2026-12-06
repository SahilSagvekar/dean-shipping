// ============================================
// GET /api/manifest/trash — admin view of trashed bookings
// ============================================

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth, requireStaff } from "@/lib/auth";

export async function GET(request: NextRequest) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const [cargoItems, passengerItems] = await Promise.all([
        prisma.cargoBooking.findMany({
            where: { isTrashed: true },
            orderBy: { trashedAt: "desc" },
            select: {
                id: true,
                invoiceNo: true,
                contactName: true,
                fromLocation: true,
                toLocation: true,
                service: true,
                totalAmount: true,
                trashedAt: true,
                createdAt: true,
                voyage: { select: { voyageNo: true } },
                items: { select: { itemType: true, quantity: true } },
            },
        }),
        prisma.passengerBooking.findMany({
            where: { isTrashed: true },
            orderBy: { trashedAt: "desc" },
            select: {
                id: true,
                invoiceNo: true,
                name: true,
                fromLocation: true,
                toLocation: true,
                totalAmount: true,
                trashedAt: true,
                createdAt: true,
                voyage: { select: { voyageNo: true } },
            },
        }),
    ]);

    const items = [
        ...cargoItems.map((b) => ({
            id: b.id,
            type: "CARGO",
            invoiceNo: b.invoiceNo,
            senderName: b.contactName,
            receiverName: null,
            itemDetails: b.items.map((i) => `${i.quantity}× ${i.itemType}`).join(", ") || b.service,
            voyage: b.voyage,
            trashedAt: b.trashedAt,
        })),
        ...passengerItems.map((b) => ({
            id: b.id,
            type: "PASSENGER",
            invoiceNo: b.invoiceNo,
            senderName: b.name,
            receiverName: null,
            itemDetails: "Passenger booking",
            voyage: b.voyage,
            trashedAt: b.trashedAt,
        })),
    ].sort((a, b) => new Date(b.trashedAt ?? 0).getTime() - new Date(a.trashedAt ?? 0).getTime());

    return NextResponse.json({ items });
}