// ============================================
// POST /api/upload - Upload files to Supabase Storage
// ============================================

import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import prisma from "@/lib/prisma";

const BUCKET_NAME = "uploads";
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_IMAGE_DIMENSION = 1400;
const JPEG_QUALITY = 80;

// Ensure bucket exists and is public
async function ensureBucket() {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = buckets?.some((b) => b.name === BUCKET_NAME);
    if (!exists) {
        await supabase.storage.createBucket(BUCKET_NAME, {
            public: true,
            fileSizeLimit: 10 * 1024 * 1024,
        });
        console.log("[upload] Created bucket:", BUCKET_NAME);
    }
}

// Compress image using sharp (optional — if not available, skip)
async function compressImage(buffer: Buffer<ArrayBuffer>, mimeType: string): Promise<{ buffer: Buffer<ArrayBuffer>; mimeType: string }> {
    if (mimeType === "application/pdf") return { buffer, mimeType };
    try {
        const sharp = (await import("sharp")).default;
        const compressed = await sharp(buffer)
            .resize(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, {
                fit: "inside",
                withoutEnlargement: true,
            })
            .jpeg({ quality: JPEG_QUALITY })
            .toBuffer();
        return { buffer: compressed as Buffer<ArrayBuffer>, mimeType: "image/jpeg" };
    } catch (err: any) {
        console.warn("[upload] sharp not available, using original:", err?.message);
        return { buffer: buffer as Buffer<ArrayBuffer>, mimeType };
    }
}

export async function POST(request: NextRequest) {
    const result = await requireAuth(request);
    if (result instanceof NextResponse) return result;

    try {
        const formData = await request.formData();
        const file = formData.get("file") as File;
        const bookingType = formData.get("bookingType") as string;
        const bookingId = formData.get("bookingId") as string;
        const imageType = formData.get("imageType") as string;
        const caption = formData.get("caption") as string | null;

        if (!file || !imageType) {
            return NextResponse.json(
                { error: "Missing required fields: file, imageType" },
                { status: 400 }
            );
        }

        if (!ALLOWED_TYPES.includes(file.type)) {
            return NextResponse.json(
                { error: `Invalid file type: ${file.type}. Allowed: JPEG, PNG, WebP, HEIC, PDF` },
                { status: 400 }
            );
        }

        if (file.size > MAX_SIZE) {
            return NextResponse.json(
                { error: "File too large. Maximum 10MB." },
                { status: 400 }
            );
        }

        // Ensure bucket exists
        await ensureBucket();

        // Read file and compress
        let buffer = Buffer.from(await file.arrayBuffer()) as Buffer<ArrayBuffer>;
        let mimeType = file.type;
        ({ buffer, mimeType } = await compressImage(buffer, mimeType));

        // Build path
        const timestamp = Date.now();
        const ext = mimeType === "application/pdf" ? "pdf" : "jpg";
        const folder = bookingId
            ? `${bookingType || "general"}/${bookingId}`
            : `general/${imageType}`;
        const path = `${folder}/${imageType}-${timestamp}.${ext}`;

        // Upload to Supabase
        const { data, error } = await supabase.storage
            .from(BUCKET_NAME)
            .upload(path, buffer, { contentType: mimeType, upsert: true });

        if (error) {
            console.error("[upload] Supabase error:", error);
            return NextResponse.json(
                { error: `Storage upload failed: ${error.message}` },
                { status: 500 }
            );
        }

        // Get public URL
        const { data: urlData } = supabase.storage
            .from(BUCKET_NAME)
            .getPublicUrl(data.path);

        const publicUrl = urlData.publicUrl;

        // Save reference in DB
        let bookingImage = null;
        if (bookingId && (bookingType === "cargo" || bookingType === "passenger")) {
            const imageData: any = {
                imageUrl: publicUrl,
                imageType,
                caption: caption || null,
            };
            if (bookingType === "cargo") imageData.cargoBookingId = bookingId;
            else if (bookingType === "passenger") imageData.passengerBookingId = bookingId;

            bookingImage = await prisma.bookingImage.create({ data: imageData });
        }

        return NextResponse.json({ image: bookingImage, url: publicUrl }, { status: 201 });

    } catch (error: any) {
        const msg = error?.message ?? String(error);
        console.error("[upload] Unhandled error:", msg);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}