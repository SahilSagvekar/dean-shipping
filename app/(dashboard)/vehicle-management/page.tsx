"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { toast } from "sonner";
import {
  ChevronDown, ChevronUp, Trash2, Loader2, X, Car,
  Save, Ship, ArrowRight, Anchor, CheckSquare, Square,
  CreditCard, Search, Camera, PenLine, CheckCircle2,
  ImagePlus, PhoneCall, Truck, PackageCheck, WifiOff,
} from "lucide-react";
import { useSidebar } from "@/components/sidebar";
import DashboardBanner from "@/components/ui/DashboardBanner";
import image2 from "@/app/assets/cc1821c6ea8a81adb203fcf9b1bb2ee371bbcbed.png";
import imgLogo from "@/app/assets/0630bc807bbd9122cb449e66c33d18d13536d121.png";
import VoyageSelect from "@/components/VoyageSelect";
import {
  cacheGet, cacheSet, queueAdd, generateLocalId,
  type CachedVehicle, type CachedVoyage,
} from "@/lib/offline-db";

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────

interface Location { id: string; code: string; name: string; }
interface Vehicle {
  id: string; registrationNo: string; ownerName: string; ownerEmail?: string;
  contactNo: string; vehicleType: string; fromLocation: string; toLocation: string;
  bookingDate: string; status: "PENDING" | "IN_DOCK" | "IN_TRANSIT" | "DELIVERED" | "CANCELLED";
  paymentStatus: "PAID" | "UNPAID" | "PARTIAL"; totalAmount: number; notes?: string;
  createdAt: string; invoiceNo?: string; pickupSignature?: string;
  possessionPhotoUrl?: string; pickedUpAt?: string; isTrashed?: boolean; trashedAt?: string;
  _pendingAdd?: boolean; _pendingUpdate?: boolean;
}
interface Pagination { page: number; limit: number; total: number; totalPages: number; }
interface VoyageStop { id: string; location: Location; stopOrder?: number; order?: number; }
interface Voyage {
  id: string; voyageNo: string | number; date?: string; departureDate?: string;
  ship?: { name: string }; shipName?: string; from?: Location; to?: Location; stops?: VoyageStop[];
}

// ─────────────────────────────────────────────────────────────
// OFFLINE CACHE HELPERS
// ─────────────────────────────────────────────────────────────

const VEHICLE_CACHE_KEY = "vehicle-waitlist";

interface VehicleCacheEntry {
  vehicles: Vehicle[];
  filterVoyages: { id: string; voyageNo: number; date: string; shipName: string }[];
  filterLocations: { fromLocation: string; toLocation: string }[];
  cachedAt: number;
}

async function loadVehicleCache(): Promise<VehicleCacheEntry | null> {
  try { return await cacheGet<VehicleCacheEntry>(VEHICLE_CACHE_KEY); } catch { return null; }
}
async function saveVehicleCache(e: VehicleCacheEntry): Promise<void> {
  try { await cacheSet(VEHICLE_CACHE_KEY, e); } catch { /* non-fatal */ }
}

