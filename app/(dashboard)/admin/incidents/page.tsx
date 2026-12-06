"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { toast } from 'sonner';
import {
  Search,
  Clock,
  CheckCircle,
  XCircle,
  Calendar,
  MapPin,
  User,
  Loader2,
  Inbox,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  X,
  Hash,
  ShieldCheck,
  FileText,
  Phone,
  Package,
} from 'lucide-react';

interface Incident {
  id: string;
  title: string;
  incidentType: string;
  description: string;
  location: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
  date: string;
  time?: string | null;
  createdAt: string;
  invoiceNo?: string | null;
  insuranceTaken?: boolean;
  shipmentDetails?: string | null;
  images?: string[];
  resolution?: string | null;
  resolvedAt?: string | null;
  reportedBy: {
    firstName: string;
    lastName: string;
    role: string;
    mobileNumber?: string | null;
    designation?: string | null;
  };
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const PAGE_SIZE = 20;

export default function AdminIncidentsPage() {
  const { apiFetch } = useAuth();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState({ status: '', severity: '' });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const openIncident = (inc: Incident) => {
    setSelected(inc);
    setResolutionText(inc.resolution || '');
  };

  const saveResolution = async () => {
    if (!selected) return;
    setSavingNote(true);
    try {
      const res = await apiFetch(`/api/incidents/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resolution: resolutionText }),
      });
      if (res.ok) {
        toast.success('Resolution note saved');
        setIncidents(prev => prev.map(i => i.id === selected.id ? { ...i, resolution: resolutionText } : i));
        setSelected({ ...selected, resolution: resolutionText });
      } else {
        toast.error('Failed to save note');
      }
    } catch {
      toast.error('Failed to save note');
    } finally {
      setSavingNote(false);
    }
  };

  const fetchIncidents = async (currentPage = page) => {
    setIsLoading(true);
    try {
      let url = `/api/incidents?page=${currentPage}&limit=${PAGE_SIZE}`;
      if (filter.status) url += `&status=${filter.status}`;
      if (filter.severity) url += `&severity=${filter.severity}`;

      const res = await apiFetch(url);
      if (res.ok) {
        const data = await res.json();
        setIncidents(data.incidents || []);
        setPagination(data.pagination);
      }
    } catch (err) {
      console.error("Failed to fetch incidents:", err);
      toast.error("Failed to load incident reports");
    } finally {
      setIsLoading(false);
    }
  };

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
    fetchIncidents(1);
  }, [filter]);

  useEffect(() => {
    fetchIncidents(page);
  }, [page]);

  const updateStatus = async (id: string, newStatus: string) => {
    setUpdatingId(id);
    try {
      const res = await apiFetch(`/api/incidents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        toast.success(`Incident marked as ${newStatus.toLowerCase()}`);
        setIncidents(prev => prev.map(inc => inc.id === id ? { ...inc, status: newStatus as any } : inc));
        setSelected(prev => (prev && prev.id === id ? { ...prev, status: newStatus as any } : prev));
      } else {
        toast.error("Failed to update incident status");
      }
    } catch (err) {
      toast.error("Failed to update incident status");
    } finally {
      setUpdatingId(null);
    }
  };

  const severityStyles: Record<string, string> = {
    CRITICAL: 'bg-red-100 text-red-700 border-red-200',
    HIGH:     'bg-orange-100 text-orange-700 border-orange-200',
    MEDIUM:   'bg-yellow-100 text-yellow-700 border-yellow-200',
    LOW:      'bg-green-100 text-green-700 border-green-200',
  };

  const statusConfig: Record<string, { icon: React.ReactNode; classes: string }> = {
    OPEN:          { icon: <Clock className="w-3 h-3" />,       classes: 'text-blue-600 bg-blue-50 border-blue-100' },
    INVESTIGATING: { icon: <Search className="w-3 h-3" />,      classes: 'text-orange-600 bg-orange-50 border-orange-100' },
    RESOLVED:      { icon: <CheckCircle className="w-3 h-3" />, classes: 'text-green-600 bg-green-50 border-green-100' },
    CLOSED:        { icon: <XCircle className="w-3 h-3" />,     classes: 'text-gray-500 bg-gray-50 border-gray-100' },
  };

  const filteredIncidents = incidents.filter(inc =>
    inc.title.toLowerCase().includes(search.toLowerCase()) ||
    inc.reportedBy.firstName.toLowerCase().includes(search.toLowerCase())
  );

  const goToPage = (p: number) => {
    if (p < 1 || p > pagination.totalPages) return;
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Build visible page numbers with ellipsis
  const getPageNumbers = () => {
    const total = pagination.totalPages;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (page <= 4) return [1, 2, 3, 4, 5, '...', total];
    if (page >= total - 3) return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
    return [1, '...', page - 1, page, page + 1, '...', total];
  };

  return (
    <div className="min-h-screen bg-gray-50/50 p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">

        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-black text-[#132540] flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-red-600" />
              Incident Reports
            </h1>
            <p className="text-gray-400 text-sm mt-0.5">Review and manage safety & operational incidents</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="bg-white border border-gray-200 rounded-xl px-3 py-2 flex items-center gap-2 shadow-sm">
              <span className="text-xl font-black text-[#132540]">{incidents.filter(i => i.status === 'OPEN').length}</span>
              <span className="text-xs text-gray-400 leading-none">Open</span>
            </div>
            <div className="bg-white border border-red-200 rounded-xl px-3 py-2 flex items-center gap-2 shadow-sm">
              <span className="text-xl font-black text-red-600">{incidents.filter(i => i.severity === 'CRITICAL').length}</span>
              <span className="text-xs text-red-400 leading-none">Critical</span>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl p-3 shadow-sm border border-gray-100 mb-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by title or reporter..."
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border-none rounded-lg text-sm text-gray-700 outline-none focus:ring-2 focus:ring-red-500/20 transition-all"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="bg-gray-50 border-none rounded-lg px-3 py-2 text-sm text-gray-700 outline-none cursor-pointer"
            value={filter.status}
            onChange={(e) => setFilter(prev => ({ ...prev, status: e.target.value }))}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="INVESTIGATING">Investigating</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
          <select
            className="bg-gray-50 border-none rounded-lg px-3 py-2 text-sm text-gray-700 outline-none cursor-pointer"
            value={filter.severity}
            onChange={(e) => setFilter(prev => ({ ...prev, severity: e.target.value }))}
          >
            <option value="">All Severities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
        </div>

        {/* Results */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-red-600 animate-spin mb-3" />
            <p className="text-gray-400 text-sm">Fetching reports...</p>
          </div>
        ) : filteredIncidents.length === 0 ? (
          <div className="bg-white rounded-2xl p-16 text-center border border-dashed border-gray-200">
            <div className="w-14 h-14 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Inbox className="w-7 h-7 text-gray-300" />
            </div>
            <h2 className="text-lg font-bold text-gray-700 mb-1">No incidents found</h2>
            <p className="text-gray-400 text-sm max-w-xs mx-auto">No reports match your current filters.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Table header */}
            <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-4 px-4 py-2.5 bg-gray-50 border-b border-gray-100 text-[11px] font-bold text-gray-400 uppercase tracking-wider">
              <span>Incident</span>
              <span>Location</span>
              <span>Reported by</span>
              <span>Date</span>
              <span>Severity</span>
              <span>Status</span>
            </div>

            {filteredIncidents.map((incident, i) => {
              const sc = statusConfig[incident.status];
              return (
                <div
                  key={incident.id}
                  onClick={() => openIncident(incident)}
                  className={`cursor-pointer grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-4 items-center px-4 py-3 hover:bg-gray-50/70 transition-colors ${i < filteredIncidents.length - 1 ? 'border-b border-gray-50' : ''}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#132540] truncate">{incident.title}</p>
                    <p className="text-xs text-gray-400 truncate">{incident.incidentType} · #{incident.id.slice(-6)}{incident.images && incident.images.length > 0 ? ` · ${incident.images.length} photo${incident.images.length > 1 ? 's' : ''}` : ''}</p>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                    <span className="text-sm text-gray-500 truncate">{incident.location}</span>
                  </div>

                  <div className="flex items-center gap-1.5 min-w-0">
                    <User className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                    <span className="text-sm text-gray-500 truncate">{incident.reportedBy.firstName} {incident.reportedBy.lastName}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                    <span className="text-sm text-gray-500">{new Date(incident.createdAt).toLocaleDateString()}</span>
                  </div>

                  <div>
                    <span className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold border ${severityStyles[incident.severity]}`}>
                      {incident.severity}
                    </span>
                  </div>

                  <div>
                    {updatingId === incident.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                    ) : (
                      <div onClick={(e) => e.stopPropagation()} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-semibold ${sc.classes}`}>
                        {sc.icon}
                        <select
                          value={incident.status}
                          onChange={(e) => updateStatus(incident.id, e.target.value)}
                          className="bg-transparent border-none p-0 text-[11px] font-semibold outline-none cursor-pointer focus:ring-0"
                        >
                          <option value="OPEN">Open</option>
                          <option value="INVESTIGATING">Investigating</option>
                          <option value="RESOLVED">Resolved</option>
                          <option value="CLOSED">Closed</option>
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!isLoading && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between mt-4">
            <p className="text-xs text-gray-400">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total} incidents
            </p>

            <div className="flex items-center gap-1">
              <button
                onClick={() => goToPage(page - 1)}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {getPageNumbers().map((p, i) =>
                p === '...' ? (
                  <span key={`ellipsis-${i}`} className="px-1.5 text-sm text-gray-400">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => goToPage(p as number)}
                    className={`min-w-[32px] h-8 px-2 rounded-lg text-sm font-medium transition-colors ${
                      page === p
                        ? 'bg-[#132540] text-white'
                        : 'border border-gray-200 text-gray-500 hover:bg-gray-50'
                    }`}
                  >
                    {p}
                  </button>
                )
              )}

              <button
                onClick={() => goToPage(page + 1)}
                disabled={page === pagination.totalPages}
                className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Simple count when only 1 page */}
        {!isLoading && pagination.totalPages <= 1 && filteredIncidents.length > 0 && (
          <p className="text-xs text-gray-400 mt-3 text-right">{pagination.total} incident{pagination.total !== 1 ? 's' : ''}</p>
        )}

        {/* Incident detail */}
        {selected && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6 bg-black/50" onClick={() => setSelected(null)}>
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="sticky top-0 bg-white z-10 flex items-start justify-between gap-4 p-5 border-b border-gray-100">
                <div className="min-w-0">
                  <h2 className="text-xl font-black text-[#132540] break-words">{selected.title}</h2>
                  <p className="text-sm text-gray-400">{selected.incidentType} · #{selected.id.slice(-6)}</p>
                </div>
                <button onClick={() => setSelected(null)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
              </div>

              <div className="p-5 space-y-6">
                <div className="flex flex-wrap items-center gap-3">
                  <span className={`inline-flex px-2.5 py-1 rounded-md text-xs font-bold border ${severityStyles[selected.severity]}`}>{selected.severity}</span>
                  <label className="flex items-center gap-2 text-sm text-gray-500">
                    Status
                    <select
                      value={selected.status}
                      onChange={(e) => updateStatus(selected.id, e.target.value)}
                      className="border border-gray-200 rounded-lg px-2 py-1 text-sm font-semibold text-gray-800 outline-none"
                    >
                      <option value="OPEN">Open</option>
                      <option value="INVESTIGATING">Investigating</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </label>
                  {selected.resolvedAt && (<span className="text-xs text-gray-400">Resolved {new Date(selected.resolvedAt).toLocaleString()}</span>)}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Info icon={<User className="w-4 h-4" />} label="Reported by" value={`${selected.reportedBy.firstName} ${selected.reportedBy.lastName}`} sub={[selected.reportedBy.designation, selected.reportedBy.role].filter(Boolean).join(' · ')} />
                  <Info icon={<Phone className="w-4 h-4" />} label="Contact phone" value={selected.reportedBy.mobileNumber || 'Not available'} />
                  <Info icon={<MapPin className="w-4 h-4" />} label="Location" value={selected.location} />
                  <Info icon={<Calendar className="w-4 h-4" />} label="Incident date & time" value={`${new Date(selected.date).toLocaleDateString()}${selected.time ? ` at ${selected.time}` : ''}`} sub={`Reported ${new Date(selected.createdAt).toLocaleString()}`} />
                  <Info icon={<Hash className="w-4 h-4" />} label="Invoice number" value={selected.invoiceNo || 'None'} />
                  <Info icon={<ShieldCheck className="w-4 h-4" />} label="Insurance taken" value={selected.insuranceTaken ? 'Yes' : 'No'} />
                </div>

                <div>
                  <h3 className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2"><FileText className="w-4 h-4" /> Incident details</h3>
                  <p className="text-sm text-gray-800 whitespace-pre-wrap break-words bg-gray-50 rounded-xl p-4">{selected.description || 'No description'}</p>
                </div>

                {selected.shipmentDetails && (
                  <div>
                    <h3 className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2"><Package className="w-4 h-4" /> Shipment details</h3>
                    <p className="text-sm text-gray-800 whitespace-pre-wrap break-words bg-gray-50 rounded-xl p-4">{selected.shipmentDetails}</p>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Photos {selected.images && selected.images.length > 0 ? `(${selected.images.length})` : ''}</h3>
                  {selected.images && selected.images.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {selected.images.map((url, i) => (
                        <button key={i} type="button" onClick={() => setPhoto(url)} className="aspect-square rounded-xl overflow-hidden border border-gray-100 bg-gray-50 hover:opacity-90">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={`Incident photo ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400">No photos were attached to this report.</p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Resolution note</h3>
                  <textarea
                    value={resolutionText}
                    onChange={(e) => setResolutionText(e.target.value)}
                    placeholder="What was done about this incident?"
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm min-h-[90px] outline-none focus:ring-2 focus:ring-[#296341]/20"
                  />
                  <div className="flex justify-end mt-2">
                    <button
                      onClick={saveResolution}
                      disabled={savingNote || resolutionText === (selected.resolution || '')}
                      className="px-4 py-2 rounded-lg bg-[#132540] text-white text-sm font-bold disabled:opacity-40 flex items-center gap-2"
                    >
                      {savingNote && <Loader2 className="w-4 h-4 animate-spin" />} Save note
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Full-size photo */}
        {photo && (
          <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-4" onClick={() => setPhoto(null)}>
            <button className="absolute top-4 right-4 p-2 rounded-full bg-white/90" aria-label="Close photo"><X className="w-5 h-5" /></button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="Incident photo" className="max-w-full max-h-full object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1">{icon} {label}</p>
      <p className="text-sm font-semibold text-gray-800 break-words">{value}</p>
      {sub ? <p className="text-xs text-gray-400 mt-0.5">{sub}</p> : null}
    </div>
  );
}
