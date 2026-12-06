// Single place for the app's time zone (Bahamas = Eastern, observes DST).
export const APP_TIME_ZONE = "America/Nassau";

export function formatAppDate(value: string | number | Date, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
    return new Intl.DateTimeFormat("en-US", { timeZone: APP_TIME_ZONE, ...opts }).format(new Date(value));
}

export function formatAppDateTime(value: string | number | Date) {
    return formatAppDate(value, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
}
