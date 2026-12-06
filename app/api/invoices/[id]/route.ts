// ============================================
// GET /api/invoices/[id]
// PATCH /api/invoices/[id] - Update payment status
// DELETE /api/invoices/[id]
// ============================================

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { authenticateRequest, requireAuth, requireStaff, createAuditLog, getClientIp } from "@/lib/auth";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    // Invoice numbers are stored as DSL-2026-0001 but shown as #DSL-2026-0001; accept both
    const invoiceKey = id.trim().replace(/^#/, "");


    // Try to find by ID first, then by invoice number
    let invoice = await prisma.invoice.findUnique({
        where: { id },
        include: {
            user: {
                select: {
                    firstName: true,
                    lastName: true,
                    email: true,
                    mobileNumber: true,
                },
            },
            cargoBooking: {
                include: {
                    items: true,
                    images: true
                },
            },
            passengerBooking: {
                include: {
                    images: true,
                    luggage: true
                },
            },
        },
    });

    // If not found by ID, try invoice number
    if (!invoice) {
        invoice = await prisma.invoice.findFirst({
            where: {
                OR: [
                    { invoiceNo: { equals: invoiceKey, mode: "insensitive" } },
                    { invoiceNo: { equals: `#${invoiceKey}`, mode: "insensitive" } },
                ],
            },
            include: {
                user: {
                    select: {
                        firstName: true,
                        lastName: true,
                        email: true,
                        mobileNumber: true,
                    },
                },
                cargoBooking: {
                    include: {
                        items: true,
                        images: true
                    },
                },
                passengerBooking: {
                    include: {
                        images: true,
                        luggage: true
                    },
                },
            },
        });
    }

    if (!invoice) {
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // The Pay Now page looks invoices up without login, so this stays reachable.
    // Staff and the invoice owner get everything. Anyone else gets only what is
    // needed to pay: no email, phone, photos, ID documents or contact details.
    const viewer = await authenticateRequest(request);
    const isStaffViewer = !!viewer && viewer.role !== "USER";
    const isOwner = !!viewer && viewer.id === invoice.userId;
    if (!isStaffViewer && !isOwner) {
        const cb: any = invoice.cargoBooking;
        const pb: any = invoice.passengerBooking;
        return NextResponse.json({
            invoice: {
                id: invoice.id,
                invoiceNo: invoice.invoiceNo,
                subtotal: invoice.subtotal,
                vatPercent: invoice.vatPercent,
                vatAmount: invoice.vatAmount,
                totalAmount: invoice.totalAmount,
                paidAmount: invoice.paidAmount,
                paymentStatus: invoice.paymentStatus,
                paymentMode: invoice.paymentMode,
                paidAt: invoice.paidAt,
                user: invoice.user
                    ? { firstName: invoice.user.firstName, lastName: (invoice.user.lastName || "").charAt(0) }
                    : null,
                cargoBooking: cb ? {
                    fromLocation: cb.fromLocation,
                    toLocation: cb.toLocation,
                    service: cb.service,
                    items: (cb.items || []).map((i: any) => ({
                        itemType: i.itemType, quantity: i.quantity, unitPrice: i.unitPrice, total: i.total,
                    })),
                } : null,
                passengerBooking: pb ? {
                    fromLocation: pb.fromLocation,
                    toLocation: pb.toLocation,
                    adultCount: pb.adultCount,
                    childCount: pb.childCount,
                    infantCount: pb.infantCount,
                } : null,
            },
        });
    }

    return NextResponse.json({ invoice });
}


export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const { id } = await params;
    const body = await request.json();

    try {
        // Find the invoice first
        const existingInvoice = await prisma.invoice.findUnique({
            where: { id },
        });

        if (!existingInvoice) {
            return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
        }

        const updateData: any = {};

        if (body.paymentStatus !== undefined) {
            updateData.paymentStatus = body.paymentStatus;
            if (body.paymentStatus === "PAID") {
                updateData.paidAt = new Date();
                updateData.paidAmount = existingInvoice.totalAmount;
            } else {
                updateData.paidAt = null;
                updateData.paidAmount = 0;
            }
        }

        if (body.paymentMode !== undefined) {
            updateData.paymentMode = body.paymentMode;
        }

        const invoice = await prisma.$transaction(async (tx) => {
            // Update invoice
            const updatedInvoice = await tx.invoice.update({
                where: { id },
                data: updateData,
            });

            // ── Clear reminder notifications when marked as PAID ──
            if (body.paymentStatus === "PAID") {
                await tx.notification.deleteMany({
                    where: {
                        userId: updatedInvoice.userId,
                        type: "payment_reminder",
                        isRead: false,
                    },
                });
            }

            // Sync payment status to the linked booking
            if (body.paymentStatus) {
                if (updatedInvoice.cargoBookingId) {
                    await tx.cargoBooking.update({
                        where: { id: updatedInvoice.cargoBookingId },
                        data: { paymentStatus: body.paymentStatus },
                    });
                }
                if (updatedInvoice.passengerBookingId) {
                    await tx.passengerBooking.update({
                        where: { id: updatedInvoice.passengerBookingId },
                        data: { paymentStatus: body.paymentStatus },
                    });
                }
            }

            return updatedInvoice;
        });

        await createAuditLog({
            userId: result.user.id,
            action: "UPDATE_INVOICE_PAYMENT",
            entity: "invoice",
            entityId: id,
            metadata: {
                invoiceNo: invoice.invoiceNo,
                paymentStatus: body.paymentStatus,
                paymentMode: body.paymentMode,
                previousStatus: existingInvoice.paymentStatus
            },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({
            invoice,
            message: `Invoice ${invoice.invoiceNo} updated successfully`
        });
    } catch (error: any) {
        console.error("Update invoice error:", error);
        if (error.code === "P2025") {
            return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
        }
        return NextResponse.json({ error: "Update failed" }, { status: 500 });
    }
}

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const result = await requireStaff(request);
    if (result instanceof NextResponse) return result;

    const { id } = await params;

    // Only admins can delete invoices
    if (result.user.role !== "ADMIN") {
        return NextResponse.json(
            { error: "Only administrators can delete invoices" },
            { status: 403 }
        );
    }

    try {
        const invoice = await prisma.invoice.delete({
            where: { id },
        });

        await createAuditLog({
            userId: result.user.id,
            action: "DELETE_INVOICE",
            entity: "invoice",
            entityId: id,
            metadata: { invoiceNo: invoice.invoiceNo },
            ipAddress: getClientIp(request),
        });

        return NextResponse.json({
            message: "Invoice deleted successfully",
            invoiceNo: invoice.invoiceNo
        });
    } catch (error: any) {
        if (error.code === "P2025") {
            return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
        }
        return NextResponse.json({ error: "Delete failed" }, { status: 500 });
    }
}