function filterLocally(
  vehicles: Vehicle[],
  opts: { search: string; statusFilter: string; pickupFilter: boolean; unpaidFilter: boolean; voyageFilter: string; locationFilter: string; dateFilter: string; }
): Vehicle[] {
  const { search, statusFilter, pickupFilter, unpaidFilter, voyageFilter, locationFilter, dateFilter } = opts;
  return vehicles.filter((v) => {
    if (v.isTrashed) return false;
    if (statusFilter && v.status !== statusFilter) return false;
    if (pickupFilter && !v.pickupSignature) return false;
    if (unpaidFilter && v.paymentStatus !== "UNPAID") return false;
    if (dateFilter && new Date(v.bookingDate).toISOString().slice(0, 10) !== dateFilter) return false;
    if (locationFilter) {
      const [from, to] = locationFilter.split("|");
      if (v.fromLocation !== from || v.toLocation !== to) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      if (!v.ownerName.toLowerCase().includes(q) && !v.registrationNo.toLowerCase().includes(q) &&
          !v.vehicleType.toLowerCase().includes(q) && !(v.invoiceNo || "").toLowerCase().includes(q) &&
          !v.contactNo.toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

// ─────────────────────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  PENDING:    { label: "Pending",    bg: "bg-yellow-100", text: "text-yellow-700" },
  IN_DOCK:    { label: "In Dock",    bg: "bg-blue-100",   text: "text-blue-700"   },
  IN_TRANSIT: { label: "In Transit", bg: "bg-purple-100", text: "text-purple-700" },
  DELIVERED:  { label: "Delivered",  bg: "bg-green-100",  text: "text-green-700"  },
  CANCELLED:  { label: "Cancelled",  bg: "bg-red-100",    text: "text-red-700"    },
};
const PAYMENT_STATUS_CONFIG = {
  PAID:    { label: "Paid",    bg: "bg-green-100", text: "text-green-700" },
  UNPAID:  { label: "Unpaid",  bg: "bg-red-100",   text: "text-red-700"   },
  PARTIAL: { label: "Partial", bg: "bg-blue-100",  text: "text-blue-700"  },
};
const NEXT_ACTION: Record<Vehicle["status"], { label: string; next: Vehicle["status"]; icon: React.ReactNode; color: string } | null> = {
  PENDING:    { label: "Mark Contacted",  next: "IN_DOCK",    icon: <PhoneCall className="w-3.5 h-3.5" />,   color: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"   },
  IN_DOCK:    { label: "Vehicle Arrived", next: "IN_TRANSIT", icon: <Truck className="w-3.5 h-3.5" />,       color: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"       },
  IN_TRANSIT: { label: "Mark Delivered",  next: "DELIVERED",  icon: <PackageCheck className="w-3.5 h-3.5" />,color: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100" },
  DELIVERED: null, CANCELLED: null,
};

// ─────────────────────────────────────────────────────────────
// SMALL COMPONENTS
// ─────────────────────────────────────────────────────────────

function VehicleIcon({ variant = "default" }: { variant?: "default" | "plus" | "list" }) {
  return (
    <svg width="24" height="24" viewBox="0 0 60 60" fill="none" className="w-6 h-6">
      <path d="M5 45V25C5 23 6 21 8 20L15 15H45L52 20C54 21 55 23 55 25V45" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 45V50H20V45M40 45V50H50V45" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8" y="30" width="12" height="8" rx="2" stroke="currentColor" strokeWidth="2" />
      {variant === "plus" && (<><line x1="46" y1="8" x2="46" y2="24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><line x1="38" y1="16" x2="54" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></>)}
      {variant === "list" && (<path d="M38 12L50 12M38 18L50 18M38 24L46 24" stroke="currentColor" strokeWidth="1.6" />)}
    </svg>
  );
}

function InputField({ label, value, onChange, readonly = false, type = "text", placeholder = "", required = false }: {
  label: string; value: string; onChange?: (v: string) => void;
  readonly?: boolean; type?: string; placeholder?: string; required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-black">{label} {required && <span className="text-red-500">*</span>}</label>
      {readonly
        ? <div className="bg-white border border-[#296341] rounded-[5px] px-3 py-2.5 text-sm text-black min-h-[42px]">{value || "-"}</div>
        : <input type={type} value={value} onChange={(e) => onChange?.(e.target.value)} placeholder={placeholder} className="bg-white border border-[#296341] rounded-[5px] px-3 py-2.5 text-sm text-black outline-none focus:ring-2 focus:ring-[#296341]/30" />}
    </div>
  );
}

function SelectField({ label, value, onChange, options, required = false }: {
  label: string; value: string; onChange?: (v: string) => void;
  options: { value: string; label: string }[]; required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-black">{label} {required && <span className="text-red-500">*</span>}</label>
      <select value={value} onChange={(e) => onChange?.(e.target.value)} className="bg-white border border-[#296341] rounded-[5px] px-3 py-2.5 text-sm text-black outline-none focus:ring-2 focus:ring-[#296341]/30 appearance-none">
        {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
      </select>
    </div>
  );
}

function StatusBadge({ status }: { status: Vehicle["status"] }) {
  const c = STATUS_CONFIG[status] || STATUS_CONFIG.PENDING;
  return <span className={`${c.bg} ${c.text} px-3 py-1 rounded-full text-xs font-medium`}>{c.label}</span>;
}
function PaymentBadge({ status }: { status: Vehicle["paymentStatus"] }) {
  const c = PAYMENT_STATUS_CONFIG[status] || PAYMENT_STATUS_CONFIG.UNPAID;
  return <span className={`${c.bg} ${c.text} px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-tighter flex items-center gap-1`}><CreditCard className="w-2.5 h-2.5" />{c.label}</span>;
}

// ─────────────────────────────────────────────────────────────
// WAITLIST CARD — COLLAPSED
// ─────────────────────────────────────────────────────────────

function WaitlistCardCollapsed({ vehicle, onExpand, isSelected, onToggleSelect, onQuickStatus, onConfirmPickup }: {
  vehicle: Vehicle; onExpand: () => void; isSelected: boolean;
  onToggleSelect: (e: React.MouseEvent) => void;
  onQuickStatus: (id: string, status: Vehicle["status"]) => void;
  onConfirmPickup: (v: Vehicle) => void;
}) {
  const nextAction = NEXT_ACTION[vehicle.status];
  return (
    <div className={`bg-[#e5f7f1] rounded-xl border transition-all ${vehicle._pendingAdd ? "border-amber-300" : "border-[#296341]/5 hover:border-[#296341]/20 hover:shadow-md"}`}>
      <div className="flex items-center gap-3 p-4 sm:p-5 cursor-pointer" onClick={onExpand}>
        <div onClick={(e) => { e.stopPropagation(); onToggleSelect(e); }} className="p-1 hover:bg-white/50 rounded-md transition-colors flex-shrink-0">
          {isSelected ? <CheckSquare className="w-5 h-5 text-[#296341]" /> : <Square className="w-5 h-5 text-[#296341]/40" />}
        </div>
        <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-3">
          <div><p className="text-[10px] font-black text-[#296341]/60 uppercase tracking-tighter">Owner</p><p className="text-sm font-bold text-gray-900 truncate">{vehicle.ownerName}</p></div>
          <div><p className="text-[10px] font-black text-[#296341]/60 uppercase tracking-tighter">Plate</p><p className="text-sm font-bold text-gray-900">{vehicle.registrationNo}</p></div>
          <div className="hidden md:block"><p className="text-[10px] font-black text-[#296341]/60 uppercase tracking-tighter">Type</p><p className="text-sm font-bold text-gray-900">{vehicle.vehicleType}</p></div>
          <div className="flex flex-col items-end gap-1">
            <StatusBadge status={vehicle.status} />
            <PaymentBadge status={vehicle.paymentStatus} />
            {vehicle._pendingAdd    && <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">⏳ Pending sync</span>}
            {vehicle._pendingUpdate && <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">⏳ Update queued</span>}
          </div>
        </div>
        <div className="ml-2 p-1.5 bg-white/40 rounded-lg flex-shrink-0"><ChevronDown className="w-4 h-4 text-[#296341]" /></div>
      </div>
      <div className="border-t border-[#296341]/10 px-4 pb-3 pt-2.5 flex flex-wrap items-center gap-2">
        {vehicle.contactNo && (
          <a href={`tel:${vehicle.contactNo}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5 text-xs font-bold text-[#296341] bg-white border border-[#296341]/20 rounded-full px-3 py-1.5 hover:bg-[#296341] hover:text-white transition-colors">
            <PhoneCall className="w-3.5 h-3.5" /> {vehicle.contactNo}
          </a>
        )}
        {nextAction && !vehicle._pendingAdd && (
          <button onClick={(e) => { e.stopPropagation(); onQuickStatus(vehicle.id, nextAction.next); }} className={`flex items-center gap-1.5 text-xs font-bold border rounded-full px-3 py-1.5 transition-colors ${nextAction.color}`}>
            {nextAction.icon} {nextAction.label}
          </button>
        )}
        {!vehicle._pendingAdd && (
          <button onClick={(e) => { e.stopPropagation(); onConfirmPickup(vehicle); }} className="flex items-center gap-1.5 text-xs font-bold border rounded-full px-3 py-1.5 bg-green-50 text-green-700 border-green-200 hover:bg-green-100 transition-colors ml-auto">
            <PenLine className="w-3.5 h-3.5" />{vehicle.pickupSignature ? "View Pickup" : "Confirm Pickup"}
          </button>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// WAITLIST CARD — EXPANDED
// ─────────────────────────────────────────────────────────────

function WaitlistCardExpanded({ vehicle, locations, onCollapse, onSave, onDelete, onTrash, isSubmitting, isSelected, onToggleSelect, onPayNow }: {
  vehicle: Vehicle; locations: Location[]; onCollapse: () => void;
  onSave: (updated: Partial<Vehicle>) => void; onDelete: () => void; onTrash: () => void;
  isSubmitting: boolean; isSelected: boolean; onToggleSelect: (e: React.MouseEvent) => void; onPayNow: (id: string) => void;
}) {
  const [editData, setEditData] = useState({
    ownerName: vehicle.ownerName, ownerEmail: vehicle.ownerEmail || "",
    contactNo: vehicle.contactNo, registrationNo: vehicle.registrationNo,
    vehicleType: vehicle.vehicleType, fromLocation: vehicle.fromLocation,
    toLocation: vehicle.toLocation, status: vehicle.status,
    paymentStatus: vehicle.paymentStatus || "UNPAID",
    totalAmount: vehicle.totalAmount || 0, notes: vehicle.notes || "",
  });
  const locationOptions = locations.map(l => ({ value: l.code, label: l.name }));
  const statusOptions = Object.entries(STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }));

  return (
    <div className="bg-[#e5f7f1] rounded-2xl p-4 sm:p-6 space-y-6 shadow-inner border border-[#296341]/10">
      <div className="flex items-center justify-between border-b border-[#296341]/10 pb-4">
        <div className="flex items-center gap-3">
          <div onClick={onToggleSelect} className="cursor-pointer hover:bg-white/50 p-1 rounded-md transition-colors">
            {isSelected ? <CheckSquare className="w-6 h-6 text-[#296341]" /> : <Square className="w-6 h-6 text-[#296341]/40" />}
          </div>
          <span className="text-sm font-black text-[#296341] uppercase tracking-widest">Selection Status</span>
        </div>
        <button onClick={onCollapse} className="text-[#296341] hover:bg-white/50 p-2 rounded-full transition-colors"><X className="w-5 h-5" /></button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        <InputField label="Owner Name" value={editData.ownerName} onChange={(v) => setEditData(p => ({ ...p, ownerName: v }))} required />
        <InputField label="Email Address" value={editData.ownerEmail} onChange={(v) => setEditData(p => ({ ...p, ownerEmail: v }))} type="email" />
        <InputField label="Contact Number" value={editData.contactNo} onChange={(v) => setEditData(p => ({ ...p, contactNo: v }))} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        <InputField label="Invoice No." value={`#${vehicle.invoiceNo || vehicle.id.slice(-6)}`} readonly />
        <InputField label="Date Added" value={new Date(vehicle.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })} readonly />
        <InputField label="License Plate" value={editData.registrationNo} onChange={(v) => setEditData(p => ({ ...p, registrationNo: v }))} required />
      </div>

      <div className="pt-2">
        <h3 className="text-base sm:text-lg font-black text-[#296341] flex items-center gap-2"><Car className="w-5 h-5" /> VEHICLE DETAILS</h3>
        <div className="w-24 h-1 bg-[#132540] mt-1 rounded-full" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        <InputField label="Vehicle Type" value={editData.vehicleType} onChange={(v) => setEditData(p => ({ ...p, vehicleType: v }))} required />
        <SelectField label="From Location" value={editData.fromLocation} onChange={(v) => setEditData(p => ({ ...p, fromLocation: v }))} options={locationOptions} required />
        <SelectField label="To Location" value={editData.toLocation} onChange={(v) => setEditData(p => ({ ...p, toLocation: v }))} options={locationOptions} required />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
        <SelectField label="Registry Status" value={editData.status} onChange={(v) => setEditData(p => ({ ...p, status: v as Vehicle["status"] }))} options={statusOptions} />
        <SelectField label="Payment Status" value={editData.paymentStatus} onChange={(v) => setEditData(p => ({ ...p, paymentStatus: v as Vehicle["paymentStatus"] }))} options={Object.entries(PAYMENT_STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
        <InputField label="Total Amount" value={(editData.totalAmount || 0).toString()} onChange={(v) => setEditData(p => ({ ...p, totalAmount: parseFloat(v) || 0 }))} type="number" />
        <div className="flex flex-col gap-1">
          <label className="text-sm font-bold text-gray-700">Additional Notes</label>
          <textarea value={editData.notes} onChange={(e) => setEditData(p => ({ ...p, notes: e.target.value }))} className="bg-white border border-[#296341] rounded-xl px-4 py-3 text-sm text-black outline-none focus:ring-4 focus:ring-[#296341]/10 min-h-[100px] resize-none shadow-sm" placeholder="Enter any additional details here..." />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-[#296341]/10">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={onTrash} disabled={isSubmitting} className="p-3 bg-white hover:bg-red-50 rounded-xl transition-all border border-gray-100 flex items-center justify-center group" title="Move to Trash">
            <Trash2 className="w-5 h-5 text-[#132540] group-hover:text-red-500 transition-colors" />
          </button>
          <button onClick={onDelete} disabled={isSubmitting} className="px-4 py-2.5 bg-white hover:bg-red-50 rounded-xl transition-all border border-gray-100 text-xs font-bold text-red-500 flex items-center gap-2">
            <X className="w-4 h-4" /> Refused
          </button>
          <button onClick={onCollapse} className="flex-1 sm:hidden p-3 bg-white text-[#132540] rounded-xl font-bold border border-gray-200">Close</button>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button onClick={onCollapse} className="hidden sm:block bg-white border border-gray-200 text-[#132540] rounded-xl px-6 py-3 font-bold hover:bg-gray-50 transition-all active:scale-95">Cancel</button>
          <button onClick={() => onSave(editData)} disabled={isSubmitting} className="flex-1 sm:flex-none bg-[#132540] text-white rounded-xl px-8 py-3 font-bold hover:bg-[#1a3254] transition-all shadow-lg active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
            {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />} Save Changes
          </button>
          {vehicle.paymentStatus !== "PAID" && (
            <button onClick={() => onPayNow(vehicle.id)} disabled={isSubmitting} className="flex-1 sm:flex-none bg-[#296341] text-white rounded-xl px-8 py-3 font-bold hover:bg-[#1e4a2e] transition-all shadow-lg active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
              <CreditCard className="w-5 h-5" /> Pay Now
            </button>
          )}
          <button onClick={onCollapse} className="hidden sm:flex p-3 hover:bg-white rounded-xl transition-all"><ChevronUp className="w-6 h-6 text-[#296341]" /></button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PICKUP MODAL
// ─────────────────────────────────────────────────────────────

function PickupModal({ vehicle, onClose, onSave }: {
  vehicle: Vehicle; onClose: () => void;
  onSave: (data: { pickupSignature: string; possessionPhotoUrl?: string }) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSig, setHasSig] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(vehicle.possessionPhotoUrl || null);
  const [isSaving, setIsSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (vehicle.pickupSignature && canvasRef.current) {
      const img = new Image();
      img.onload = () => canvasRef.current?.getContext("2d")?.drawImage(img, 0, 0);
      img.src = vehicle.pickupSignature;
      setHasSig(true);
    }
  }, [vehicle.pickupSignature]);

  const getPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const sx = canvasRef.current!.width / rect.width, sy = canvasRef.current!.height / rect.height;
    if ("touches" in e) return { x: (e.touches[0].clientX - rect.left) * sx, y: (e.touches[0].clientY - rect.top) * sy };
    return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
  };
  const startDraw = (e: any) => { e.preventDefault(); setIsDrawing(true); setHasSig(true); const ctx = canvasRef.current?.getContext("2d"); if (ctx) { const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); } };
  const draw = (e: any) => { e.preventDefault(); if (!isDrawing) return; const ctx = canvasRef.current?.getContext("2d"); if (ctx) { const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.strokeStyle = "#132540"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.stroke(); } };
  const endDraw = () => setIsDrawing(false);
  const clearSig = () => { const ctx = canvasRef.current?.getContext("2d"); if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height); setHasSig(false); };
  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file) return; const r = new FileReader(); r.onload = (ev) => setPhotoPreview(ev.target?.result as string); r.readAsDataURL(file); };
  const handleSave = async () => {
    if (!hasSig) { toast.error("Please get the customer signature first"); return; }
    setIsSaving(true);
    try {
      const sig = canvasRef.current?.toDataURL("image/png") || "";
      await onSave({ pickupSignature: sig, possessionPhotoUrl: photoPreview || undefined });
    } catch {
      toast.error("Failed to save pickup — please try again");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div><h2 className="text-lg font-black text-[#132540]">Confirm Pickup</h2><p className="text-xs text-gray-500">{vehicle.registrationNo} — {vehicle.ownerName}</p></div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full"><X className="w-5 h-5" /></button>
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5"><PenLine className="w-4 h-4" /> Customer Signature</label>
            {hasSig && <button onClick={clearSig} className="text-xs text-red-500 hover:underline">Clear</button>}
          </div>
          <canvas ref={canvasRef} width={480} height={160} className="w-full border-2 border-dashed border-[#296341]/40 rounded-xl bg-gray-50 touch-none cursor-crosshair"
            onMouseDown={startDraw} onMouseMove={draw} onMouseUp={endDraw} onMouseLeave={endDraw}
            onTouchStart={startDraw} onTouchMove={draw} onTouchEnd={endDraw} />
          {!hasSig && <p className="text-xs text-gray-400 text-center mt-1">Sign above</p>}
        </div>
        <div>
          <label className="text-sm font-bold text-gray-700 flex items-center gap-1.5 mb-2"><Camera className="w-4 h-4" /> Possession Photo <span className="text-gray-400 font-normal">(optional)</span></label>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhoto} />
          {photoPreview
            ? <div className="relative"><img src={photoPreview} alt="possession" className="w-full h-40 object-cover rounded-xl border border-gray-200" /><button onClick={() => setPhotoPreview(null)} className="absolute top-2 right-2 bg-white/80 rounded-full p-1 hover:bg-white"><X className="w-4 h-4" /></button></div>
            : <button onClick={() => fileRef.current?.click()} className="w-full h-24 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center justify-center gap-2 text-gray-400 hover:border-[#296341]/40 hover:text-[#296341] transition-colors"><ImagePlus className="w-6 h-6" /><span className="text-xs font-bold">Tap to take / upload photo</span></button>}
        </div>
        <div className="flex gap-3 pt-2">
          <button onClick={onClose} className="flex-1 bg-gray-100 text-gray-700 rounded-xl py-3 font-bold hover:bg-gray-200 transition-colors">Cancel</button>
          <button onClick={handleSave} disabled={isSaving || !hasSig} className="flex-1 bg-[#296341] text-white rounded-xl py-3 font-bold hover:bg-[#1e4a2e] transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Confirm Pickup
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────

export default function VehicleWaitlistPage() {
  const { isOpen: sidebarOpen } = useSidebar();
  const { apiFetch, user, isLoading: authLoading } = useAuth();

  const [isOffline, setIsOffline]           = useState(false);
  const [fromCache, setFromCache]           = useState(false);
  const [activeView, setActiveView]         = useState<"add" | "list">("list");
  const [isLoading, setIsLoading]           = useState(true);
  const [isSubmitting, setIsSubmitting]     = useState(false);

  const [vehicles, setVehicles]             = useState<Vehicle[]>([]);
  const [allCached, setAllCached]           = useState<Vehicle[]>([]);
  const [pagination, setPagination]         = useState<Pagination | null>(null);
  const [locations, setLocations]           = useState<Location[]>([]);
  const [expandedId, setExpandedId]         = useState<string | null>(null);
  const [selectedIds, setSelectedIds]       = useState<string[]>([]);
  const [statusCounts, setStatusCounts]     = useState<Record<string, number>>({});
  const [pickupCount, setPickupCount]       = useState(0);
  const [filterVoyages, setFilterVoyages]   = useState<{ id: string; voyageNo: number; date: string; shipName: string }[]>([]);
  const [filterLocations, setFilterLocations] = useState<{ fromLocation: string; toLocation: string }[]>([]);

  const [searchQuery, setSearchQuery]       = useState("");
  const [statusFilter, setStatusFilter]     = useState("");
  const [pickupFilter, setPickupFilter]     = useState(false);
  const [unpaidFilter, setUnpaidFilter]     = useState(false);
  const [voyageFilter, setVoyageFilter]     = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [dateFilter, setDateFilter]         = useState("");

  const [upcomingVoyages, setUpcomingVoyages]   = useState<Voyage[]>([]);
  const [isLoadingVoyages, setIsLoadingVoyages] = useState(false);
  const [selectedVoyageId, setSelectedVoyageId] = useState("");
  const [pickupVehicle, setPickupVehicle]       = useState<Vehicle | null>(null);

  const [newVehicle, setNewVehicle] = useState({
    ownerName: "", ownerEmail: "", contactNo: "", registrationNo: "",
    vehicleType: "", fromLocation: "", toLocation: "",
    bookingDate: new Date().toISOString().split("T")[0],
    paymentStatus: "UNPAID" as Vehicle["paymentStatus"], totalAmount: 0, notes: "",
  });

  // ── Online / offline ─────────────────────────────────────────
  useEffect(() => {
    const up = () => setIsOffline(false), down = () => setIsOffline(true);
    setIsOffline(!navigator.onLine);
    window.addEventListener("online", up); window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);

  // ── Re-filter when cache mode + filters change ───────────────
  useEffect(() => {
    if (!fromCache) return;
    const filtered = filterLocally(allCached, { search: searchQuery, statusFilter, pickupFilter, unpaidFilter, voyageFilter, locationFilter, dateFilter });
    setVehicles(filtered);
    const counts: Record<string, number> = {};
    allCached.filter(v => !v.isTrashed).forEach(v => { counts[v.status] = (counts[v.status] || 0) + 1; });
    setStatusCounts(counts);
    setPickupCount(allCached.filter(v => !v.isTrashed && !!v.pickupSignature).length);
    setPagination({ page: 1, limit: filtered.length, total: filtered.length, totalPages: 1 });
  }, [fromCache, allCached, searchQuery, statusFilter, pickupFilter, unpaidFilter, voyageFilter, locationFilter, dateFilter]);

  // ── Fetch vehicles ────────────────────────────────────────────
  const fetchVehicles = useCallback(async (page = 1, search = searchQuery) => {
    setIsLoading(true);
    try {
      if (!navigator.onLine) {
        const cached = await loadVehicleCache();
        if (cached) {
          setAllCached(cached.vehicles);
          setFilterVoyages(cached.filterVoyages);
          setFilterLocations(cached.filterLocations);
          setFromCache(true);
        } else {
          setVehicles([]);
          toast.error("No offline data available — please load this page while online first");
        }
        return;
      }

      setFromCache(false);
      const p = new URLSearchParams({ page: String(page), limit: "20" });
      if (search)         p.set("search",   search);
      if (statusFilter)   p.set("status",   statusFilter);
      if (pickupFilter)   p.set("pickup",   "true");
      if (unpaidFilter)   p.set("payment",  "UNPAID");
      if (voyageFilter)   p.set("voyageId", voyageFilter);
      if (locationFilter) { const [f, t] = locationFilter.split("|"); if (f) p.set("from", f); if (t) p.set("to", t); }
      if (dateFilter)     p.set("date", dateFilter);

      const res = await apiFetch(`/api/vehicles?${p}`);
      if (res.ok) {
        const data = await res.json();
        setVehicles(data.vehicles || []);
        setPagination(data.pagination);
        setStatusCounts(data.statusCounts || {});
        setPickupCount(data.pickupCount || 0);
        if (data.voyages?.length)   setFilterVoyages(data.voyages);
        if (data.locations?.length) setFilterLocations(data.locations);

        // Cache full unfiltered list for offline use
        try {
          const fullRes = await apiFetch("/api/vehicles?page=1&limit=500");
          if (fullRes.ok) {
            const full = await fullRes.json();
            const locs: { fromLocation: string; toLocation: string }[] = [];
            const seen = new Set<string>();
            (full.vehicles || []).forEach((v: Vehicle) => {
              const k = `${v.fromLocation}|${v.toLocation}`;
              if (!seen.has(k)) { seen.add(k); locs.push({ fromLocation: v.fromLocation, toLocation: v.toLocation }); }
            });
            await saveVehicleCache({ vehicles: full.vehicles || [], filterVoyages: full.voyages || [], filterLocations: locs, cachedAt: Date.now() });
            setAllCached(full.vehicles || []);
          }
        } catch { /* non-fatal */ }
      } else {
        toast.error("Failed to load vehicles");
      }
    } catch { toast.error("Failed to load vehicles"); }
    finally { setIsLoading(false); }
  }, [apiFetch, searchQuery, statusFilter, pickupFilter, unpaidFilter, voyageFilter, locationFilter, dateFilter]);

  // Fetch locations for add form
  const fetchLocations = useCallback(async () => {
    try {
      if (!navigator.onLine) {
        const cached = await cacheGet<{ data: { id: string; code: string; name: string }[]; cachedAt: number }>("locations");
        const locs = cached?.data;
        if (locs && locs.length > 0) {
          setLocations(locs);
          setNewVehicle(prev => ({
            ...prev,
            fromLocation: prev.fromLocation || locs[0].code,
            toLocation: prev.toLocation || (locs[1]?.code || locs[0].code),
          }));
          return;
        }
        // Fallback: pull locations from vehicle cache
        const vehicleCache = await loadVehicleCache();
        if (vehicleCache?.filterLocations?.length) {
          const synthetic = vehicleCache.filterLocations.map((l, i) => ({ id: String(i), code: l.fromLocation, name: l.fromLocation }));
          const toSynthetic = vehicleCache.filterLocations.map((l, i) => ({ id: String(i), code: l.toLocation, name: l.toLocation }));
          const all = [...new Map([...synthetic, ...toSynthetic].map(l => [l.code, l])).values()];
          if (all.length > 0) {
            setLocations(all);
            setNewVehicle(prev => ({
              ...prev,
              fromLocation: prev.fromLocation || all[0].code,
              toLocation: prev.toLocation || (all[1]?.code || all[0].code),
            }));
          }
        }
        return;
      }
      const res = await apiFetch("/api/locations");
      if (res.ok) {
        const data = await res.json();
        setLocations(data.locations || []);
        if (data.locations?.length > 0) {
          setNewVehicle(prev => ({ ...prev, fromLocation: data.locations[0].code, toLocation: data.locations[1]?.code || data.locations[0].code }));
        }
      }
    } catch { /* ignore */ }
  }, [apiFetch]);

  // Fetch upcoming voyages for add form
  const fetchUpcomingVoyages = useCallback(async () => {
    setIsLoadingVoyages(true);
    try {
      if (!navigator.onLine) {
        const cached = await cacheGet<{ data: CachedVoyage[]; cachedAt: number }>("voyages");
        if (cached?.data) {
          setUpcomingVoyages(cached.data.map(v => ({ id: v.id, voyageNo: v.voyageNo, date: v.date, shipName: v.shipName, ship: { name: v.shipName }, stops: v.stops.map(s => ({ id: s.location.id, location: s.location, stopOrder: s.stopOrder })) })));
        }
        return;
      }
      const res = await apiFetch("/api/voyages?upcoming=true&limit=50");
      if (res.ok) { const data = await res.json(); setUpcomingVoyages(data.voyages || []); }
    } catch { /* ignore */ }
    finally { setIsLoadingVoyages(false); }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading || activeView !== "list") return;
    const t = setTimeout(() => fetchVehicles(1, searchQuery), 400);
    return () => clearTimeout(t);
  }, [searchQuery, statusFilter, pickupFilter, unpaidFilter, voyageFilter, locationFilter, dateFilter, activeView, authLoading]);

  useEffect(() => { if (!authLoading) { fetchLocations(); fetchUpcomingVoyages(); } }, [authLoading]);
  useEffect(() => { if (!isOffline && activeView === "list") fetchVehicles(1, searchQuery); }, [isOffline]); // eslint-disable-line

  useEffect(() => {
    if (user) setNewVehicle(prev => ({ ...prev, ownerName: `${user.firstName || ""} ${user.lastName || ""}`.trim(), ownerEmail: user.email || "", contactNo: user.mobileNumber || "" }));
  }, [user]);

  // ── Voyage helpers ────────────────────────────────────────────
  const getVoyageLocs = (voyage: Voyage): Location[] => {
    const locs: Location[] = [];
    if (voyage.from) locs.push(voyage.from);
    voyage.stops?.sort((a, b) => (a.stopOrder || a.order || 0) - (b.stopOrder || b.order || 0)).forEach(s => { if (!locs.find(l => l.id === s.location.id)) locs.push(s.location); });
    if (voyage.to && !locs.find(l => l.id === voyage.to?.id)) locs.push(voyage.to);
    return locs;
  };

  const handleVoyageSelect = (id: string) => {
    setSelectedVoyageId(id);
    if (!id) { if (locations.length) setNewVehicle(p => ({ ...p, fromLocation: locations[0].code, toLocation: locations[1]?.code || locations[0].code })); return; }
    const v = upcomingVoyages.find(v => v.id === id);
    if (v) {
      const d = v.date || v.departureDate;
      if (d) { try { setNewVehicle(p => ({ ...p, bookingDate: new Date(d).toISOString().split("T")[0] })); } catch {} }
      const locs = getVoyageLocs(v);
      if (locs.length >= 2) setNewVehicle(p => ({ ...p, fromLocation: locs[0].code, toLocation: locs[locs.length - 1].code }));
      else if (locs.length === 1) setNewVehicle(p => ({ ...p, fromLocation: locs[0].code }));
    }
  };
  const selectedVoyage = upcomingVoyages.find(v => v.id === selectedVoyageId);

  // ── Mutations ─────────────────────────────────────────────────
  const queuePatch = async (id: string, updates: Partial<Vehicle>, label: string) => {
    const token = localStorage.getItem("token") ?? "";
    await queueAdd({ id: generateLocalId(), timestamp: Date.now(), status: "PENDING", url: `/api/vehicles/${id}`, method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(updates), displayLabel: label });
    const cached = await loadVehicleCache();
    if (cached) { cached.vehicles = cached.vehicles.map(v => v.id === id ? { ...v, ...updates, _pendingUpdate: true } : v); await saveVehicleCache(cached); setAllCached(cached.vehicles); }
  };

  const handleAddVehicle = async () => {
    const errors: string[] = [];
    if (!newVehicle.ownerName.trim()) errors.push("Owner name is required");
    if (!newVehicle.registrationNo.trim()) errors.push("License plate is required");
    if (!newVehicle.vehicleType.trim()) errors.push("Vehicle type is required");
    if (!newVehicle.bookingDate) errors.push("Booking date is required");
    if (locations.length > 0) {
      if (!newVehicle.fromLocation) errors.push("From location is required");
      if (!newVehicle.toLocation) errors.push("To location is required");
      if (newVehicle.fromLocation && newVehicle.toLocation && newVehicle.fromLocation === newVehicle.toLocation) errors.push("From and To cannot be the same");
    }
    if (errors.length) { errors.forEach(e => toast.error(e)); return; }

    setIsSubmitting(true);
    const resetForm = () => setNewVehicle({ ownerName: user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() : "", ownerEmail: user?.email || "", contactNo: user?.mobileNumber || "", registrationNo: "", vehicleType: "", fromLocation: locations[0]?.code || "", toLocation: locations[1]?.code || locations[0]?.code || "", bookingDate: new Date().toISOString().split("T")[0], paymentStatus: "UNPAID", totalAmount: 0, notes: "" });

    if (!navigator.onLine) {
      try {
        const token = localStorage.getItem("token") ?? "";
        const localId = generateLocalId();
        const optimistic: Vehicle = { id: localId, ...newVehicle, status: "PENDING", createdAt: new Date().toISOString(), _pendingAdd: true };
        await queueAdd({ id: localId, timestamp: Date.now(), status: "PENDING", url: "/api/vehicles", method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(newVehicle), displayLabel: `Add vehicle: ${newVehicle.registrationNo} — ${newVehicle.ownerName}` });
        const cached = await loadVehicleCache();
        if (cached) { cached.vehicles.unshift(optimistic); await saveVehicleCache(cached); setAllCached(cached.vehicles); }
        else setVehicles(prev => [optimistic, ...prev]);
        toast.success("Queued — will sync when online", { icon: "📴" });
        resetForm(); setSelectedVoyageId(""); setActiveView("list");
      } catch { toast.error("Failed to queue vehicle"); }
      finally { setIsSubmitting(false); }
      return;
    }

    try {
      const res = await apiFetch("/api/vehicles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newVehicle) });
      if (res.ok) { toast.success("Vehicle added to waitlist"); resetForm(); setSelectedVoyageId(""); fetchVehicles(); setActiveView("list"); }
      else { const d = await res.json(); toast.error(d.error || "Failed to add vehicle"); }
    } catch { toast.error("Failed to add vehicle"); }
    finally { setIsSubmitting(false); }
  };

  const handleUpdateVehicle = async (id: string, updates: Partial<Vehicle>) => {
    setIsSubmitting(true);
    if (!navigator.onLine) {
      try { await queuePatch(id, updates, `Update vehicle: ${id.slice(-6)}`); setExpandedId(null); toast.success("Update queued — will sync when online", { icon: "📴" }); }
      catch { toast.error("Failed to queue update"); }
      finally { setIsSubmitting(false); }
      return;
    }
    try {
      const res = await apiFetch(`/api/vehicles/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(updates) });
      if (res.ok) { toast.success("Vehicle updated"); setExpandedId(null); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed to update vehicle"); }
    } catch { toast.error("Failed to update vehicle"); }
    finally { setIsSubmitting(false); }
  };

  const handleDeleteVehicle = async (id: string) => {
    if (!confirm("Remove this vehicle from the waitlist?")) return;
    setIsSubmitting(true);
    try {
      const res = await apiFetch(`/api/vehicles/${id}`, { method: "DELETE" });
      if (res.ok) { toast.success("Vehicle removed"); setExpandedId(null); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed to remove vehicle"); }
    } finally { setIsSubmitting(false); }
  };

  const handleTrashVehicle = async (id: string) => {
    if (!confirm("Move this vehicle to trash?")) return;
    await handleUpdateVehicle(id, { isTrashed: true, trashedAt: new Date().toISOString() } as any);
  };

  const handleQuickStatus = async (id: string, status: Vehicle["status"]) => {
    if (!navigator.onLine) {
      try { await queuePatch(id, { status }, `Status → ${STATUS_CONFIG[status].label}`); toast.success("Status queued", { icon: "📴" }); }
      catch { toast.error("Failed"); }
      return;
    }
    try {
      const res = await apiFetch(`/api/vehicles/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
      if (res.ok) { toast.success(`Status → ${STATUS_CONFIG[status].label}`); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed"); }
    } catch { toast.error("Failed"); }
  };

  const handlePickupSave = async (data: { pickupSignature: string; possessionPhotoUrl?: string }) => {
    if (!pickupVehicle) return;
    const updates = { pickupSignature: data.pickupSignature, possessionPhotoUrl: data.possessionPhotoUrl, pickedUpAt: new Date().toISOString(), status: "DELIVERED" as Vehicle["status"] };
    // Use offline queue when offline OR when apiFetch throws a network error
    if (!navigator.onLine) {
      await queuePatch(pickupVehicle.id, updates, `Pickup: ${pickupVehicle.registrationNo}`);
      setPickupVehicle(null);
      toast.success("Pickup queued — will sync when online", { icon: "📴" });
      return;
    }
    try {
      const res = await apiFetch(`/api/vehicles/${pickupVehicle.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(updates) });
      if (res.ok) { toast.success("Pickup confirmed!"); setPickupVehicle(null); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed to save pickup"); }
    } catch (err: any) {
      // Network error (truly offline but navigator.onLine lied) — fall back to queue
      if (err?.message?.includes("offline") || err instanceof TypeError) {
        await queuePatch(pickupVehicle.id, updates, `Pickup: ${pickupVehicle.registrationNo}`);
        setPickupVehicle(null);
        toast.success("Pickup queued — will sync when online", { icon: "📴" });
      } else {
        toast.error("Failed to save pickup");
        throw err; // re-throw so PickupModal finally block resets isSaving
      }
    }
  };

  const handleBulkStatusUpdate = async (status: Vehicle["status"]) => {
    if (!selectedIds.length) return;
    setIsSubmitting(true);
    try {
      const res = await apiFetch("/api/vehicles/bulk", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selectedIds, status }) });
      if (res.ok) { const d = await res.json(); toast.success(`Updated ${d.count || selectedIds.length} vehicles`); setSelectedIds([]); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed"); }
    } catch { toast.error("Failed"); }
    finally { setIsSubmitting(false); }
  };

  const handleBulkPaymentUpdate = async (paymentStatus: Vehicle["paymentStatus"]) => {
    if (!selectedIds.length) return;
    setIsSubmitting(true);
    try {
      const res = await apiFetch("/api/vehicles/bulk", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selectedIds, paymentStatus }) });
      if (res.ok) { const d = await res.json(); toast.success(`Updated ${d.count || selectedIds.length} vehicles`); setSelectedIds([]); fetchVehicles(pagination?.page || 1); }
      else { const d = await res.json(); toast.error(d.error || "Failed"); }
    } catch { toast.error("Failed"); }
    finally { setIsSubmitting(false); }
  };

  const handleStripePayment = async (vehicleId: string) => {
    setIsSubmitting(true);
    try {
      const res = await apiFetch("/api/stripe/checkout-vehicle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vehicleId }) });
      const data = await res.json();
      if (res.ok && data.url) window.location.href = data.url;
      else toast.error(data.error || "Failed to initiate payment");
    } catch { toast.error("Failed to initiate payment"); }
    finally { setIsSubmitting(false); }
  };

  const toggleSelectAll = () => {
    const ids = vehicles.map(v => v.id);
    const all = ids.every(id => selectedIds.includes(id));
    if (all) setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
    else setSelectedIds(prev => { const s = [...prev]; ids.forEach(id => { if (!s.includes(id)) s.push(id); }); return s; });
  };
  const toggleSelect = (id: string) => setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  const clearFilters = () => { setSearchQuery(""); setStatusFilter(""); setPickupFilter(false); setUnpaidFilter(false); setVoyageFilter(""); setLocationFilter(""); setDateFilter(""); };

  const hasActiveFilters = !!(searchQuery || statusFilter || pickupFilter || unpaidFilter || voyageFilter || locationFilter || dateFilter);
  const totalAll = Object.values(statusCounts).reduce((s, n) => s + (n as number), 0);
  const locationOptions = locations.map(l => ({ value: l.code, label: l.name }));

  return (
    <div className="min-h-screen bg-white">
      {pickupVehicle && <PickupModal vehicle={pickupVehicle} onClose={() => setPickupVehicle(null)} onSave={handlePickupSave} />}

      <DashboardBanner imageSrc={image2.src} alt="Vehicle" objectFit="contain" className="bg-white/50 mb-0" />

      {/* Action Buttons */}
      <div className="px-4 sm:px-6 flex flex-col sm:flex-row gap-3 sm:gap-4 mb-6 sm:mb-8 max-w-[1200px] mx-auto mt-4 sm:mt-6">
        <button onClick={() => setActiveView("add")} className={`flex-1 rounded-xl py-3 sm:py-4 flex items-center justify-center gap-3 text-base sm:text-lg font-bold tracking-wide transition-all active:scale-[0.98] ${activeView === "add" ? "bg-[#296341] text-white shadow-lg shadow-[#296341]/20" : "bg-[#e5f7f1] text-[#296341] border-2 border-[#296341] hover:bg-[#d1f0e5]"}`}>
          <VehicleIcon variant="plus" /><span className="uppercase">Add Vehicle</span>
        </button>
        <button onClick={() => setActiveView("list")} className={`flex-1 rounded-xl py-3 sm:py-4 flex items-center justify-center gap-3 text-base sm:text-lg font-bold tracking-wide transition-all active:scale-[0.98] ${activeView === "list" ? "bg-[#296341] text-white shadow-lg shadow-[#296341]/20" : "bg-[#e5f7f1] text-[#296341] border-2 border-[#296341] hover:bg-[#d1f0e5]"}`}>
          <VehicleIcon variant="list" /><span className="uppercase">Vehicle Waitlist</span>
          {vehicles.length > 0 && <span className="ml-1 sm:ml-2 bg-white text-[#296341] rounded-full min-w-[24px] sm:min-w-[32px] h-6 sm:h-8 px-1 flex items-center justify-center text-xs sm:text-sm font-black shadow-sm">{vehicles.length}</span>}
        </button>
      </div>

      {/* ── ADD VEHICLE ── */}
      {activeView === "add" && (
        <section className="px-6 mb-8 max-w-[1200px] mx-auto">
          <div className="flex items-center gap-2 mb-2"><VehicleIcon variant="plus" /><h2 className="text-xl font-medium text-black">ADD VEHICLE TO WAITLIST</h2></div>
          <div className="w-48 h-1 bg-[#132540] rounded-full mb-4" />

          {isOffline && (
            <div className="flex items-center gap-2 mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-[13px] font-bold">
              <WifiOff className="w-4 h-4" />
              <span>Offline — vehicle will be queued and synced when back online.</span>
              {locations.length === 0 && (
                <span className="font-normal text-amber-600 ml-1">Type locations manually — dropdowns unavailable offline.</span>
              )}
            </div>
          )}

          {/* Voyage picker */}
          <div className="bg-[#e5f7f1] rounded-[10px] p-6 mb-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-[#296341] uppercase tracking-wider">Linked Voyage (Optional)</label>
              <div className="relative group">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-[#296341]"><Ship className="w-5 h-5" /></div>
                <VoyageSelect voyages={upcomingVoyages} value={selectedVoyageId} onChange={handleVoyageSelect} loading={isLoadingVoyages} placeholder="-- No Voyage Selected --" className="w-full bg-white border-2 border-[#296341] rounded-xl pl-12 pr-4 py-3 text-lg font-bold text-gray-800" />
                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"><ChevronDown className="w-5 h-5" /></div>
              </div>
              {selectedVoyage && (
                <div className="mt-4 bg-white/60 rounded-xl p-4 border border-[#296341]/20">
                  <div className="flex flex-wrap items-center gap-6">
                    <div className="flex items-center gap-2"><Anchor className="w-4 h-4 text-[#296341]" /><span className="text-sm font-bold text-gray-900">{selectedVoyage.ship?.name || selectedVoyage.shipName || "Ship"}</span></div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-black text-[#296341] bg-[#eef6f2] px-3 py-1 rounded-full uppercase">{selectedVoyage.from?.name || selectedVoyage.from?.code}</span>
                      <ArrowRight className="w-4 h-4 text-gray-400" />
                      <span className="text-sm font-black text-[#296341] bg-[#eef6f2] px-3 py-1 rounded-full uppercase">{selectedVoyage.to?.name || selectedVoyage.to?.code}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-[#e5f7f1] rounded-[10px] p-4 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <InputField label="Owner Name" value={newVehicle.ownerName} onChange={(v) => setNewVehicle(p => ({ ...p, ownerName: v }))} placeholder="Enter owner name" required />
              <InputField label="Email" value={newVehicle.ownerEmail} onChange={(v) => setNewVehicle(p => ({ ...p, ownerEmail: v }))} type="email" placeholder="Enter email" />
              <InputField label="Contact" value={newVehicle.contactNo} onChange={(v) => setNewVehicle(p => ({ ...p, contactNo: v }))} placeholder="+1 1234 5678" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <InputField label="License Plate" value={newVehicle.registrationNo} onChange={(v) => setNewVehicle(p => ({ ...p, registrationNo: v }))} placeholder="BD 1234" required />
              <InputField label="Booking Date" value={newVehicle.bookingDate} onChange={(v) => setNewVehicle(p => ({ ...p, bookingDate: v }))} type="date" required />
              <InputField label="Vehicle Type" value={newVehicle.vehicleType} onChange={(v) => setNewVehicle(p => ({ ...p, vehicleType: v }))} placeholder="Honda Creta" required />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {locations.length > 0 ? (
                <>
                  <SelectField label="From" value={newVehicle.fromLocation} onChange={(v) => setNewVehicle(p => ({ ...p, fromLocation: v }))} options={locationOptions} required />
                  <SelectField label="To" value={newVehicle.toLocation} onChange={(v) => setNewVehicle(p => ({ ...p, toLocation: v }))} options={locationOptions} required />
                </>
              ) : (
                <>
                  <InputField label="From Location" value={newVehicle.fromLocation} onChange={(v) => setNewVehicle(p => ({ ...p, fromLocation: v }))} placeholder="e.g. Nassau" />
                  <InputField label="To Location" value={newVehicle.toLocation} onChange={(v) => setNewVehicle(p => ({ ...p, toLocation: v }))} placeholder="e.g. Freeport" />
                </>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SelectField label="Payment Status" value={newVehicle.paymentStatus} onChange={(v) => setNewVehicle(p => ({ ...p, paymentStatus: v as Vehicle["paymentStatus"] }))} options={Object.entries(PAYMENT_STATUS_CONFIG).map(([k, v]) => ({ value: k, label: v.label }))} />
              <InputField label="Total Amount" value={newVehicle.totalAmount.toString()} onChange={(v) => setNewVehicle(p => ({ ...p, totalAmount: parseFloat(v) || 0 }))} type="number" placeholder="0.00" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-black">Details / Notes</label>
              <textarea value={newVehicle.notes} onChange={(e) => setNewVehicle(p => ({ ...p, notes: e.target.value }))} className="bg-white border border-[#296341] rounded-[5px] px-3 py-2.5 min-h-[80px] text-sm text-black outline-none focus:ring-2 focus:ring-[#296341]/30 resize-none" placeholder="Any additional details..." />
            </div>
            <div className="flex justify-center pt-2">
              <button onClick={handleAddVehicle} disabled={isSubmitting} className="bg-[#132540] text-white rounded-[10px] px-12 py-3 text-lg font-medium hover:bg-[#1a3254] transition-colors disabled:opacity-50 flex items-center gap-2">
                {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" />}
                {isOffline ? "Queue for Sync" : "Add to Waitlist"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ── WAITLIST ── */}
      {activeView === "list" && (
        <section className="px-6 mb-8 max-w-[1200px] mx-auto">

          {/* Offline banner */}
          {isOffline && (
            <div className="flex items-center gap-2 mb-4 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-700 text-[13px] font-bold">
              <WifiOff className="w-4 h-4" /><span>Offline — showing cached data.</span>
              <span className="font-normal text-amber-600 ml-1">{fromCache ? "Status changes will sync when back online." : "No cached data yet — visit this page while online first."}</span>
            </div>
          )}

          {/* Status tabs */}
          <div className="flex flex-wrap gap-2 mb-4">
            <button onClick={() => { setStatusFilter(""); setPickupFilter(false); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${!statusFilter && !pickupFilter ? "bg-[#132540] text-white border-[#132540]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"}`}>
              All <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${!statusFilter && !pickupFilter ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"}`}>{totalAll}</span>
            </button>
            {([ { key: "PENDING", label: "Pending", dot: "bg-amber-500" }, { key: "IN_DOCK", label: "In dock", dot: "bg-blue-600" }, { key: "IN_TRANSIT", label: "In transit", dot: "bg-purple-600" }, { key: "DELIVERED", label: "Delivered", dot: "bg-green-600" }, { key: "CANCELLED", label: "Cancelled", dot: "bg-red-500" } ] as const).map(({ key, label, dot }) => (
              <button key={key} onClick={() => { setStatusFilter(statusFilter === key ? "" : key); setPickupFilter(false); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${statusFilter === key && !pickupFilter ? "bg-[#132540] text-white border-[#132540]" : "bg-white text-gray-600 border-gray-200 hover:border-gray-300"}`}>
                <span className={`w-2 h-2 rounded-full ${dot}`} />{label}
                {statusCounts[key] !== undefined && <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${statusFilter === key && !pickupFilter ? "bg-white/20 text-white" : "bg-gray-100 text-gray-500"}`}>{statusCounts[key]}</span>}
              </button>
            ))}
            <button onClick={() => { setPickupFilter(!pickupFilter); setStatusFilter(""); }} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${pickupFilter ? "bg-cyan-600 text-white border-cyan-600" : "bg-cyan-50 text-cyan-700 border-cyan-200 hover:bg-cyan-100"}`}>
              <PenLine className="w-3 h-3" /> Pickup confirmed
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${pickupFilter ? "bg-white/20 text-white" : "bg-cyan-100 text-cyan-700"}`}>{pickupCount}</span>
            </button>
          </div>

          {/* Secondary filters */}
          <div className="flex flex-wrap gap-2 mb-4 items-center">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input type="text" placeholder="Owner, plate, invoice..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-8 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:border-[#296341] focus:ring-2 focus:ring-[#296341]/10" />
              {searchQuery && <button onClick={() => setSearchQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500"><X className="w-3.5 h-3.5" /></button>}
            </div>
            {filterVoyages.length > 0 && (
              <select value={voyageFilter} onChange={(e) => setVoyageFilter(e.target.value)} className="py-2 pl-3 pr-7 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:border-[#296341] appearance-none min-w-[140px]">
                <option value="">All voyages</option>
                {filterVoyages.map(v => <option key={v.id} value={v.id}>#{v.voyageNo} — {new Date(v.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</option>)}
              </select>
            )}
            {filterLocations.length > 0 && (
              <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} className="py-2 pl-3 pr-7 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:border-[#296341] appearance-none min-w-[130px]">
                <option value="">All locations</option>
                {filterLocations.map((l, i) => <option key={i} value={`${l.fromLocation}|${l.toLocation}`}>{l.fromLocation} → {l.toLocation}</option>)}
              </select>
            )}
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="py-2 px-3 bg-white border border-gray-200 rounded-xl text-xs outline-none focus:border-[#296341]" title="Filter by booking date" />
            <button onClick={() => setUnpaidFilter(!unpaidFilter)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${unpaidFilter ? "bg-red-500 text-white border-red-500" : "bg-red-50 text-red-600 border-red-200 hover:bg-red-100"}`}>
              <CreditCard className="w-3.5 h-3.5" /> Unpaid only
            </button>
            {hasActiveFilters && <button onClick={clearFilters} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 transition-colors"><X className="w-3.5 h-3.5" /> Clear</button>}
            {vehicles.length > 0 && (
              <button onClick={toggleSelectAll} className="ml-auto flex items-center gap-1.5 px-3 py-2 bg-[#e5f7f1] text-[#296341] rounded-xl font-bold text-xs hover:bg-[#d1f0e5] transition-colors border border-[#296341]/20">
                {selectedIds.length === vehicles.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                {selectedIds.length === vehicles.length ? "Deselect all" : "Select all"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 mb-4">
            <p className="text-xs text-gray-400 font-medium">{pagination?.total ?? vehicles.length} vehicle{(pagination?.total ?? vehicles.length) !== 1 ? "s" : ""}{hasActiveFilters && " — filtered"}{fromCache && " (cached)"}</p>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-10 h-10 animate-spin text-[#296341]" /></div>
          ) : vehicles.length === 0 ? (
            <div className="text-center py-20 bg-[#e5f7f1] rounded-[10px]">
              <Car className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-xl text-gray-500">{isOffline && !fromCache ? "No cached data — go online first" : "No vehicles in waitlist"}</p>
              {!isOffline && <button onClick={() => setActiveView("add")} className="mt-4 bg-[#296341] text-white px-6 py-2 rounded-lg hover:bg-[#1e4a2e] transition-colors">Add First Vehicle</button>}
            </div>
          ) : (
            <div className="space-y-4">
              {vehicles.map((vehicle) =>
                expandedId === vehicle.id ? (
                  <WaitlistCardExpanded key={vehicle.id} vehicle={vehicle} locations={locations}
                    onCollapse={() => setExpandedId(null)}
                    onSave={(updates) => handleUpdateVehicle(vehicle.id, updates)}
                    onDelete={() => handleDeleteVehicle(vehicle.id)}
                    onTrash={() => handleTrashVehicle(vehicle.id)}
                    isSubmitting={isSubmitting}
                    isSelected={selectedIds.includes(vehicle.id)}
                    onToggleSelect={(e) => { e.stopPropagation(); toggleSelect(vehicle.id); }}
                    onPayNow={handleStripePayment}
                  />
                ) : (
                  <WaitlistCardCollapsed key={vehicle.id} vehicle={vehicle}
                    onExpand={() => setExpandedId(vehicle.id)}
                    isSelected={selectedIds.includes(vehicle.id)}
                    onToggleSelect={(e) => { e.stopPropagation(); toggleSelect(vehicle.id); }}
                    onQuickStatus={handleQuickStatus}
                    onConfirmPickup={(v) => setPickupVehicle(v)}
                  />
                )
              )}

              {/* Bulk action bar */}
              {selectedIds.length > 0 && (
                <div className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[95%] max-w-[760px] animate-in slide-in-from-bottom-8 duration-300 ${sidebarOpen ? "lg:left-[calc(50%+160px)] lg:w-[calc(95%-320px)]" : ""}`}>
                  <div className="bg-[#132540] rounded-2xl p-4 sm:p-5 shadow-2xl border border-white/10 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-[#296341] flex items-center justify-center text-white font-black text-lg">{selectedIds.length}</div>
                        <div>
                          <p className="text-white font-black text-base leading-tight">{selectedIds.length === 1 ? "1 vehicle selected" : `${selectedIds.length} vehicles selected`}</p>
                          <p className="text-white/60 text-xs font-medium">Choose what to change for all of them</p>
                        </div>
                      </div>
                      <button onClick={() => setSelectedIds([])} className="flex items-center gap-1 px-3 py-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 text-sm font-bold transition-colors" aria-label="Clear selection">
                        <X className="w-4 h-4" /> Clear
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="block text-white/70 text-xs font-bold uppercase tracking-wide mb-1">Change status to</span>
                        <select
                          value=""
                          disabled={isSubmitting}
                          onChange={(e) => {
                            const key = e.target.value;
                            if (!key) return;
                            const label = (STATUS_CONFIG as any)[key]?.label || key;
                            if (confirm(`Set ${selectedIds.length} vehicle${selectedIds.length > 1 ? "s" : ""} to "${label}"?`)) handleBulkStatusUpdate(key as Vehicle["status"]);
                          }}
                          className="w-full h-11 rounded-lg bg-white text-gray-900 font-bold px-3 outline-none focus:ring-2 focus:ring-[#296341] disabled:opacity-50 cursor-pointer"
                        >
                          <option value="">Select status…</option>
                          {Object.entries(STATUS_CONFIG).map(([key, config]) => (<option key={key} value={key}>{config.label}</option>))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="block text-white/70 text-xs font-bold uppercase tracking-wide mb-1">Mark payment as</span>
                        <select
                          value=""
                          disabled={isSubmitting}
                          onChange={(e) => {
                            const key = e.target.value;
                            if (!key) return;
                            const label = (PAYMENT_STATUS_CONFIG as any)[key]?.label || key;
                            if (confirm(`Mark ${selectedIds.length} vehicle${selectedIds.length > 1 ? "s" : ""} as "${label}"?`)) handleBulkPaymentUpdate(key as Vehicle["paymentStatus"]);
                          }}
                          className="w-full h-11 rounded-lg bg-white text-gray-900 font-bold px-3 outline-none focus:ring-2 focus:ring-[#296341] disabled:opacity-50 cursor-pointer"
                        >
                          <option value="">Select payment…</option>
                          {Object.entries(PAYMENT_STATUS_CONFIG).map(([key, config]) => (<option key={key} value={key}>{config.label}</option>))}
                        </select>
                      </label>
                    </div>
                    {isSubmitting && (<p className="text-white/70 text-sm font-medium flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Updating…</p>)}
                  </div>
                </div>
              )}

              {/* Pagination */}
              {pagination && pagination.totalPages > 1 && !fromCache && (
                <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-6 border-t border-[#296341]/10 mt-12">
                  <div className="flex flex-col items-center sm:items-start">
                    <p className="text-[14px] lg:text-[16px] font-black italic text-[#296341] uppercase tracking-widest">Showing {((pagination.page - 1) * pagination.limit) + 1} - {Math.min(pagination.page * pagination.limit, pagination.total)}</p>
                    <p className="text-[12px] font-bold text-gray-400 uppercase tracking-tighter">Total Capacity: {pagination.total} Records</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={() => fetchVehicles(pagination.page - 1)} disabled={pagination.page <= 1 || isLoading} className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center rounded-[10px] border-2 border-gray-100 disabled:opacity-20 hover:bg-gray-50 hover:border-[#296341] transition-all active:scale-90 shadow-sm">
                      <ChevronDown className="w-5 h-5 lg:w-6 lg:h-6 rotate-90" />
                    </button>
                    <div className="flex items-center gap-2">
                      {(() => {
                        const total = pagination.totalPages, current = pagination.page, pages: (number | string)[] = [];
                        if (total <= 7) { for (let i = 1; i <= total; i++) pages.push(i); }
                        else { pages.push(1); if (current > 3) pages.push("..."); const start = Math.max(2, current - 1), end = Math.min(total - 1, current + 1); for (let i = start; i <= end; i++) { if (!pages.includes(i)) pages.push(i); } if (current < total - 2) pages.push("..."); if (!pages.includes(total)) pages.push(total); }
                        return pages.map((pageNum, idx) => (
                          <button key={idx} onClick={() => typeof pageNum === "number" ? fetchVehicles(pageNum) : undefined} disabled={typeof pageNum !== "number" || isLoading}
                            className={`w-10 h-10 lg:w-12 lg:h-12 rounded-[10px] font-black text-[14px] lg:text-[18px] transition-all transform active:scale-95 shadow-sm ${pageNum === pagination.page ? "bg-[#296341] text-white shadow-lg shadow-[#296341]/30 -translate-y-1" : typeof pageNum !== "number" ? "cursor-default text-gray-300" : "bg-white border-2 border-gray-50 text-[#132540] hover:border-[#296341] hover:text-[#296341]"}`}>
                            {pageNum}
                          </button>
                        ));
                      })()}
                    </div>
                    <button onClick={() => fetchVehicles(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages || isLoading} className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center rounded-[10px] border-2 border-gray-100 disabled:opacity-20 hover:bg-gray-50 hover:border-[#296341] transition-all active:scale-90 shadow-sm">
                      <ChevronDown className="w-5 h-5 lg:w-6 lg:h-6 -rotate-90" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Footer */}
      <footer className="bg-[#296341] py-6 px-6 flex flex-col md:flex-row items-center justify-between mt-8 gap-4">
        <div className="flex items-center gap-2"><img src={imgLogo.src} alt="Dean's Shipping Ltd." className="h-12 object-contain" /></div>
        <div className="text-white text-lg text-center md:text-right">
          <span className="font-semibold">Freight Agent</span><span className="mx-2">|</span>
          <span>{user ? `${user.firstName} ${user.lastName}` : "Staff"}</span>
        </div>
      </footer>
    </div>
  );
}