"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";
import { cacheGet, cacheSet, queueAdd, generateLocalId, type CachedDeliveryItem } from "@/lib/offline-db";
import {
  Ship, Loader2, Search, Filter, X, Printer,
  ArrowDown, ArrowUp, Minus, MapPin, Calendar, Package,
  Users, ChevronDown, Anchor, RotateCcw,
  PenLine, Camera, CheckCircle2, ImagePlus, PackageCheck,
  ClipboardCheck,
} from "lucide-react";

interface VoyageStop {
  stopOrder: number;
  location: { id: string; code: string; name: string };
  arrivalTime: string | null;
  departureTime: string | null;
  activities: string[];
  notes: string | null;
}

interface VoyageSummary {
  totalBookings: number;
  cargoBookings: number;
  passengerBookings: number;
  totalPassengers: number;
  dry: number;
  frozen: number;
  cooler: number;
  totalAmount: number;
  paidAmount: number;
  unpaidAmount: number;
}

interface VoyageListItem {
  id: string;
  voyageNo: number;
  shipName: string;
  date: string;
  status: string;
  from: { code: string; name: string } | null;
  to: { code: string; name: string } | null;
  stops: VoyageStop[];
  summary: VoyageSummary;
}

interface StopBooking {
  id: string;
  manifestItemId?: string;
  invoiceNo?: string;
  fromLocation: string;
  toLocation: string;
  totalAmount: number;
  paymentStatus: string;
  bookingType: "CARGO" | "PASSENGER";
  loadStopOrder: number;
  unloadStopOrder: number;
  itemSummary: string;
  type?: string;
  service?: string;
  contactName?: string;
  name?: string;
  adultCount?: number;
  childCount?: number;
  infantCount?: number;
  user?: { firstName: string; lastName: string };
  items?: { itemType: string; quantity: number; total: number }[];
  invoice?: { paymentMode: string | null; paymentStatus: string } | null;
}

interface StopManifest {
  stopOrder: number;
  location: { id: string; code: string; name: string };
  arrivalTime: string | null;
  departureTime: string | null;
  activities: string[];
  notes: string | null;
  load: StopBooking[];
  unload: StopBooking[];
  staysOnBoard: StopBooking[];
  onBoard: StopBooking[];
}

interface VoyageDetail {
  voyage: { voyageNo: number; shipName: string; date: string; from: any; to: any };
  stops: StopManifest[];
  summary: any;
}

interface LocationOption { code: string; name: string; }

const CARGO_TYPES = [
  { value: "", label: "All Types" },
  { value: "DRY", label: "🟡 Dry Box" },
  { value: "FROZEN", label: "🔵 Frozen" },
  { value: "COOLER", label: "🟢 Cooler" },
  { value: "PASSENGER", label: "👤 Passenger" },
  { value: "VEHICLE", label: "🚗 Vehicle" },
];

