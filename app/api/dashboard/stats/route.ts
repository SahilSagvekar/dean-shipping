// ============================================
// GET /api/dashboard/stats - Dashboard statistics
// ============================================
// Aggregated stats for the admin dashboard

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireStaff } from "@/lib/auth";

export async function GET(request: NextRequest) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "today"; // today, 7d, 30d

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Calculate start date based on range
    let startDate: Date;
    let prevStartDate: Date;
    const isAllTime = range === "all";

    if (isAllTime) {
        startDate = new Date(0);
        prevStartDate = new Date(0);
    } else if (range === "7d") {
        startDate = new Date(today);
        startDate.setDate(startDate.getDate() - 7);
        prevStartDate = new Date(today);
        prevStartDate.setDate(prevStartDate.getDate() - 14);
    } else if (range === "30d") {
        startDate = new Date(today);
        startDate.setDate(startDate.getDate() - 30);
        prevStartDate = new Date(today);
        prevStartDate.setDate(prevStartDate.getDate() - 60);
    } else {
        // Default: today
        startDate = new Date(today);
        prevStartDate = new Date(today);
        prevStartDate.setDate(prevStartDate.getDate() - 1);
    }

    try {
        // Run all queries in parallel
        const [
            totalShipments,
            totalShipmentsPrev,
            paidInvoices,
            paidInvoicesPrev,
            totalRevenue,
            totalRevenuePrev,
            pendingPayments,
            pendingPickups,
            completedPickups,
            recentCargoBookings,
            allCargoBookingsInRange,
            recentPassengerBookings,
            recentActivity,
            upcomingVoyages,
            recentIncidents,
            openIncidentsCount,
            revenueChartData,
        ] = await Promise.all([
            // Total shipments in range
            prisma.cargoBooking.count({
                where: isAllTime ? {} : { createdAt: { gte: startDate, lt: tomorrow } },
            }),
            // Total shipments in previous range
            prisma.cargoBooking.count({
                where: isAllTime ? {} : { createdAt: { gte: prevStartDate, lt: startDate } },
            }),
            // Cash collected in range
            prisma.invoice.aggregate({
                where: isAllTime
                    ? { paymentStatus: "PAID" }
                    : { paidAt: { gte: startDate, lt: tomorrow }, paymentStatus: "PAID" },
                _sum: { totalAmount: true },
                _count: true,
            }),
            // Cash collected in previous range
            prisma.invoice.aggregate({
                where: isAllTime
                    ? { paymentStatus: "PAID" }
                    : { paidAt: { gte: prevStartDate, lt: startDate }, paymentStatus: "PAID" },
                _sum: { totalAmount: true },
            }),
            // Total revenue in range
            prisma.invoice.aggregate({
                where: isAllTime ? {} : { createdAt: { gte: startDate, lt: tomorrow } },
                _sum: { totalAmount: true },
            }),
            // Total revenue in previous range
            prisma.invoice.aggregate({
                where: isAllTime ? {} : { createdAt: { gte: prevStartDate, lt: startDate } },
                _sum: { totalAmount: true },
            }),
            // Pending payments (Global)
            prisma.invoice.aggregate({
                where: { paymentStatus: "UNPAID" },
                _count: true,
                _sum: { totalAmount: true },
            }),
            // Pending pickups in range
            prisma.cargoBooking.count({
                where: isAllTime
                    ? { paymentStatus: "UNPAID" }
                    : { paymentStatus: "UNPAID", bookingDate: { gte: startDate, lt: tomorrow } },
            }),
            // Completed pickups in range
            prisma.cargoBooking.count({
                where: isAllTime
                    ? { paymentStatus: "PAID" }
                    : { paymentStatus: "PAID", bookingDate: { gte: startDate, lt: tomorrow } },
            }),
            // Recent cargo bookings (limit for UI)
            prisma.cargoBooking.findMany({
                include: {
                    user: { select: { firstName: true, lastName: true } },
                    items: { select: { itemType: true, total: true } },
                    invoice: { select: { paymentMode: true, paymentStatus: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 15,
            }),
            // All cargo bookings in range (for export)
            prisma.cargoBooking.findMany({
                where: isAllTime ? {} : { createdAt: { gte: startDate, lt: tomorrow } },
                include: {
                    user: { select: { firstName: true, lastName: true } },
                    items: { select: { itemType: true, total: true } },
                    invoice: { select: { paymentMode: true, paymentStatus: true } },
                },
                orderBy: { createdAt: "desc" },
            }),
            // Recent passenger bookings
            prisma.passengerBooking.findMany({
                include: {
                    user: { select: { firstName: true, lastName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 5,
            }),
            // Recent audit logs
            prisma.auditLog.findMany({
                include: {
                    user: { select: { firstName: true, lastName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 10,
            }),
            // Upcoming voyages
            prisma.voyage.findMany({
                where: { date: { gte: new Date() } },
                include: {
                    from: { select: { code: true, name: true } },
                    to: { select: { code: true, name: true } },
                    stops: {
                        include: {
                            location: { select: { code: true, name: true } },
                        },
                        orderBy: { stopOrder: "asc" },
                    },
                    _count: {
                        select: {
                            cargoBookings: true,
                            passengerBookings: true,
                        },
                    },
                },
                orderBy: { date: "asc" },
                take: 5,
            }),
            // Recent incident reports
            prisma.incidentReport.findMany({
                where: { status: "OPEN" },
                include: {
                    reportedBy: { select: { firstName: true, lastName: true } },
                },
                orderBy: { createdAt: "desc" },
                take: 5,
            }),
            prisma.incidentReport.count({ where: { status: "OPEN" } }),
            // Revenue chart data — bucketed by range
            // today  → 6 x 4-hour buckets (00:00, 04:00, 08:00, 12:00, 16:00, 20:00)
            // 7d     → 7 daily buckets (Mon, Tue … Sun)
            // 30d    → 5 x weekly buckets (0-7 DAYS, 8-14 DAYS … 22-28 DAYS + remainder)
            // all    → monthly buckets
            (async () => {
                const invoices = await prisma.invoice.findMany({
                    where: {
                        createdAt: isAllTime ? undefined : { gte: startDate, lt: tomorrow },
                    },
                    select: { totalAmount: true, createdAt: true },
                    orderBy: { createdAt: "asc" },
                });

                // Don't return early — still build buckets showing $0 so chart renders

                // ── TODAY: 6 x 4-hour buckets ──────────────────────────
                if (range === "today") {
                    const buckets = [];
                    for (let i = 0; i < 6; i++) {
                        const bStart = new Date(startDate);
                        bStart.setHours(i * 4, 0, 0, 0);
                        const bEnd = new Date(startDate);
                        bEnd.setHours((i + 1) * 4, 0, 0, 0);
                        const total = invoices
                            .filter((inv) => inv.createdAt >= bStart && inv.createdAt < bEnd)
                            .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
                        const hour = i * 4;
                        const label = hour === 0 ? "12 AM" : hour < 12 ? `${hour} AM` : hour === 12 ? "12 PM" : `${hour - 12} PM`;
                        buckets.push({ name: label, value: Math.round(total * 100) / 100 });
                    }
                    return buckets;
                }

                // ── 7D: 7 daily buckets ────────────────────────────────
                if (range === "7d") {
                    const buckets = [];
                    for (let i = 0; i < 7; i++) {
                        const bStart = new Date(startDate);
                        bStart.setDate(bStart.getDate() + i);
                        bStart.setHours(0, 0, 0, 0);
                        const bEnd = new Date(bStart);
                        bEnd.setDate(bEnd.getDate() + 1);
                        const total = invoices
                            .filter((inv) => inv.createdAt >= bStart && inv.createdAt < bEnd)
                            .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
                        const label = bStart.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
                        buckets.push({ name: label, value: Math.round(total * 100) / 100 });
                    }
                    return buckets;
                }

                // ── 30D: 5 x 7-day buckets (matching the image style) ─
                if (range === "30d") {
                    const buckets = [];
                    const weekRanges = [
                        { label: "0-7 Days",   offset: 0, days: 7 },
                        { label: "8-14 Days",  offset: 7, days: 7 },
                        { label: "15-21 Days", offset: 14, days: 7 },
                        { label: "22-28 Days", offset: 21, days: 7 },
                        { label: "29-35 Days", offset: 28, days: 7 },
                    ];
                    for (const w of weekRanges) {
                        const bStart = new Date(startDate);
                        bStart.setDate(bStart.getDate() + w.offset);
                        bStart.setHours(0, 0, 0, 0);
                        const bEnd = new Date(bStart);
                        bEnd.setDate(bEnd.getDate() + w.days);
                        const total = invoices
                            .filter((inv) => inv.createdAt >= bStart && inv.createdAt < bEnd)
                            .reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);
                        buckets.push({ name: w.label, value: Math.round(total * 100) / 100 });
                    }
                    return buckets;
                }

                // ── ALL TIME: monthly buckets ──────────────────────────
                if (invoices.length === 0) return [];

                const firstDate = invoices[0].createdAt;
                const lastDate = invoices[invoices.length - 1].createdAt;

                // Build a bucket per calendar month
                const monthBuckets: Record<string, number> = {};
                const cur = new Date(firstDate.getFullYear(), firstDate.getMonth(), 1);
                const end = new Date(lastDate.getFullYear(), lastDate.getMonth() + 1, 1);

                while (cur < end) {
                    const key = cur.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
                    monthBuckets[key] = 0;
                    cur.setMonth(cur.getMonth() + 1);
                }

                for (const inv of invoices) {
                    const key = inv.createdAt.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
                    if (key in monthBuckets) {
                        monthBuckets[key] += inv.totalAmount || 0;
                    }
                }

                return Object.entries(monthBuckets).map(([name, value]) => ({
                    name,
                    value: Math.round(value * 100) / 100,
                }));
            })(),
        ]);

        console.log('[Dashboard] revenueChartData sample:', revenueChartData?.slice?.(0,3));

        // Calculate percentage changes
        const calcChange = (current: number, previous: number) => {
            if (previous === 0) return current > 0 ? 100 : 0;
            return Math.round(((current - previous) / previous) * 100);
        };

        const cashCurrent = paidInvoices._sum.totalAmount || 0;
        const cashPrev = paidInvoicesPrev._sum.totalAmount || 0;
        const revCurrent = totalRevenue._sum.totalAmount || 0;
        const revPrev = totalRevenuePrev._sum.totalAmount || 0;

        // Group cargo bookings by type for dashboard tables
        const dryShipments = recentCargoBookings.filter((b: any) => b.type === "DRY");
        const frozenShipments = recentCargoBookings.filter((b: any) => b.type === "FROZEN");
        const coolerShipments = recentCargoBookings.filter((b: any) => b.type === "COOLER");

        return NextResponse.json({
            range,
            stats: {
                totalShipmentsToday: totalShipments,
                shipmentsChange: calcChange(totalShipments, totalShipmentsPrev),
                cashCollectedToday: cashCurrent,
                cashChange: calcChange(cashCurrent, cashPrev),
                totalRevenueToday: revCurrent,
                revenueChange: calcChange(revCurrent, revPrev),
                pendingPaymentCount: pendingPayments._count || 0,
                pendingPaymentTotal: pendingPayments._sum.totalAmount || 0,
                pendingPickups,
                completedPickups,
                openIncidentsCount,
            },
            recentShipments: {
                dry: dryShipments.slice(0, 5),
                frozen: frozenShipments.slice(0, 5),
                cooler: coolerShipments.slice(0, 5),
            },
            allRecentShipments: allCargoBookingsInRange, // For CSV export
            recentActivity,
            recentPassengerBookings,
            upcomingVoyages,
            recentIncidents,
            revenueChartData,
        });
    } catch (error) {
        console.error("Dashboard stats error:", error);
        return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
    }
}