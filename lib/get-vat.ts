// ============================================================
// getGlobalVat — server-side helper
// ============================================================
// Fetches the global VAT percentage from SystemSetting.
// Falls back to 12% if not set.
// Used by all booking API routes so VAT is always in sync
// with whatever the admin sets on the price management page.
// ============================================================

import prisma from "@/lib/prisma";

const VAT_KEY = "GLOBAL_VAT";
const DEFAULT_VAT = 12;

export async function getGlobalVat(): Promise<number> {
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: VAT_KEY },
        });
        if (!setting) return DEFAULT_VAT;
        const parsed = parseFloat(setting.value);
        return isNaN(parsed) ? DEFAULT_VAT : parsed;
    } catch {
        return DEFAULT_VAT;
    }
}

// Returns the VAT as a decimal multiplier e.g. 12% → 0.12
export async function getGlobalVatRate(): Promise<number> {
    const vat = await getGlobalVat();
    return vat / 100;
}