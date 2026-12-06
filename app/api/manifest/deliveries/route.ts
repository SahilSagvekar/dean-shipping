// ============================================
// GET  /api/manifest/deliveries  — bookings pending/done delivery
// PATCH /api/manifest/deliveries — save signature + photo
// ============================================

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth, requireStaff, createAuditLog, getClientIp } from "@/lib/auth";

export async function GET(request: NextRequest) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const { searchParams } = new URL(request.url);
    const voyageId      = searchParams.get("voyageId")  || undefined;
    const showDelivered = searchParams.get("delivered") === "true";
    const search        = searchParams.get("search")    || undefined;
    const typeFilter    = searchParams.get("type")      || undefined; // CARGO | PASSENGER
    const fromLoc       = searchParams.get("from")      || undefined;
    const toLoc         = searchParams.get("to")        || undefined;
    const unpaidOnly    = searchParams.get("unpaid") === "true";

    // Build where clause for cargo bookings
    const baseWhere: any = { isTrashed: false };
    if (voyageId)   baseWhere.voyageId      = voyageId;
    if (!showDelivered) baseWhere.deliveredAt = null;
    if (unpaidOnly) baseWhere.paymentStatus  = "UNPAID";
    if (fromLoc)    baseWhere.fromLocation   = fromLoc;
    if (toLoc)      baseWhere.toLocation     = toLoc;
    if (search) {
        baseWhere.OR = [
            { invoiceNo:   { contains: search, mode: "insensitive" } },
            { contactName: { contains: search, mode: "insensitive" } },
            { fromLocation:{ contains: search, mode: "insensitive" } },
            { toLocation:  { contains: search, mode: "insensitive" } },
        ];
    }

    // Build where clause for passenger bookings
    const passengerWhere: any = { isTrashed: false };
    if (voyageId)   passengerWhere.voyageId      = voyageId;
    if (!showDelivered) passengerWhere.deliveredAt = null;
    if (unpaidOnly) passengerWhere.paymentStatus  = "UNPAID";
    if (fromLoc)    passengerWhere.fromLocation   = fromLoc;
    if (toLoc)      passengerWhere.toLocation     = toLoc;
    if (search) {
        passengerWhere.OR = [
            { invoiceNo:    { contains: search, mode: "insensitive" } },
            { name:         { contains: search, mode: "insensitive" } },
            { fromLocation: { contains: search, mode: "insensitive" } },
            { toLocation:   { contains: search, mode: "insensitive" } },
        ];
    }

    // Fetch distinct from/to pairs for location filter dropdown
    const locationPairs = await prisma.cargoBooking.findMany({
        where: { isTrashed: false },
        select: { fromLocation: true, toLocation: true },
        distinct: ["fromLocation", "toLocation"],
        orderBy: { fromLocation: "asc" },
    });

    // Skip the filtered-out type entirely for performance
    const skipCargo     = typeFilter === "PASSENGER";
    const skipPassenger = typeFilter === "CARGO";

    const [cargoBookings, passengerBookings, voyages] = await Promise.all([
        skipCargo ? Promise.resolve([]) : prisma.cargoBooking.findMany({
            where: baseWhere,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
                id: true,
                invoiceNo: true,
                contactName: true,
                fromLocation: true,
                toLocation: true,
                service: true,
                paymentStatus: true,
                totalAmount: true,
                deliverySignature: true,
                deliveryPhotoUrl: true,
                deliveredAt: true,
                deliveredById: true,
                createdAt: true,
                voyageId: true,
                voyage: { select: { voyageNo: true, date: true, status: true } },
                items: { select: { itemType: true, quantity: true } },
            },
        }),
        skipPassenger ? Promise.resolve([]) : prisma.passengerBooking.findMany({
            where: passengerWhere,
            orderBy: { createdAt: "desc" },
            take: 100,
            select: {
                id: true,
                invoiceNo: true,
                name: true,
                fromLocation: true,
                toLocation: true,
                paymentStatus: true,
                totalAmount: true,
                adultCount: true,
                childCount: true,
                infantCount: true,
                deliverySignature: true,
                deliveryPhotoUrl: true,
                deliveredAt: true,
                deliveredById: true,
                createdAt: true,
                voyageId: true,
                voyage: { select: { voyageNo: true, date: true, status: true } },
            },
        }),
        // Return voyage list for the filter dropdown
        prisma.voyage.findMany({
            orderBy: { date: "desc" },
            take: 30,
            select: { id: true, voyageNo: true, date: true, status: true },
        }),
    ]);

    // Normalise into a single shape
    const items = [
        ...cargoBookings.map((b) => ({
            id: b.id,
            type: "CARGO" as const,
            invoiceNo: b.invoiceNo,
            customerName: b.contactName,
            fromLocation: b.fromLocation,
            toLocation: b.toLocation,
            service: b.service,
            summary: b.items.map((i) => `${i.quantity}× ${i.itemType}`).join(", ") || b.service,
            paymentStatus: b.paymentStatus,
            totalAmount: b.totalAmount,
            voyageNo: b.voyage?.voyageNo ?? null,
            voyageDate: b.voyage?.date ?? null,
            voyageStatus: b.voyage?.status ?? null,
            voyageId: b.voyageId,
            deliverySignature: b.deliverySignature,
            deliveryPhotoUrl: b.deliveryPhotoUrl,
            deliveredAt: b.deliveredAt,
            deliveredById: b.deliveredById,
            createdAt: b.createdAt,
        })),
        ...passengerBookings.map((b) => ({
            id: b.id,
            type: "PASSENGER" as const,
            invoiceNo: b.invoiceNo,
            customerName: b.name,
            fromLocation: b.fromLocation,
            toLocation: b.toLocation,
            service: "PASSENGER",
            summary: [
                b.adultCount ? `${b.adultCount} adult${b.adultCount > 1 ? "s" : ""}` : "",
                b.childCount ? `${b.childCount} child${b.childCount > 1 ? "ren" : ""}` : "",
                b.infantCount ? `${b.infantCount} infant${b.infantCount > 1 ? "s" : ""}` : "",
            ].filter(Boolean).join(", "),
            paymentStatus: b.paymentStatus,
            totalAmount: b.totalAmount,
            voyageNo: b.voyage?.voyageNo ?? null,
            voyageDate: b.voyage?.date ?? null,
            voyageStatus: b.voyage?.status ?? null,
            voyageId: b.voyageId,
            deliverySignature: b.deliverySignature,
            deliveryPhotoUrl: b.deliveryPhotoUrl,
            deliveredAt: b.deliveredAt,
            deliveredById: b.deliveredById,
            createdAt: b.createdAt,
        })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Counts for the pending/delivered tabs
    const pendingCount   = items.filter(i => !i.deliveredAt).length;
    const deliveredCount = items.filter(i =>  i.deliveredAt).length;

    return NextResponse.json({ items, voyages, locationPairs, pendingCount, deliveredCount });
}

export async function PATCH(request: NextRequest) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const body = await request.json();
    const { id, type, deliverySignature, deliveryPhotoUrl } = body;

    if (!id || !type) {
        return NextResponse.json({ error: "id and type required" }, { status: 400 });
    }
    if (!deliverySignature) {
        return NextResponse.json({ error: "Signature is required" }, { status: 400 });
    }

    const deliveryData = {
        deliverySignature,
        deliveryPhotoUrl: deliveryPhotoUrl || null,
        deliveredAt: new Date(),
        deliveredById: result.user.id,
    };

    try {
        if (type === "CARGO") {
            await prisma.cargoBooking.update({ where: { id }, data: deliveryData });
        } else {
            await prisma.passengerBooking.update({ where: { id }, data: deliveryData });
        }

        await createAuditLog({
            userId: result.user.id,
            action: "CONFIRM_DELIVERY",
            entity: type === "CARGO" ? "cargo_booking" : "passenger_booking",
            entityId: id,
            metadata: { deliveredAt: deliveryData.deliveredAt },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({ message: "Delivery confirmed" });
    } catch (error: any) {
        console.error("Delivery confirm error:", error);
        return NextResponse.json({ error: "Failed to confirm delivery" }, { status: 500 });
    }
}