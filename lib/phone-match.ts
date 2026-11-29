// Match a verified E.164 phone (e.g. "+12425551234") to a stored user.
// Users store countryCode ("+1") and mobileNumber ("2425551234") separately.
// Country codes are 1-4 digits, so we try every possible split and then compare
// countryCode + mobileNumber exactly. This replaces the old regex that stripped
// "+1" and turned +1242... into 25551234.

/** Possible national numbers for a phone, e.g. +12425551234 -> 2425551234, 425551234, ... */
export function nationalCandidates(phone: string): string[] {
    const digits = phone.replace(/\D/g, "");
    return [1, 2, 3, 4].map((k) => digits.slice(k)).filter((d) => d.length >= 4);
}

/** True when the user's stored countryCode + mobileNumber is exactly this phone. */
export function userMatchesPhone(
    user: { countryCode: string | null; mobileNumber: string },
    phone: string
): boolean {
    const digits = (s: string | null) => (s || "").replace(/\D/g, "");
    return digits(user.countryCode) + digits(user.mobileNumber) === phone.replace(/\D/g, "");
}