const WEEK_OPTIONS = [
  { value: "", label: "All Dates" },
  { value: "last", label: "Last Week" },
  { value: "this", label: "This Week" },
  { value: "next", label: "Next Week" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Status" },
  { value: "SCHEDULED", label: "Scheduled" },
  { value: "BOARDING", label: "Boarding" },
  { value: "DEPARTED", label: "Departed" },
  { value: "ARRIVED", label: "Arrived" },
  { value: "COMPLETED", label: "Completed" },
];

function FilterBar({
  filters, onChange, locations,
}: {
  filters: Record<string, string>;
  onChange: (k: string, v: string) => void;
  locations: LocationOption[];
}) {
  const hasActive = Object.values(filters).some((v) => v !== "");

  return (
    <div className="bg-white border border-gray-100 rounded-2xl p-3 sm:p-4 mb-4 sm:mb-6 shadow-sm">
      <div className="flex flex-wrap gap-3 items-center overflow-x-auto">
        <div className="relative flex-1 min-w-[140px] max-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="number"
            placeholder="Voyage #"
            value={filters.search}
            onChange={(e) => onChange("search", e.target.value)}
            className="w-full h-10 pl-9 pr-3 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] focus:bg-white transition-colors"
          />
        </div>
        <div className="relative">
          <select value={filters.week} onChange={(e) => { onChange("week", e.target.value); onChange("dateFrom", ""); onChange("dateTo", ""); }} className="h-10 pl-3 pr-8 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] appearance-none cursor-pointer transition-colors">
            {WEEK_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        </div>
        <input type="date" value={filters.dateFrom} onChange={(e) => { onChange("dateFrom", e.target.value); onChange("week", ""); }} className="h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] transition-colors" title="From date" />
        <span className="text-gray-300 font-bold">→</span>
        <input type="date" value={filters.dateTo} onChange={(e) => { onChange("dateTo", e.target.value); onChange("week", ""); }} className="h-10 px-3 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] transition-colors" title="To date" />
        <div className="relative">
          <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <select value={filters.location} onChange={(e) => onChange("location", e.target.value)} className="h-10 pl-7 pr-8 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] appearance-none cursor-pointer transition-colors">
            <option value="">All Locations</option>
            {locations.map((l) => <option key={l.code} value={l.code}>{l.code} — {l.name}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        </div>
        <div className="relative">
          <Package className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <select value={filters.cargoType} onChange={(e) => onChange("cargoType", e.target.value)} className="h-10 pl-7 pr-8 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] appearance-none cursor-pointer transition-colors">
            {CARGO_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        </div>
        <div className="relative">
          <select value={filters.status} onChange={(e) => onChange("status", e.target.value)} className="h-10 px-3 pr-8 bg-gray-50 border border-gray-200 rounded-xl text-[13px] font-semibold outline-none focus:border-[#296341] appearance-none cursor-pointer transition-colors">
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        </div>
        {hasActive && (
          <button onClick={() => ["search","week","dateFrom","dateTo","location","cargoType","status"].forEach(k => onChange(k, ""))} className="h-10 px-4 bg-red-50 text-red-500 border border-red-200 rounded-xl text-[13px] font-bold flex items-center gap-1.5 hover:bg-red-100 transition-colors">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>
    </div>
  );
}

const STATUS_COLOR: Record<string, string> = {
  SCHEDULED: "bg-blue-50 text-blue-600 border-blue-200",
  BOARDING:  "bg-amber-50 text-amber-600 border-amber-200",
  DEPARTED:  "bg-purple-50 text-purple-600 border-purple-200",
  ARRIVED:   "bg-green-50 text-green-600 border-green-200",
  COMPLETED: "bg-gray-50 text-gray-500 border-gray-200",
  CANCELLED: "bg-red-50 text-red-500 border-red-200",
};

function VoyageCard({ voyage, isExpanded, onToggle, isAdmin, apiFetch }: {
  voyage: VoyageListItem; isExpanded: boolean; onToggle: () => void; isAdmin: boolean; apiFetch: any;
}) {
  const date = new Date(voyage.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const route = voyage.stops.length > 0 ? voyage.stops.map((s) => s.location.code).join(" → ") : `${voyage.from?.code ?? "?"} → ${voyage.to?.code ?? "?"}`;
  const statusClass = STATUS_COLOR[voyage.status] ?? STATUS_COLOR.SCHEDULED;
  const { summary: s } = voyage;
  const [detail, setDetail] = useState<VoyageDetail | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  useEffect(() => {
    if (!isExpanded || detail) return;
    setIsLoadingDetail(true);
    apiFetch(`/api/manifest/voyages/${voyage.id}`)
      .then((r: Response) => r.json())
      .then((d: VoyageDetail) => setDetail(d))
      .catch(() => toast.error("Failed to load manifest"))
      .finally(() => setIsLoadingDetail(false));
  }, [isExpanded]);

  const handleTrash = async (manifestItemId: string) => {
    if (!confirm("Move this item to trash?")) return;
    const res = await apiFetch(`/api/manifest/${manifestItemId}`, { method: "PATCH", body: JSON.stringify({ status: "TRASHED" }) });
    if (res.ok) { toast.success("Moved to trash"); setDetail(null); const r = await apiFetch(`/api/manifest/voyages/${voyage.id}`); if (r.ok) setDetail(await r.json()); }
    else toast.error("Failed");
  };

  const handlePrint = () => {
    if (!detail) return;
    const { voyage: v, stops } = detail;
    const dateStr = new Date(v.date).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    const routeStr = stops.map((s) => s.location.code).join(" → ");
    const html = `<!DOCTYPE html><html><head><title>Manifest #${v.voyageNo}</title><style>body{font-family:Arial,sans-serif;margin:20px;color:#333;font-size:12px}h1{color:#296341;font-size:20px}h2{color:#296341;font-size:14px;border-bottom:2px solid #296341;padding-bottom:4px;margin-top:16px}table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}th{background:#e8f4ee;font-weight:bold}.paid{color:green;font-weight:bold}.unpaid{color:red;font-weight:bold}@media print{body{margin:10px}}</style></head><body><h1>MANIFEST — Voyage #${v.voyageNo}</h1><p>${v.shipName} | ${dateStr} | ${routeStr}</p>${stops.map((stop) => `<h2>${stop.location.code} — ${stop.location.name}${stop.arrivalTime ? ` | Arrive: ${stop.arrivalTime}` : ""}${stop.departureTime ? ` | Depart: ${stop.departureTime}` : ""}</h2>${[...stop.load.map((b: any) => ({...b,_a:"LOAD"})),...stop.unload.map((b: any) => ({...b,_a:"UNLOAD"})),...stop.staysOnBoard.map((b: any) => ({...b,_a:"ON BOARD"}))].map((b: any) => `<table><tr><th>Action</th><th>Invoice</th><th>Type</th><th>Name</th><th>Details</th><th>Amount</th><th>Payment</th></tr><tr><td>${b._a}</td><td>${b.invoiceNo||"—"}</td><td>${b.bookingType}</td><td>${b.user?`${b.user.firstName} ${b.user.lastName}`:b.contactName||b.name||"—"}</td><td>${b.itemSummary}</td><td>$${b.totalAmount.toFixed(2)}</td><td class="${b.paymentStatus==="PAID"?"paid":"unpaid"}">${b.paymentStatus}</td></tr></table>`).join("")}`).join("")}<script>window.onload=function(){window.print()}<\/script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { toast.error("Allow popups to print"); return; }
    w.document.write(html); w.document.close();
  };

  return (
    <div className={`bg-white border rounded-2xl transition-all duration-200 overflow-hidden ${isExpanded ? "border-[#296341]/30 shadow-md" : "border-gray-100 hover:shadow-sm hover:border-[#296341]/20"}`}>
      <button onClick={onToggle} className="w-full flex flex-col sm:flex-row sm:items-center gap-0 text-left">
        <div className="flex items-center gap-3 px-3 sm:px-5 py-3 sm:py-4 flex-1 min-w-0">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${isExpanded ? "bg-[#296341]" : "bg-[#296341]/10"}`}>
            <Ship className={`w-5 h-5 ${isExpanded ? "text-white" : "text-[#296341]"}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[17px] font-black text-gray-900">#{voyage.voyageNo}</span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${statusClass}`}>{voyage.status}</span>
              <span className="text-[12px] text-gray-400 font-medium">{voyage.shipName}</span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-3 h-3 text-gray-400 flex-shrink-0" />
              <span className="text-[13px] text-gray-600 font-semibold truncate">{route}</span>
            </div>
          </div>
        </div>
        <div className="hidden lg:flex items-center gap-2 px-4 border-l border-gray-100 py-4">
          <Calendar className="w-4 h-4 text-gray-400" />
          <span className="text-[13px] font-bold text-gray-600 whitespace-nowrap">{date}</span>
        </div>
        <div className="flex items-center gap-4 px-4 pb-3 sm:py-4 sm:border-l border-gray-100 overflow-x-auto scrollbar-hide">
          {s.cargoBookings > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Cargo</p><p className="text-[16px] font-black text-gray-800">{s.cargoBookings}</p></div>}
          {s.totalPassengers > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Pax</p><p className="text-[16px] font-black text-purple-600">{s.totalPassengers}</p></div>}
          {s.dry > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-amber-500 font-bold uppercase tracking-wide">Dry</p><p className="text-[16px] font-black text-amber-600">{s.dry}</p></div>}
          {s.frozen > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-blue-400 font-bold uppercase tracking-wide">Frozen</p><p className="text-[16px] font-black text-blue-600">{s.frozen}</p></div>}
          {s.cooler > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-green-500 font-bold uppercase tracking-wide">Cooler</p><p className="text-[16px] font-black text-green-600">{s.cooler}</p></div>}
          <div className="text-center flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Revenue</p><p className="text-[15px] font-black text-gray-800">${s.totalAmount.toFixed(0)}</p></div>
          {s.unpaidAmount > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-red-400 font-bold uppercase tracking-wide">Unpaid</p><p className="text-[15px] font-black text-red-600">${s.unpaidAmount.toFixed(0)}</p></div>}
        </div>
        <div className="px-5 pb-4 sm:py-4 sm:border-l border-gray-100 flex-shrink-0 flex items-center">
          <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
        </div>
      </button>
      {isExpanded && (
        <div className="border-t border-gray-100">
          {detail && (
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 px-4 sm:px-5 py-3 bg-gray-50 border-b border-gray-100">
              <div className="flex gap-4 sm:gap-5 flex-1 overflow-x-auto">
                <div className="text-center flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Bookings</p><p className="text-lg font-black text-gray-800">{detail.summary.totalBookings}</p></div>
                <div className="text-center flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Revenue</p><p className="text-lg font-black text-gray-800">${detail.summary.totalAmount?.toFixed(0)}</p></div>
                <div className="text-center flex-shrink-0"><p className="text-[10px] text-green-500 font-bold uppercase tracking-wide">Paid</p><p className="text-lg font-black text-green-600">${detail.summary.paidAmount?.toFixed(0)}</p></div>
                {detail.summary.unpaidAmount > 0 && <div className="text-center flex-shrink-0"><p className="text-[10px] text-red-400 font-bold uppercase tracking-wide">Unpaid</p><p className="text-lg font-black text-red-500">${detail.summary.unpaidAmount?.toFixed(0)}</p></div>}
              </div>
              <button onClick={handlePrint} className="flex items-center gap-1.5 text-[13px] font-bold text-gray-500 hover:text-gray-800 transition-colors flex-shrink-0">
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          )}
          <div className="px-3 sm:px-4 py-4 space-y-3">
            {isLoadingDetail ? (
              <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 animate-spin text-[#296341]" /></div>
            ) : !detail ? null : detail.stops.length === 0 ? (
              <p className="text-center py-8 text-gray-400 text-[13px]">No stops configured</p>
            ) : (
              detail.stops.map((stop, idx) => {
                const isFirst = idx === 0, isLast = idx === detail.stops.length - 1;
                const label = isFirst ? "Departure" : isLast ? "Final Stop" : `Stop ${stop.stopOrder}`;
                const total = stop.load.length + stop.unload.length + stop.staysOnBoard.length;
                return (
                  <div key={stop.stopOrder} className="border border-gray-100 rounded-xl overflow-hidden">
                    <div className="bg-gray-50 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center gap-2 sm:gap-3 border-b border-gray-100">
                      <div className="w-6 h-6 bg-[#296341] rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-white text-[10px] font-black">{stop.stopOrder}</span>
                      </div>
                      <span className="font-black text-gray-900">{stop.location.code}</span>
                      <span className="text-[12px] sm:text-[13px] text-gray-500">{stop.location.name}</span>
                      <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase">{label}</span>
                      <div className="flex-1" />
                      <div className="flex items-center gap-2 text-[11px] text-gray-400 flex-shrink-0">
                        {stop.arrivalTime && <span>Arr {stop.arrivalTime}</span>}
                        {stop.departureTime && <span>Dep {stop.departureTime}</span>}
                        <span className="font-bold text-gray-500">{total} items</span>
                      </div>
                    </div>
                    <div className="py-1">
                      {total === 0 ? (
                        <p className="text-center py-4 text-[12px] text-gray-400 italic">No activity</p>
                      ) : (
                        <>
                          <StopSection title="Loading" icon={<ArrowDown className="w-3.5 h-3.5 text-emerald-500" />} bookings={stop.load} action="load" isAdmin={isAdmin} onTrash={handleTrash} />
                          <StopSection title="Unloading" icon={<ArrowUp className="w-3.5 h-3.5 text-amber-500" />} bookings={stop.unload} action="unload" isAdmin={isAdmin} onTrash={handleTrash} />
                          <StopSection title="Stays On Board" icon={<Minus className="w-3.5 h-3.5 text-blue-400" />} bookings={stop.staysOnBoard} action="stays" />
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BookingRow({ b, action, isAdmin, onTrash }: {
  b: StopBooking; action: "load" | "unload" | "stays"; isAdmin?: boolean; onTrash?: (id: string) => void;
}) {
  const name = b.user ? `${b.user.firstName} ${b.user.lastName}` : b.contactName || b.name || "—";
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 py-2.5 px-3 sm:px-4 rounded-lg hover:bg-gray-50 transition-colors group border-b border-gray-50 last:border-0">
      <div className="flex items-center gap-2">
        <div className="flex-shrink-0">
          {action === "load"   && <ArrowDown className="w-4 h-4 text-emerald-500" />}
          {action === "unload" && <ArrowUp   className="w-4 h-4 text-amber-500" />}
          {action === "stays"  && <Minus     className="w-4 h-4 text-blue-400" />}
        </div>
        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${b.bookingType === "CARGO" ? "bg-amber-50 text-amber-700" : "bg-purple-50 text-purple-700"}`}>{b.bookingType}</span>
        <span className="sm:hidden font-mono text-[11px] font-bold text-gray-400 flex-shrink-0">{b.invoiceNo ?? "—"}</span>
      </div>
      <span className="font-mono text-[12px] font-bold text-gray-500 flex-shrink-0 w-24 hidden sm:block">{b.invoiceNo ?? "—"}</span>
      <div className="flex-1 min-w-0 pl-6 sm:pl-0">
        <span className="text-[12px] sm:text-[13px] font-medium text-gray-700 truncate block">{name}</span>
        <span className="sm:hidden text-[11px] text-gray-400 truncate block">{b.itemSummary}</span>
      </div>
      <span className="text-[12px] text-gray-500 truncate max-w-[160px] hidden sm:block">{b.itemSummary}</span>
      <span className="text-[13px] font-bold text-gray-800 flex-shrink-0 pl-6 sm:pl-0">${b.totalAmount.toFixed(0)}</span>
      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 pl-6 sm:pl-0 self-start sm:self-auto ${b.paymentStatus === "PAID" ? "bg-green-50 text-green-600" : "bg-red-50 text-red-500"}`}>{b.paymentStatus}</span>
      {isAdmin && action === "unload" && onTrash && b.manifestItemId && (
        <button onClick={() => onTrash(b.manifestItemId!)} className="text-[11px] text-red-400 hover:text-red-600 font-bold opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">🗑</button>
      )}
    </div>
  );
}

function StopSection({ title, icon, bookings, action, isAdmin, onTrash }: {
  title: string; icon: React.ReactNode; bookings: StopBooking[];
  action: "load" | "unload" | "stays"; isAdmin?: boolean; onTrash?: (id: string) => void;
}) {
  if (bookings.length === 0) return null;
  return (
    <div className="mb-3">
      <div className="flex items-center gap-2 mb-1 px-3 sm:px-4">{icon}<span className="text-[12px] font-black uppercase tracking-widest text-gray-500">{title} ({bookings.length})</span></div>
      {bookings.map((b) => <BookingRow key={b.id} b={b} action={action} isAdmin={isAdmin} onTrash={onTrash} />)}
    </div>
  );
}

function VoyageDetailModal({ voyageId, onClose, isAdmin }: { voyageId: string; onClose: () => void; isAdmin: boolean }) {
  const { apiFetch } = useAuth();
  const [detail, setDetail] = useState<VoyageDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const loadDetail = useCallback(async () => {
    setIsLoading(true);
    try { const res = await apiFetch(`/api/manifest/voyages/${voyageId}`); if (res.ok) setDetail(await res.json()); else toast.error("Failed to load manifest"); }
    catch { toast.error("Failed to load manifest"); }
    finally { setIsLoading(false); }
  }, [voyageId, apiFetch]);
  useEffect(() => { loadDetail(); }, [loadDetail]);
  const handleTrash = async (manifestItemId: string) => {
    if (!confirm("Move this item to trash?")) return;
    const res = await apiFetch(`/api/manifest/${manifestItemId}`, { method: "PATCH", body: JSON.stringify({ status: "TRASHED" }) });
    if (res.ok) { toast.success("Moved to trash"); loadDetail(); } else toast.error("Failed");
  };
  const handlePrint = () => {
    if (!detail) return;
    const { voyage, stops } = detail;
    const date = new Date(voyage.date).toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    const route = stops.map((s) => s.location.code).join(" → ");
    const html = `<!DOCTYPE html><html><head><title>Manifest #${voyage.voyageNo}</title><style>body{font-family:Arial,sans-serif;margin:20px;color:#333;font-size:12px}h1{color:#296341;font-size:20px}h2{color:#296341;font-size:14px;border-bottom:2px solid #296341;padding-bottom:4px;margin-top:16px}table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #ccc;padding:4px 8px;text-align:left}th{background:#e8f4ee;font-weight:bold}.paid{color:green;font-weight:bold}.unpaid{color:red;font-weight:bold}@media print{body{margin:10px}}</style></head><body><h1>MANIFEST — Voyage #${voyage.voyageNo}</h1><p>${voyage.shipName} | ${date} | Route: ${route}</p>${stops.map((stop) => `<h2>${stop.location.code} — ${stop.location.name}${stop.arrivalTime ? ` | Arrive: ${stop.arrivalTime}` : ""}${stop.departureTime ? ` | Depart: ${stop.departureTime}` : ""}</h2>${[...stop.load.map(b=>({...b,_a:"LOAD"})),...stop.unload.map(b=>({...b,_a:"UNLOAD"})),...stop.staysOnBoard.map(b=>({...b,_a:"ON BOARD"}))].map(b=>`<table><tr><th>Action</th><th>Invoice</th><th>Type</th><th>Name</th><th>Details</th><th>Amount</th><th>Payment</th></tr><tr><td>${(b as any)._a}</td><td>${b.invoiceNo||"—"}</td><td>${b.bookingType}</td><td>${b.user?`${b.user.firstName} ${b.user.lastName}`:b.contactName||b.name||"—"}</td><td>${b.itemSummary}</td><td>$${b.totalAmount.toFixed(2)}</td><td class="${b.paymentStatus==="PAID"?"paid":"unpaid"}">${b.paymentStatus}</td></tr></table>`).join("")}`).join("")}<script>window.onload=function(){window.print()}<\/script></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { toast.error("Allow popups to print"); return; }
    w.document.write(html); w.document.close();
  };
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-start justify-center z-50 overflow-y-auto py-4 px-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[900px] my-4">
        <div className="bg-[#296341] text-white rounded-t-2xl px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between">
          <div>{detail && (<><h2 className="text-xl sm:text-2xl font-black">Voyage #{detail.voyage.voyageNo}</h2><p className="text-white/70 text-[12px] sm:text-[13px] mt-0.5">{detail.voyage.shipName} · {new Date(detail.voyage.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · {detail.stops.map((s) => s.location.code).join(" → ")}</p></>)}</div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="bg-white/15 hover:bg-white/25 text-white px-3 sm:px-4 py-2 rounded-xl font-bold text-[12px] sm:text-[13px] flex items-center gap-1.5 transition-colors"><Printer className="w-4 h-4" /> Print</button>
            <button onClick={onClose} className="bg-white/15 hover:bg-white/25 text-white p-2 rounded-xl transition-colors"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {detail && (
          <div className="flex flex-wrap gap-4 sm:gap-6 px-4 sm:px-6 py-3 sm:py-4 bg-gray-50 border-b text-center overflow-x-auto">
            <div className="flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Bookings</p><p className="text-xl font-black text-gray-800">{detail.summary.totalBookings}</p></div>
            <div className="flex-shrink-0"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wide">Revenue</p><p className="text-xl font-black text-gray-800">${detail.summary.totalAmount?.toFixed(0)}</p></div>
            <div className="flex-shrink-0"><p className="text-[10px] text-green-500 font-bold uppercase tracking-wide">Paid</p><p className="text-xl font-black text-green-600">${detail.summary.paidAmount?.toFixed(0)}</p></div>
            <div className="flex-shrink-0"><p className="text-[10px] text-red-400 font-bold uppercase tracking-wide">Unpaid</p><p className="text-xl font-black text-red-500">${detail.summary.unpaidAmount?.toFixed(0)}</p></div>
          </div>
        )}
        <div className="px-3 sm:px-4 py-4 space-y-4 max-h-[65vh] overflow-y-auto">
          {isLoading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-[#296341]" /></div>
          ) : !detail ? null : detail.stops.length === 0 ? (
            <div className="text-center py-12 text-gray-400"><Anchor className="w-12 h-12 mx-auto mb-3 opacity-30" /><p>No stops configured</p></div>
          ) : (
            detail.stops.map((stop, idx) => {
              const isFirst = idx === 0, isLast = idx === detail.stops.length - 1;
              const label = isFirst ? "Departure" : isLast ? "Final Stop" : `Stop ${stop.stopOrder}`;
              const total = stop.load.length + stop.unload.length + stop.staysOnBoard.length;
              return (
                <div key={stop.stopOrder} className="border border-gray-100 rounded-xl overflow-hidden">
                  <div className="bg-gray-50 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center gap-2 sm:gap-3 border-b border-gray-100">
                    <div className="w-7 h-7 bg-[#296341] rounded-full flex items-center justify-center flex-shrink-0"><span className="text-white text-[11px] font-black">{stop.stopOrder}</span></div>
                    <span className="font-black text-gray-900">{stop.location.code}</span>
                    <span className="text-[12px] sm:text-[13px] text-gray-600">{stop.location.name}</span>
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase">{label}</span>
                    <div className="flex-1" />
                    <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-[12px] text-gray-400 flex-shrink-0">
                      {stop.arrivalTime && <span>Arr {stop.arrivalTime}</span>}
                      {stop.departureTime && <span>Dep {stop.departureTime}</span>}
                      <span className="font-bold text-gray-600">{total} items</span>
                    </div>
                  </div>
                  <div className="py-1">
                    {total === 0 ? <p className="text-center py-4 text-[12px] text-gray-400 italic">No activity</p> : (
                      <>
                        <StopSection title="Loading" icon={<ArrowDown className="w-3.5 h-3.5 text-emerald-500" />} bookings={stop.load} action="load" isAdmin={isAdmin} onTrash={handleTrash} />
                        <StopSection title="Unloading" icon={<ArrowUp className="w-3.5 h-3.5 text-amber-500" />} bookings={stop.unload} action="unload" isAdmin={isAdmin} onTrash={handleTrash} />
                        <StopSection title="Stays On Board" icon={<Minus className="w-3.5 h-3.5 text-blue-400" />} bookings={stop.staysOnBoard} action="stays" />
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function DeliveryModal({ item, onClose, onSave }: {
  item: any; onClose: () => void;
  onSave: (data: { deliverySignature: string; deliveryPhotoUrl?: string }) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [isDrawing, setIsDrawing] = React.useState(false);
  const [hasSig, setHasSig] = React.useState(false);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(item.deliveryPhotoUrl || null);
  const [isSaving, setIsSaving] = React.useState(false);
  React.useEffect(() => {
    if (item.deliverySignature && canvasRef.current) {
      const img = new Image(); img.onload = () => canvasRef.current?.getContext("2d")?.drawImage(img, 0, 0); img.src = item.deliverySignature; setHasSig(true);
    }
  }, [item.deliverySignature]);
  const getPos = (e: any) => { const rect = canvasRef.current!.getBoundingClientRect(); const sx = canvasRef.current!.width / rect.width; const sy = canvasRef.current!.height / rect.height; if (e.touches) return { x: (e.touches[0].clientX - rect.left) * sx, y: (e.touches[0].clientY - rect.top) * sy }; return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy }; };
  const startDraw = (e: any) => { e.preventDefault(); setIsDrawing(true); setHasSig(true); const ctx = canvasRef.current?.getContext("2d"); if (ctx) { const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); } };
  const draw = (e: any) => { e.preventDefault(); if (!isDrawing) return; const ctx = canvasRef.current?.getContext("2d"); if (ctx) { const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.strokeStyle = "#132540"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.stroke(); } };
  const endDraw = () => setIsDrawing(false);
  const clearSig = () => { const ctx = canvasRef.current?.getContext("2d"); if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height); setHasSig(false); };
  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = (ev) => setPhotoPreview(ev.target?.result as string); reader.readAsDataURL(file); };
  const handleSave = async () => { if (!hasSig) { toast.error("Customer signature is required"); return; } setIsSaving(true); const sig = canvasRef.current?.toDataURL("image/png") || ""; onSave({ deliverySignature: sig, deliveryPhotoUrl: photoPreview || undefined }); };
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 space-y-4 sm:space-y-5 max-h-[95vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div><h2 className="text-lg font-black text-[#132540]">Confirm Delivery</h2><p className="text-xs text-gray-500 mt-0.5">{item.invoiceNo} — {item.customerName} — {item.fromLocation} → {item.toLocation}</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors"><X className="w-5 h-5" /></button>
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5"><PenLine className="w-4 h-4" /> Customer Signature *</label>
            {hasSig && <button onClick={clearSig} className="text-xs text-red-500 hover:underline">Clear</button>}
          </div>
          <canvas ref={canvasRef} width={480} height={160} className="w-full border-2 border-dashed border-[#296341]/40 rounded-xl bg-gray-50 touch-none cursor-crosshair" onMouseDown={startDraw} onMouseMove={draw} onMouseUp={endDraw} onMouseLeave={endDraw} onTouchStart={startDraw} onTouchMove={draw} onTouchEnd={endDraw} />
          {!hasSig && <p className="text-xs text-gray-400 text-center mt-1">Customer signs here</p>}
        </div>
        <div>
          <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5 mb-2"><Camera className="w-4 h-4" /> Item Photo <span className="text-gray-400 font-normal ml-1">(optional)</span></label>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhoto} />
          {photoPreview ? (
            <div className="relative"><img src={photoPreview} alt="item" className="w-full h-36 sm:h-40 object-cover rounded-xl border border-gray-200" /><button onClick={() => setPhotoPreview(null)} className="absolute top-2 right-2 bg-white/80 rounded-full p-1 hover:bg-white"><X className="w-4 h-4" /></button></div>
          ) : (
            <button onClick={() => fileRef.current?.click()} className="w-full h-20 sm:h-24 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-[#296341]/40 hover:text-[#296341] transition-colors">
              <ImagePlus className="w-6 h-6" /><span className="text-xs font-bold">Take / upload photo of item</span>
            </button>
          )}
        </div>
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-bold hover:bg-gray-200 transition-colors">Cancel</button>
          <button onClick={handleSave} disabled={isSaving || !hasSig} className="flex-1 bg-[#296341] text-white rounded-xl py-3 font-bold hover:bg-[#1e4a2e] transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Confirm Delivery
          </button>
        </div>
      </div>
    </div>
  );
}

const DELIVERY_CACHE_KEY = "manifest-deliveries";

interface DeliveryCacheEntry {
  items: CachedDeliveryItem[];
  voyages: any[];
  locationPairs: { fromLocation: string; toLocation: string }[];
  cachedAt: number;
}

async function loadDeliveryCache(): Promise<DeliveryCacheEntry | null> {
  try { return await cacheGet<DeliveryCacheEntry>(DELIVERY_CACHE_KEY); } catch { return null; }
}
async function saveDeliveryCache(entry: DeliveryCacheEntry): Promise<void> {
  try { await cacheSet(DELIVERY_CACHE_KEY, entry); } catch { /* non-fatal */ }
}

function filterDeliveryItems(items: CachedDeliveryItem[], opts: { search: string; voyageFilter: string; locationFilter: string; statusTab: "pending" | "delivered" | "all"; typeFilter: "" | "CARGO" | "PASSENGER"; unpaidOnly: boolean; }): CachedDeliveryItem[] {
  const { search, voyageFilter, locationFilter, statusTab, typeFilter, unpaidOnly } = opts;
  return items.filter((item) => {
    if (typeFilter && item.type !== typeFilter) return false;
    if (unpaidOnly && item.paymentStatus !== "UNPAID") return false;
    if (voyageFilter && item.voyageId !== voyageFilter) return false;
    if (locationFilter) { const [from, to] = locationFilter.split("|"); if (from && item.fromLocation !== from) return false; if (to && item.toLocation !== to) return false; }
    if (statusTab === "pending" && item.deliveredAt) return false;
    if (statusTab === "delivered" && !item.deliveredAt) return false;
    if (search) { const q = search.toLowerCase(); return item.invoiceNo.toLowerCase().includes(q) || item.customerName.toLowerCase().includes(q) || item.fromLocation.toLowerCase().includes(q) || item.toLocation.toLowerCase().includes(q); }
    return true;
  });
}

function DeliveryTab({ apiFetch }: { apiFetch: any }) {
  const [items, setItems]                   = React.useState<CachedDeliveryItem[]>([]);
  const [allCachedItems, setAllCachedItems] = React.useState<CachedDeliveryItem[]>([]);
  const [voyages, setVoyages]               = React.useState<any[]>([]);
  const [locationPairs, setLocationPairs]   = React.useState<{fromLocation: string; toLocation: string}[]>([]);
  const [pendingCount, setPendingCount]     = React.useState(0);
  const [deliveredCount, setDeliveredCount] = React.useState(0);
  const [isLoading, setIsLoading]           = React.useState(true);
  const [isOffline, setIsOffline]           = React.useState(false);
  const [fromCache, setFromCache]           = React.useState(false);
  const [search, setSearch]                 = React.useState("");
  const [voyageFilter, setVoyageFilter]     = React.useState("");
  const [locationFilter, setLocationFilter] = React.useState("");
  const [statusTab, setStatusTab]           = React.useState<"pending" | "delivered" | "all">("pending");
  const [typeFilter, setTypeFilter]         = React.useState<"" | "CARGO" | "PASSENGER">("");
  const [unpaidOnly, setUnpaidOnly]         = React.useState(false);
  const [deliveryTarget, setDeliveryTarget] = React.useState<any | null>(null);

  React.useEffect(() => {
    const up = () => setIsOffline(false), down = () => setIsOffline(true);
    setIsOffline(!navigator.onLine);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);

  React.useEffect(() => {
    if (!fromCache) return;
    setIsLoading(true);
    const filtered = filterDeliveryItems(allCachedItems, { search, voyageFilter, locationFilter, statusTab, typeFilter, unpaidOnly });
    setItems(filtered);
    setPendingCount(allCachedItems.filter(i => !i.deliveredAt).length);
    setDeliveredCount(allCachedItems.filter(i => !!i.deliveredAt).length);
    setIsLoading(false);
  }, [fromCache, allCachedItems, search, voyageFilter, locationFilter, statusTab, typeFilter, unpaidOnly]);

  const load = React.useCallback(async () => {
    if (!navigator.onLine) {
      if (allCachedItems.length > 0) return;
      setIsLoading(true);
      try {
        const cached = await loadDeliveryCache();
        if (cached) { setAllCachedItems(cached.items); setVoyages(cached.voyages); setLocationPairs(cached.locationPairs); setFromCache(true); }
        else { setItems([]); toast("No cached deliveries available offline", { icon: "📴" }); }
      } finally { setIsLoading(false); }
      return;
    }
    setFromCache(false);
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (voyageFilter) params.set("voyageId", voyageFilter);
      if (typeFilter) params.set("type", typeFilter);
      if (unpaidOnly) params.set("unpaid", "true");
      if (locationFilter) { const [from, to] = locationFilter.split("|"); if (from) params.set("from", from); if (to) params.set("to", to); }
      if (statusTab === "all" || statusTab === "delivered") params.set("delivered", "true");
      const res = await apiFetch(`/api/manifest/deliveries?${params}`);
      if (res.ok) {
        const d = await res.json();
        const raw: CachedDeliveryItem[] = d.items ?? [];
        setItems(statusTab === "delivered" ? raw.filter((i) => i.deliveredAt) : raw);
        setVoyages(d.voyages ?? []); setLocationPairs(d.locationPairs ?? []);
        setPendingCount(d.pendingCount ?? 0); setDeliveredCount(d.deliveredCount ?? 0);
        try {
          const fullRes = await apiFetch("/api/manifest/deliveries?delivered=true");
          if (fullRes.ok) {
            const fullData = await fullRes.json();
            await saveDeliveryCache({ items: fullData.items ?? [], voyages: fullData.voyages ?? [], locationPairs: fullData.locationPairs ?? [], cachedAt: Date.now() });
            setAllCachedItems(fullData.items ?? []);
          }
        } catch { /* non-fatal */ }
      }
    } finally { setIsLoading(false); }
  }, [apiFetch, search, voyageFilter, locationFilter, statusTab, typeFilter, unpaidOnly, allCachedItems.length]);

  React.useEffect(() => { if (!navigator.onLine && fromCache) return; load(); }, [search, voyageFilter, locationFilter, statusTab, typeFilter, unpaidOnly]); // eslint-disable-line
  React.useEffect(() => { load(); }, []); // eslint-disable-line
  React.useEffect(() => { if (!isOffline) { setFromCache(false); setAllCachedItems([]); load(); } }, [isOffline]); // eslint-disable-line

  const handleSave = async (data: { deliverySignature: string; deliveryPhotoUrl?: string }) => {
    if (!deliveryTarget) return;
    if (!navigator.onLine) {
      try {
        const token = localStorage.getItem("token") ?? "";
        const localId = generateLocalId();
        await queueAdd({ id: localId, timestamp: Date.now(), status: "PENDING", url: "/api/manifest/deliveries", method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: deliveryTarget.id, type: deliveryTarget.type, ...data }), displayLabel: `Delivery: ${deliveryTarget.invoiceNo} — ${deliveryTarget.customerName}` });
        const cached = await loadDeliveryCache();
        if (cached) {
          const now = new Date().toISOString();
          cached.items = cached.items.map((i) => i.id === deliveryTarget.id ? { ...i, deliveredAt: now, deliverySignature: data.deliverySignature, deliveryPhotoUrl: data.deliveryPhotoUrl ?? null, _pendingDelivery: true } : i);
          await saveDeliveryCache(cached); setAllCachedItems(cached.items);
        }
        toast.success("Queued for sync when online", { icon: "📴" }); setDeliveryTarget(null);
      } catch { toast.error("Failed to queue delivery"); }
      return;
    }
    const res = await apiFetch("/api/manifest/deliveries", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: deliveryTarget.id, type: deliveryTarget.type, ...data }) });
    if (res.ok) { toast.success("Delivery confirmed!"); setDeliveryTarget(null); load(); }
    else { const d = await res.json(); toast.error(d.error || "Failed to confirm delivery"); }
  };

  const hasFilters = !!(search || voyageFilter || locationFilter || typeFilter || unpaidOnly);

  return (
    <div>
      {deliveryTarget && <DeliveryModal item={deliveryTarget} onClose={() => setDeliveryTarget(null)} onSave={handleSave} />}

      {isOffline && (
        <div className="flex items-center gap-2 mb-4 px-3 sm:px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-[12px] sm:text-[13px] font-bold">
          <span>📴</span><span>Offline — showing cached data.</span>
          {fromCache && <span className="font-normal text-amber-600 ml-1">Confirmations will sync when back online.</span>}
          {!fromCache && <span className="font-normal text-amber-600 ml-1">No cached data available yet.</span>}
        </div>
      )}

      {/* Status tabs */}
      <div className="flex gap-2 mb-4 flex-wrap">
        <button onClick={() => setStatusTab("pending")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${statusTab === "pending" ? "bg-amber-500 text-white border-amber-500" : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"}`}>
          Pending <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${statusTab === "pending" ? "bg-white/25 text-white" : "bg-amber-100 text-amber-700"}`}>{pendingCount}</span>
        </button>
        <button onClick={() => setStatusTab("delivered")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${statusTab === "delivered" ? "bg-green-600 text-white border-green-600" : "bg-green-50 text-green-700 border-green-200 hover:bg-green-100"}`}>
          Delivered <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${statusTab === "delivered" ? "bg-white/25 text-white" : "bg-green-100 text-green-700"}`}>{deliveredCount}</span>
        </button>
        <button onClick={() => setStatusTab("all")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${statusTab === "all" ? "bg-[#132540] text-white border-[#132540]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"}`}>All</button>
      </div>

      {/* Secondary filters */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <div className="relative flex-1 min-w-[160px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Invoice, customer..." className="w-full pl-8 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-[12px] sm:text-[13px] outline-none focus:border-[#296341] focus:ring-2 focus:ring-[#296341]/10" />
          {search && <button onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500"><X className="w-3.5 h-3.5" /></button>}
        </div>
        <select value={voyageFilter} onChange={(e) => setVoyageFilter(e.target.value)} className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-[12px] sm:text-[13px] outline-none focus:border-[#296341] min-w-[130px] sm:min-w-[150px]">
          <option value="">All voyages</option>
          {voyages.map((v: any) => <option key={v.id} value={v.id}>#{v.voyageNo} — {new Date(v.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</option>)}
        </select>
        {locationPairs.length > 0 && (
          <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-[12px] sm:text-[13px] outline-none focus:border-[#296341] min-w-[120px] sm:min-w-[130px]">
            <option value="">All locations</option>
            {locationPairs.map((l, i) => <option key={i} value={`${l.fromLocation}|${l.toLocation}`}>{l.fromLocation} → {l.toLocation}</option>)}
          </select>
        )}
        <button onClick={() => setTypeFilter(typeFilter === "CARGO" ? "" : "CARGO")} className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-[12px] font-bold border transition-colors ${typeFilter === "CARGO" ? "bg-blue-600 text-white border-blue-600" : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"}`}><Package className="w-3.5 h-3.5" /> Cargo</button>
        <button onClick={() => setTypeFilter(typeFilter === "PASSENGER" ? "" : "PASSENGER")} className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-[12px] font-bold border transition-colors ${typeFilter === "PASSENGER" ? "bg-purple-600 text-white border-purple-600" : "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"}`}><Users className="w-3.5 h-3.5" /> Pax</button>
        <button onClick={() => setUnpaidOnly(!unpaidOnly)} className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-[12px] font-bold border transition-colors ${unpaidOnly ? "bg-red-500 text-white border-red-500" : "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"}`}>Unpaid</button>
        {hasFilters && <button onClick={() => { setSearch(""); setVoyageFilter(""); setLocationFilter(""); setTypeFilter(""); setUnpaidOnly(false); }} className="flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl text-[11px] sm:text-[12px] font-bold border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 transition-colors"><X className="w-3.5 h-3.5" /> Clear</button>}
      </div>

      <p className="text-[12px] text-gray-400 font-medium mb-3">{items.length} item{items.length !== 1 ? "s" : ""}{hasFilters && " — filtered"}</p>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-10 h-10 animate-spin text-[#296341]" /></div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 sm:py-20 bg-white rounded-2xl border border-gray-100">
          <PackageCheck className="w-12 h-12 sm:w-14 sm:h-14 mx-auto mb-4 text-gray-200" />
          <p className="text-base sm:text-lg font-bold text-gray-600">{statusTab === "pending" ? "All deliveries confirmed" : "No items found"}</p>
          <p className="text-[12px] sm:text-[13px] text-gray-400 mt-1">{hasFilters ? "Try removing some filters" : statusTab === "pending" ? "Nothing left to deliver" : ""}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item: any) => (
            <div key={item.id} className={`border rounded-xl p-3 sm:p-4 transition-colors ${item.deliveredAt ? "bg-green-50 border-green-200" : "bg-white border-gray-100 hover:border-gray-200"}`}>
              {/* Mobile layout */}
              <div className="flex items-start gap-2 sm:hidden">
                <span className={`flex-shrink-0 mt-0.5 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-tight ${item.type === "CARGO" ? "bg-blue-50 text-blue-700" : "bg-purple-50 text-purple-700"}`}>{item.type === "CARGO" ? "Cargo" : "Pax"}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-[12px] text-gray-900">{item.invoiceNo}</span>
                    <span className="text-[12px] text-gray-700 truncate">{item.customerName}</span>
                    {item.paymentStatus === "UNPAID" && <span className="text-[10px] font-bold bg-red-50 text-red-500 px-1.5 py-0.5 rounded-full">Unpaid</span>}
                  </div>
                  <p className="text-[11px] text-gray-400 mt-0.5">{item.fromLocation} → {item.toLocation}</p>
                  {item.voyageNo && <p className="text-[11px] text-gray-400">Voyage #{item.voyageNo}</p>}
                  {item.deliveredAt && <p className="text-[10px] text-green-600 font-bold mt-0.5">{(item as any)._pendingDelivery ? "⏳ Pending sync" : `✓ ${new Date(item.deliveredAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}`}</p>}
                </div>
                <div className="flex-shrink-0">
                  {item.deliveredAt ? (
                    <button onClick={() => setDeliveryTarget(item)} disabled={!!(item as any)._pendingDelivery} className="flex items-center gap-1 px-2.5 py-1.5 bg-white text-green-700 border border-green-200 rounded-lg text-[11px] font-bold disabled:opacity-40">
                      <CheckCircle2 className="w-3 h-3" />{(item as any)._pendingDelivery ? "Queued" : "Proof"}
                    </button>
                  ) : (
                    <button onClick={() => setDeliveryTarget(item)} className="flex items-center gap-1 px-2.5 py-1.5 bg-[#296341] text-white rounded-lg text-[11px] font-bold">
                      <PenLine className="w-3 h-3" /> Confirm
                    </button>
                  )}
                </div>
              </div>
              {/* Desktop layout */}
              <div className="hidden sm:flex items-center gap-4">
                <span className={`flex-shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-tight ${item.type === "CARGO" ? "bg-blue-50 text-blue-700" : "bg-purple-50 text-purple-700"}`}>{item.type === "CARGO" ? "Cargo" : "Pax"}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[13px] text-gray-900">{item.invoiceNo}</span>
                    <span className="text-[12px] text-gray-400">·</span>
                    <span className="text-[13px] text-gray-700">{item.customerName}</span>
                    {item.voyageNo && <span className="text-[11px] text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">Voyage #{item.voyageNo}</span>}
                    {item.paymentStatus === "UNPAID" && <span className="text-[10px] font-bold bg-red-50 text-red-500 px-2 py-0.5 rounded-full">Unpaid</span>}
                  </div>
                  <p className="text-[12px] text-gray-500 mt-0.5">{item.fromLocation} → {item.toLocation} — {item.summary}</p>
                  {item.deliveredAt && <p className="text-[11px] text-green-600 font-bold mt-0.5">{(item as any)._pendingDelivery ? "⏳ Pending sync — will confirm when online" : `Delivered ${new Date(item.deliveredAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} · ${new Date(item.deliveredAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`}</p>}
                </div>
                {item.deliveredAt ? (
                  <button onClick={() => setDeliveryTarget(item)} disabled={!!(item as any)._pendingDelivery} className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 bg-white text-green-700 border border-green-200 rounded-xl text-[12px] font-bold hover:bg-green-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {(item as any)._pendingDelivery ? "Queued" : "View proof"}
                  </button>
                ) : (
                  <button onClick={() => setDeliveryTarget(item)} className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 bg-[#296341] text-white rounded-xl text-[12px] font-bold hover:bg-[#1e4a2e] transition-colors">
                    <PenLine className="w-3.5 h-3.5" /> Confirm
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TrashTab({ apiFetch }: { apiFetch: any }) {
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const load = useCallback(async () => { setIsLoading(true); try { const res = await apiFetch("/api/manifest/trash"); if (res.ok) { const d = await res.json(); setItems(d.items ?? []); } } finally { setIsLoading(false); } }, [apiFetch]);
  useEffect(() => { load(); }, [load]);
  const restore = async (id: string) => { const res = await apiFetch(`/api/manifest/${id}`, { method: "PATCH", body: JSON.stringify({ status: "UNLOADED" }) }); if (res.ok) { toast.success("Restored"); load(); } else toast.error("Failed to restore"); };
  if (isLoading) return <div className="flex justify-center py-20"><Loader2 className="w-10 h-10 animate-spin text-red-400" /></div>;
  if (items.length === 0) return <div className="text-center py-20 bg-red-50 rounded-2xl border border-red-100"><p className="text-4xl mb-3">🗑</p><p className="text-lg font-bold text-gray-600">Trash is empty</p><p className="text-[13px] text-gray-400 mt-1">Items moved to trash appear here</p></div>;
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-gray-400 mb-4">{items.length} item{items.length !== 1 ? "s" : ""} — stored in database, hidden from manifests</p>
      {items.map((item: any) => (
        <div key={item.id} className="bg-white border border-red-100 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap"><span className="text-[11px] font-black bg-red-50 text-red-500 px-2 py-0.5 rounded-full">TRASHED</span><span className="font-bold text-gray-800">{item.invoiceNo}</span>{item.voyage && <span className="text-[12px] text-gray-400">Voyage #{item.voyage.voyageNo}</span>}</div>
            <p className="text-[12px] sm:text-[13px] text-gray-600">{item.senderName} → {item.receiverName || "—"}</p>
            <p className="text-[11px] sm:text-[12px] text-gray-400 truncate">{item.itemDetails}</p>
            {item.trashedAt && <p className="text-[11px] text-gray-300 mt-1">Trashed {new Date(item.trashedAt).toLocaleDateString("en-GB")}</p>}
          </div>
          <button onClick={() => restore(item.id)} className="flex-shrink-0 bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 px-3 sm:px-4 py-2 rounded-lg font-bold text-[12px] sm:text-[13px] flex items-center gap-1.5 transition-colors">
            <RotateCcw className="w-3.5 h-3.5" /> Restore
          </button>
        </div>
      ))}
    </div>
  );
}

const DEFAULT_FILTERS = { search: "", week: "", dateFrom: "", dateTo: "", location: "", cargoType: "", status: "" };

export default function ManifestPage() {
  const { apiFetch, user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [activeTab, setActiveTab] = useState<"voyages" | "deliveries" | "trash">("voyages");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [voyages, setVoyages] = useState<VoyageListItem[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [expandedVoyageId, setExpandedVoyageId] = useState<string | null>(null);

  const updateFilter = (key: string, value: string) => { setFilters((prev) => ({ ...prev, [key]: value })); setPage(1); };

  const fetchVoyages = useCallback(async (p = 1) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ page: String(p), limit: "20" });
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
      const res = await apiFetch(`/api/manifest/voyages?${params}`);
      if (res.ok) { const data = await res.json(); setVoyages(data.voyages ?? []); setLocations(data.locations ?? []); setTotalPages(data.pagination?.totalPages ?? 1); setTotal(data.pagination?.total ?? 0); setPage(p); }
      else toast.error("Failed to load voyages");
    } catch { toast.error("Failed to load voyages"); }
    finally { setIsLoading(false); }
  }, [apiFetch, filters]);

  useEffect(() => { if (activeTab === "voyages") fetchVoyages(1); }, [filters, activeTab]);

  // Warm delivery cache on mount (background, non-blocking)
  useEffect(() => {
    if (!navigator.onLine) return;
    const warm = async () => {
      try {
        const res = await apiFetch("/api/manifest/deliveries?delivered=true");
        if (res.ok) { const data = await res.json(); await saveDeliveryCache({ items: data.items ?? [], voyages: data.voyages ?? [], locationPairs: data.locationPairs ?? [], cachedAt: Date.now() }); }
      } catch { /* best effort */ }
    };
    const t = setTimeout(warm, 1500);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line

  return (
    <div className="min-h-screen bg-[#f8faf9]">
      <div className="bg-[#132540] px-4 sm:px-6 py-4 sm:py-8 mb-4 sm:mb-6">
        <div className="max-w-[1100px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/10 rounded-2xl flex items-center justify-center flex-shrink-0"><Ship className="w-5 h-5 sm:w-6 sm:h-6 text-white" /></div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">Freight Manifest</h1>
              <p className="text-white/50 text-[12px] sm:text-[13px]">{user?.firstName} {user?.lastName}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 bg-white/10 rounded-xl p-1 overflow-x-auto w-full sm:w-auto">
            <button onClick={() => setActiveTab("voyages")} className={`px-3 sm:px-4 py-2 rounded-lg font-bold text-[12px] sm:text-[13px] transition-colors whitespace-nowrap ${activeTab === "voyages" ? "bg-white text-[#132540]" : "text-white/70 hover:text-white"}`}>Voyages</button>
            <button onClick={() => setActiveTab("deliveries")} className={`px-3 sm:px-4 py-2 rounded-lg font-bold text-[12px] sm:text-[13px] transition-colors flex items-center gap-1 sm:gap-1.5 whitespace-nowrap ${activeTab === "deliveries" ? "bg-[#296341] text-white" : "text-white/70 hover:text-white"}`}><ClipboardCheck className="w-3 sm:w-3.5 h-3 sm:h-3.5" /> Deliveries</button>
            {isAdmin && <button onClick={() => setActiveTab("trash")} className={`px-3 sm:px-4 py-2 rounded-lg font-bold text-[12px] sm:text-[13px] transition-colors whitespace-nowrap ${activeTab === "trash" ? "bg-red-500 text-white" : "text-white/70 hover:text-white"}`}>🗑 Trash</button>}
          </div>
        </div>
      </div>

      <div className="max-w-[1100px] mx-auto px-3 sm:px-6">
        {activeTab === "trash" && isAdmin ? (
          <TrashTab apiFetch={apiFetch} />
        ) : activeTab === "deliveries" ? (
          <DeliveryTab apiFetch={apiFetch} />
        ) : (
          <>
            <FilterBar filters={filters} onChange={updateFilter} locations={locations} />
            {!isLoading && <p className="text-[13px] text-gray-400 font-medium mb-3">{total} voyage{total !== 1 ? "s" : ""} found</p>}
            {isLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="w-10 h-10 animate-spin text-[#296341]" /></div>
            ) : voyages.length === 0 ? (
              <div className="text-center py-20 bg-white rounded-2xl border border-gray-100">
                <Ship className="w-14 h-14 mx-auto mb-4 text-gray-200" />
                <p className="text-lg font-bold text-gray-600">No voyages found</p>
                <p className="text-[13px] text-gray-400 mt-1">Try adjusting your filters</p>
                <button onClick={() => setFilters(DEFAULT_FILTERS)} className="mt-4 px-4 py-2 bg-[#296341] text-white rounded-xl font-bold text-[13px] hover:bg-[#1e4d31] transition-colors">Clear filters</button>
              </div>
            ) : (
              <div className="space-y-3">
                {voyages.map((v) => (
                  <VoyageCard key={v.id} voyage={v} isExpanded={expandedVoyageId === v.id} onToggle={() => setExpandedVoyageId(expandedVoyageId === v.id ? null : v.id)} isAdmin={isAdmin} apiFetch={apiFetch} />
                ))}
              </div>
            )}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-8">
                <button onClick={() => fetchVoyages(page - 1)} disabled={page <= 1 || isLoading} className="px-4 py-2 bg-white border border-gray-200 rounded-xl font-bold text-[13px] disabled:opacity-30 hover:border-[#296341] transition-colors">← Prev</button>
                <span className="text-[13px] font-bold text-gray-500">Page {page} of {totalPages}</span>
                <button onClick={() => fetchVoyages(page + 1)} disabled={page >= totalPages || isLoading} className="px-4 py-2 bg-white border border-gray-200 rounded-xl font-bold text-[13px] disabled:opacity-30 hover:border-[#296341] transition-colors">Next →</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}