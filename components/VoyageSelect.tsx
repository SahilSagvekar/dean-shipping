"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

// Searchable voyage picker. Replaces long native <select> lists.
// Shows only voyages in the next `defaultDays` days at first; search or
// "Show later voyages" reaches the rest, so the list never becomes a wall.

export interface VoyageLike {
    id: string;
    voyageNo: number | string;
    date?: string;
    departureDate?: string;
    shipName?: string;
    ship?: { name?: string };
    from?: { code?: string; name?: string } | null;
    to?: { code?: string; name?: string } | null;
}

interface Props {
    voyages: VoyageLike[];
    value: string;
    onChange: (voyageId: string) => void;
    disabled?: boolean;
    loading?: boolean;
    placeholder?: string;
    className?: string; // classes for the closed button
    defaultDays?: number;
}

const fmt = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const labelOf = (v: VoyageLike) => {
    const ship = v.ship?.name || v.shipName || "Vessel";
    const route = v.from?.code && v.to?.code ? ` | ${v.from.code} → ${v.to.code}` : "";
    const d = fmt(v.date || v.departureDate);
    return `#${v.voyageNo} - ${ship}${d ? ` (${d})` : ""}${route}`;
};

export default function VoyageSelect({
    voyages, value, onChange, disabled, loading, placeholder = "Select a voyage (optional)", className = "", defaultDays = 14,
}: Props) {
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState("");
    const [showAll, setShowAll] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);

    const sorted = useMemo(
        () => [...voyages].sort((a, b) => +new Date(a.date || a.departureDate || 0) - +new Date(b.date || b.departureDate || 0)),
        [voyages]
    );
    const cutoff = Date.now() + defaultDays * 86400000;
    const query = q.trim().toLowerCase();

    const list = sorted.filter((v) => {
        if (query) return labelOf(v).toLowerCase().includes(query);
        if (showAll) return true;
        const t = +new Date(v.date || v.departureDate || 0);
        return t <= cutoff || v.id === value;
    });
    const hidden = !query && !showAll ? sorted.length - list.length : 0;
    const current = sorted.find((v) => v.id === value);

    const pick = (id: string) => { onChange(id); setOpen(false); setQ(""); };

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                disabled={disabled || loading}
                onClick={() => setOpen((o) => !o)}
                className={`${className} flex items-center justify-between text-left disabled:opacity-60 disabled:cursor-not-allowed`}
            >
                <span className="truncate">
                    {loading ? "Loading voyages..." : current ? labelOf(current) : sorted.length === 0 ? "No upcoming voyages available" : placeholder}
                </span>
                <ChevronDown className="w-5 h-5 shrink-0 ml-2 text-[#296341]" />
            </button>

            {open && (
                <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100">
                        <Search className="w-4 h-4 text-gray-400" />
                        <input
                            autoFocus
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                            placeholder="Search voyage no, ship, route, date"
                            className="flex-1 min-w-0 outline-none text-sm"
                        />
                        {q && <button type="button" onClick={() => setQ("")}><X className="w-4 h-4 text-gray-400" /></button>}
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                        <button type="button" onClick={() => pick("")} className="w-full text-left px-4 py-2 text-sm text-gray-500 hover:bg-gray-50">
                            {placeholder}
                        </button>
                        {list.map((v) => (
                            <button
                                type="button"
                                key={v.id}
                                onClick={() => pick(v.id)}
                                className={`w-full text-left px-4 py-2 text-sm hover:bg-[#f0f7f3] ${v.id === value ? "bg-[#f0f7f3] font-bold" : ""}`}
                            >
                                {labelOf(v)}
                            </button>
                        ))}
                        {list.length === 0 && <div className="px-4 py-3 text-sm text-gray-500">No voyages match</div>}
                        {hidden > 0 && (
                            <button type="button" onClick={() => setShowAll(true)} className="w-full px-4 py-2 text-sm font-bold text-[#296341] hover:bg-gray-50 border-t border-gray-100">
                                Show {hidden} later voyage{hidden > 1 ? "s" : ""}
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
