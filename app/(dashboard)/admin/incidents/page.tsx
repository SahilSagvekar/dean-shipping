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
  time?: string;
  createdAt: string;
  reportedBy: {
    firstName: string;
    lastName: string;
    role: string;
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
                  className={`grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-4 items-center px-4 py-3 hover:bg-gray-50/70 transition-colors ${i < filteredIncidents.length - 1 ? 'border-b border-gray-50' : ''}`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#132540] truncate">{incident.title}</p>
                    <p className="text-xs text-gray-400 truncate">{incident.incidentType} · #{incident.id.slice(-6)}</p>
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
                      <div className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-semibold ${sc.classes}`}>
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
      </div>
    </div>
  );
}