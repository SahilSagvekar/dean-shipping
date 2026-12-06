// ============================================
// GET /api/manifest/voyages
// ============================================
// Filters: week, dateFrom, dateTo, location, 
//          cargoType (DRY/FROZEN/COOLER/PASSENGER),
//          status, search (voyage no)

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAuth, requireStaff } from "@/lib/auth";

export async function GET(request: NextRequest) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20")));
    const status = searchParams.get("status") || undefined;
    const location = searchParams.get("location") || undefined;   // filter by stop location code
    const cargoType = searchParams.get("cargoType") || undefined; // DRY | FROZEN | COOLER | PASSENGER
    const dateFrom = searchParams.get("dateFrom") || undefined;
    const dateTo = searchParams.get("dateTo") || undefined;
    const week = searchParams.get("week") || undefined;           // "this" | "last" | "next"
    const search = searchParams.get("search") || undefined;       // voyage number
    const skip = (page - 1) * limit;

    const where: any = {};

    if (status) where.status = status;

    if (search) {
        const voyageNo = parseInt(search);
        if (!isNaN(voyageNo)) where.voyageNo = voyageNo;
    }

    // Week filter
    if (week) {
        const now = new Date();
        const dayOfWeek = now.getDay(); // 0 = Sunday
        const monday = new Date(now);
        monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
        monday.setHours(0, 0, 0, 0);
        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);
        sunday.setHours(23, 59, 59, 999);

        if (week === "this") {
            where.date = { gte: monday, lte: sunday };
        } else if (week === "last") {
            const lastMonday = new Date(monday);
            lastMonday.setDate(monday.getDate() - 7);
            const lastSunday = new Date(sunday);
            lastSunday.setDate(sunday.getDate() - 7);
            where.date = { gte: lastMonday, lte: lastSunday };
        } else if (week === "next") {
            const nextMonday = new Date(monday);
            nextMonday.setDate(monday.getDate() + 7);
            const nextSunday = new Date(sunday);
            nextSunday.setDate(sunday.getDate() + 7);
            where.date = { gte: nextMonday, lte: nextSunday };
        }
    } else if (dateFrom || dateTo) {
        where.date = {};
        if (dateFrom) where.date.gte = new Date(dateFrom);
        if (dateTo) {
            const end = new Date(dateTo);
            end.setHours(23, 59, 59, 999);
            where.date.lte = end;
        }
    }

    // Location filter — voyage must have a stop at this location
    if (location) {
        where.stops = {
            some: { location: { code: location } },
        };
    }

    try {
        const [voyages, total, locations] = await Promise.all([
            prisma.voyage.findMany({
                where,
                include: {
                    from: { select: { code: true, name: true } },
                    to: { select: { code: true, name: true } },
                    stops: {
                        include: {
                            location: { select: { id: true, code: true, name: true } },
                        },
                        orderBy: { stopOrder: "asc" },
                    },
                    cargoBookings: {
                        select: {
                            type: true,
                            service: true,
                            totalAmount: true,
                            paymentStatus: true,
                            fromLocation: true,
                            toLocation: true,
                        },
                    },
                    passengerBookings: {
                        select: {
                            totalAmount: true,
                            paymentStatus: true,
                            adultCount: true,
                            childCount: true,
                            infantCount: true,
                        },
                    },
                },
                orderBy: { date: "desc" },
                skip,
                take: limit,
            }),
            prisma.voyage.count({ where }),
            // For location filter dropdown
            prisma.location.findMany({
                where: { isActive: true },
                select: { code: true, name: true },
                orderBy: { code: "asc" },
            }),
        ]);

        // Apply cargoType filter in memory (after fetch)
        const filteredVoyages = cargoType
            ? voyages.filter((v) => {
                if (cargoType === "PASSENGER") return v.passengerBookings.length > 0;
                if (cargoType === "DRY") return v.cargoBookings.some((b) => b.type === "DRY");
                if (cargoType === "FROZEN") return v.cargoBookings.some((b) => b.type === "FROZEN");
                if (cargoType === "COOLER") return v.cargoBookings.some((b) => b.type === "COOLER");
                if (cargoType === "VEHICLE") return v.cargoBookings.some((b) => b.service === "CONTAINER");
                return true;
            })
            : voyages;

        const voyagesWithSummary = filteredVoyages.map((voyage) => {
            const bookings = voyage.cargoBookings;
            const passengers = voyage.passengerBookings;

            const dryCount = bookings.filter((b) => b.type === "DRY").length;
            const frozenCount = bookings.filter((b) => b.type === "FROZEN").length;
            const coolerCount = bookings.filter((b) => b.type === "COOLER").length;

            const totalAmount = [
                ...bookings.map((b) => b.totalAmount),
                ...passengers.map((b) => b.totalAmount),
            ].reduce((sum, a) => sum + a, 0);

            const paidAmount = [
                ...bookings.filter((b) => b.paymentStatus === "PAID").map((b) => b.totalAmount),
                ...passengers.filter((b) => b.paymentStatus === "PAID").map((b) => b.totalAmount),
            ].reduce((sum, a) => sum + a, 0);

            const totalPassengers = passengers.reduce(
                (sum, b) => sum + b.adultCount + b.childCount + b.infantCount, 0
            );

            return {
                id: voyage.id,
                voyageNo: voyage.voyageNo,
                shipName: voyage.shipName,
                date: voyage.date,
                status: voyage.status,
                from: voyage.from,
                to: voyage.to,
                stops: voyage.stops,
                summary: {
                    totalBookings: bookings.length + passengers.length,
                    cargoBookings: bookings.length,
                    passengerBookings: passengers.length,
                    totalPassengers,
                    dry: dryCount,
                    frozen: frozenCount,
                    cooler: coolerCount,
                    totalAmount,
                    paidAmount,
                    unpaidAmount: totalAmount - paidAmount,
                },
            };
        });

        return NextResponse.json({
            voyages: voyagesWithSummary,
            locations,
            pagination: {
                page,
                limit,
                total: cargoType ? filteredVoyages.length : total,
                totalPages: Math.ceil((cargoType ? filteredVoyages.length : total) / limit),
            },
        });
    } catch (error) {
        console.error("Manifest voyages list error:", error);
        return NextResponse.json({ error: "Failed to fetch voyages" }, { status: 500 });
    }
}