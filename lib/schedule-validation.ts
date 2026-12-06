// ============================================
// Schedule event validation (shared by API and UI)
// ============================================

export const MAX_EVENT_NOTES = 200;

/** Event types that happen at one place, so from and to may be the same. */
const SINGLE_LOCATION_TYPES = ["maintenance"];

/** "8:00 AM" / "08:00" / "2:30 pm" -> minutes since midnight, or null if unreadable. */
export function parseTimeToMinutes(value?: string | null): number | null {
    if (!value) return null;
    const m = String(value).trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
    if (!m) return null;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (min > 59) return null;
    const ap = m[3]?.toLowerCase();
    if (ap) {
        if (h < 1 || h > 12) return null;
        if (ap === "pm" && h !== 12) h += 12;
        if (ap === "am" && h === 12) h = 0;
    } else if (h > 23) {
        return null;
    }
    return h * 60 + min;
}

const norm = (s?: string | null) => (s || "").trim().toLowerCase();

/** Returns a list of problems. Empty list means the events are valid. */
export function validateScheduleEvents(events: any[] | undefined | null): string[] {
    const errors: string[] = [];
    (events || []).forEach((event, i) => {
        const label = `Journey ${i + 1}`;
        const from = norm(event.fromLocation || event.location);
        const to = norm(event.toLocation || event.location);
        const type = norm(event.type);

        if (from && to && from === to && !SINGLE_LOCATION_TYPES.includes(type)) {
            errors.push(`${label}: From and To cannot be the same place`);
        }

        const dep = event.departureTime || event.startTime;
        const arr = event.arrivalTime || event.endTime;
        const depMin = parseTimeToMinutes(dep);
        const arrMin = parseTimeToMinutes(arr);
        if (dep && depMin === null) errors.push(`${label}: Departure time "${dep}" is not a valid time`);
        if (arr && arrMin === null) errors.push(`${label}: Arrival time "${arr}" is not a valid time`);
        if (depMin !== null && arrMin !== null && arrMin <= depMin) {
            errors.push(`${label}: Arrival must be after departure`);
        }

        if (event.notes && String(event.notes).length > MAX_EVENT_NOTES) {
            errors.push(`${label}: Notes must be ${MAX_EVENT_NOTES} characters or fewer`);
        }

        (event.stops || []).forEach((stop: any, si: number) => {
            if (stop.notes && String(stop.notes).length > MAX_EVENT_NOTES) {
                errors.push(`${label}, stop ${si + 1}: Notes must be ${MAX_EVENT_NOTES} characters or fewer`);
            }
        });
    });
    return errors;
}
