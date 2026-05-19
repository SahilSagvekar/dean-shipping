"use client";

// ============================================================
// OFFLINE SUCCESS MODAL
// ============================================================
// Shown after a booking is successfully queued while offline.
// Gives the agent their temporary reference number and
// explains what happens next.
// ============================================================

import { WifiOff, Clock, Check, X } from "lucide-react";

interface OfflineSuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  localInvoiceNo: string;
  bookingType: "Passenger" | "Cargo" | "Vehicle";
  customerName?: string;
}

export function OfflineSuccessModal({
  isOpen,
  onClose,
  localInvoiceNo,
  bookingType,
  customerName,
}: OfflineSuccessModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon */}
        <div className="flex justify-center mb-4">
          <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center">
            <WifiOff className="w-8 h-8 text-amber-500" />
          </div>
        </div>

        {/* Title */}
        <h2 className="text-[20px] font-bold text-gray-900 text-center mb-1">
          Booking Saved Offline
        </h2>
        <p className="text-gray-500 text-[14px] text-center mb-6">
          {customerName
            ? `${bookingType} booking for ${customerName} has been saved.`
            : `${bookingType} booking has been saved.`}
        </p>

        {/* Temp invoice number */}
        <div className="bg-amber-50 border-2 border-amber-200 rounded-xl p-4 mb-6 text-center">
          <p className="text-[11px] font-bold text-amber-600 uppercase tracking-widest mb-1">
            Temporary Reference
          </p>
          <p className="text-[28px] font-black text-amber-700 tracking-wider">
            {localInvoiceNo}
          </p>
          <p className="text-[11px] text-amber-600 mt-1">
            This will be replaced with a real invoice number when synced
          </p>
        </div>

        {/* Steps */}
        <div className="space-y-3 mb-6">
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-[#296341] rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-3.5 h-3.5 text-white" />
            </div>
            <p className="text-[13px] text-gray-600">Booking saved to your device</p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <Clock className="w-3.5 h-3.5 text-gray-500" />
            </div>
            <p className="text-[13px] text-gray-600">Will automatically sync when you reconnect to the internet</p>
          </div>
          <div className="flex items-start gap-3">
            <div className="w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
              <Check className="w-3.5 h-3.5 text-gray-500" />
            </div>
            <p className="text-[13px] text-gray-600">Real invoice number and email confirmation sent after sync</p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full bg-[#296341] text-white py-3 rounded-xl font-bold text-[15px] hover:bg-[#1e4d31] transition-colors active:scale-95"
        >
          Done
        </button>
      </div>
    </div>
  );
}