import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { SEO } from "@/components/SEO";
import { STATIC_PAGES_SEO } from "@/seo/seoConfig";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Package,
  Phone,
  PhoneCall,
  RefreshCw,
  Search,
  Trash2,
  X,
  ArrowLeft,
} from "lucide-react";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const ADMIN_TOKEN_KEY = "pew_admin_token";

const STATUS_OPTIONS = [
  "New",
  "Contacted",
  "In Progress",
  "Completed",
  "Closed",
] as const;

type RequestStatus = (typeof STATUS_OPTIONS)[number];
type RequestTypeFilter = "all" | "product_enquiry" | "callback_request";

interface CustomerRequestRow {
  id: string;
  request_type: "product_enquiry" | "callback_request";
  customer_name: string;
  mobile_number: string;
  email: string | null;
  product_name: string | null;
  quantity: number | null;
  preferred_callback_time: string | null;
  additional_requirements: string | null;
  status: RequestStatus;
  created_at: string;
}

interface RequestCounts {
  total: number;
  enquiries: number;
  callbacks: number;
  new_count: number;
  completed_count: number;
}

const STATUS_STYLES: Record<string, string> = {
  New: "bg-blue-50 text-blue-700 border-blue-200",
  Contacted: "bg-amber-50 text-amber-700 border-amber-200",
  "In Progress": "bg-indigo-50 text-indigo-700 border-indigo-200",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Closed: "bg-slate-100 text-slate-600 border-slate-200",
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // ignore non-JSON
  }
  return `Request failed (Error ${res.status}).`;
}

export default function AdminDashboard() {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ADMIN_TOKEN_KEY);
    } catch {
      return null;
    }
  });

  // Login state
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [slowServer, setSlowServer] = useState(false);

  // Dashboard data state
  const [rows, setRows] = useState<CustomerRequestRow[]>([]);
  const [counts, setCounts] = useState<RequestCounts>({
    total: 0,
    enquiries: 0,
    callbacks: 0,
    new_count: 0,
    completed_count: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [typeFilter, setTypeFilter] = useState<RequestTypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Row interaction state
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<CustomerRequestRow | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  const logout = useCallback((message?: string) => {
    try {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setRows([]);
    setSelectedRow(null);
    setConfirmDeleteId(null);
    if (message) setLoginError(message);
  }, []);

  const fetchRequests = useCallback(
    async (activeToken: string) => {
      setLoading(true);
      setError(null);
      setSlowServer(false);
      const slowId = window.setTimeout(() => setSlowServer(true), 3500);
      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/requests`, {
          headers: { Authorization: `Bearer ${activeToken}` },
        });
        if (res.status === 401) {
          logout("Your session expired. Please sign in again.");
          return;
        }
        if (!res.ok) {
          setError(await readErrorMessage(res));
          return;
        }
        const data = await res.json();
        setRows(Array.isArray(data.items) ? data.items : []);
        if (data.counts) setCounts(data.counts);
      } catch {
        setError("Unable to reach the server. Please check your connection and retry.");
      } finally {
        window.clearTimeout(slowId);
        setLoading(false);
        setSlowServer(false);
      }
    },
    [logout]
  );

  useEffect(() => {
    if (token) {
      fetchRequests(token);
    }
  }, [token, fetchRequests]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loginLoading) return;
    setLoginLoading(true);
    setLoginError(null);
    setSlowServer(false);
    const slowId = window.setTimeout(() => setSlowServer(true), 3500);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setLoginError(await readErrorMessage(res));
        return;
      }
      const data = await res.json();
      const newToken = String(data.token || "");
      try {
        sessionStorage.setItem(ADMIN_TOKEN_KEY, newToken);
      } catch {
        // ignore
      }
      setPassword("");
      setToken(newToken);
    } catch {
      setLoginError("Unable to connect to the server. Please try again.");
    } finally {
      window.clearTimeout(slowId);
      setLoginLoading(false);
      setSlowServer(false);
    }
  };

  const handleStatusChange = async (id: string, nextStatus: RequestStatus) => {
    if (!token) return;
    setUpdatingId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/requests/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.status === 401) {
        logout("Your session expired. Please sign in again.");
        return;
      }
      if (!res.ok) {
        showToast(await readErrorMessage(res));
        return;
      }
      setRows((prev) => {
        const updated = prev.map((r) => (r.id === id ? { ...r, status: nextStatus } : r));
        setCounts({
          total: updated.length,
          enquiries: updated.filter((r) => r.request_type === "product_enquiry").length,
          callbacks: updated.filter((r) => r.request_type === "callback_request").length,
          new_count: updated.filter((r) => r.status === "New").length,
          completed_count: updated.filter((r) =>
            r.status === "Completed" || r.status === "Closed"
          ).length,
        });
        return updated;
      });
      setSelectedRow((prev) => (prev && prev.id === id ? { ...prev, status: nextStatus } : prev));
      showToast(`Status updated to ${nextStatus}`);
    } catch {
      showToast("Failed to update status. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/requests/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        logout("Your session expired. Please sign in again.");
        return;
      }
      if (!res.ok) {
        showToast(await readErrorMessage(res));
        return;
      }
      setRows((prev) => {
        const updated = prev.filter((r) => r.id !== id);
        setCounts({
          total: updated.length,
          enquiries: updated.filter((r) => r.request_type === "product_enquiry").length,
          callbacks: updated.filter((r) => r.request_type === "callback_request").length,
          new_count: updated.filter((r) => r.status === "New").length,
          completed_count: updated.filter((r) =>
            r.status === "Completed" || r.status === "Closed"
          ).length,
        });
        return updated;
      });
      setConfirmDeleteId(null);
      setSelectedRow((prev) => (prev && prev.id === id ? null : prev));
      showToast("Request deleted");
    } catch {
      showToast("Failed to delete request. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== "all" && r.request_type !== typeFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return [
        r.customer_name,
        r.mobile_number,
        r.email,
        r.product_name,
        r.preferred_callback_time,
        r.additional_requirements,
        r.id,
      ].some((val) => String(val || "").toLowerCase().includes(q));
    });
  }, [rows, typeFilter, statusFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      "ID",
      "Type",
      "Status",
      "Customer Name",
      "Mobile Number",
      "Email",
      "Product Name",
      "Preferred Callback Time",
      "Notes",
      "Created At",
    ];
    const lines = [
      headers.map(csvEscape).join(","),
      ...filteredRows.map((r) =>
        [
          r.id,
          r.request_type === "product_enquiry" ? "Product Enquiry" : "Callback Request",
          r.status,
          r.customer_name,
          r.mobile_number,
          r.email ?? "",
          r.product_name ?? "",
          r.preferred_callback_time ?? "",
          r.additional_requirements ?? "",
          formatDate(r.created_at),
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `poorani-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ------------------------- Login View -------------------------
  if (!token) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center p-4 sm:p-6">
        <SEO
          title={STATIC_PAGES_SEO.admin.title}
          description={STATIC_PAGES_SEO.admin.description}
          robots="noindex, nofollow"
        />
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-background border border-border rounded-3xl p-8 sm:p-10 shadow-xl"
        >
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-accent border border-border flex items-center justify-center text-primary mb-4">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-foreground">
              Admin Portal
            </h1>
            <p className="text-xs text-muted-foreground font-medium mt-2">
              Poorani Engineering • Enquiries &amp; Callback Requests
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {loginError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="admin-password"
                className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1.5"
              >
                Admin Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  disabled={loginLoading}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-border bg-secondary/60 px-4 py-3 pr-11 text-sm font-medium text-foreground outline-none transition-all focus:border-primary focus:bg-background focus:ring-2 focus:ring-primary/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {slowServer && loginLoading && (
              <p className="text-[11px] font-bold text-primary text-center animate-pulse">
                Waking up server, please hold on a moment...
              </p>
            )}

            <button
              type="submit"
              disabled={loginLoading || !password.trim()}
              className="w-full bg-foreground text-background py-3.5 rounded-xl font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Signing In...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-border text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Website
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  // ------------------------- Dashboard View -------------------------
  return (
    <div className="min-h-screen bg-secondary text-foreground">
      <SEO
        title={STATIC_PAGES_SEO.admin.title}
        description={STATIC_PAGES_SEO.admin.description}
        robots="noindex, nofollow"
      />
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/Logo_bg/logo-removebg-preview.png"
              alt="Poorani Engineering"
              className="w-9 h-9 object-contain"
            />
            <div>
              <h1 className="text-lg sm:text-xl font-black uppercase tracking-tight leading-tight">
                Admin Dashboard
              </h1>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Enquiries &amp; Callback Requests
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/"
              className="px-3.5 py-2 rounded-xl border border-border bg-secondary text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Website
            </Link>
            <button
              type="button"
              onClick={() => token && fetchRequests(token)}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl border border-border bg-secondary text-xs font-bold uppercase tracking-wider text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRows.length === 0}
              className="px-3.5 py-2 rounded-xl border border-border bg-secondary text-xs font-bold uppercase tracking-wider text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="px-3.5 py-2 rounded-xl bg-foreground text-background text-xs font-bold uppercase tracking-wider hover:bg-primary hover:text-white transition-colors inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Total Requests",
              value: counts.total,
              icon: Inbox,
              accent: "text-foreground",
            },
            {
              label: "Product Enquiries",
              value: counts.enquiries,
              icon: Package,
              accent: "text-primary",
            },
            {
              label: "Callback Requests",
              value: counts.callbacks,
              icon: PhoneCall,
              accent: "text-primary",
            },
            {
              label: "New / Pending",
              value: counts.new_count,
              icon: Clock,
              accent: "text-blue-600",
            },
          ].map((card) => (
            <div
              key={card.label}
              className="bg-background border border-border rounded-2xl p-5 shadow-sm"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  {card.label}
                </span>
                <card.icon className={`w-4 h-4 ${card.accent}`} />
              </div>
              <p className="text-3xl font-black tracking-tight text-foreground">
                {card.value}
              </p>
            </div>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="bg-background border border-border rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Type Tabs */}
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "all", label: `All (${counts.total})` },
                { id: "product_enquiry", label: `Enquiries (${counts.enquiries})` },
                { id: "callback_request", label: `Callbacks (${counts.callbacks})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border ${
                  typeFilter === tab.id
                    ? "bg-foreground text-background border-foreground"
                    : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-xl border border-border bg-secondary px-4 py-2.5 text-xs font-bold text-foreground outline-none focus:border-primary"
            >
              <option value="all">All Statuses</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search name, phone, product..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-border bg-secondary pl-10 pr-8 py-2.5 text-xs font-medium text-foreground outline-none focus:border-primary focus:bg-background"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Error / Loading / Empty / Table */}
        {error ? (
          <div className="bg-background border border-red-200 rounded-2xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <p className="text-sm font-bold text-foreground">{error}</p>
            <button
              type="button"
              onClick={() => token && fetchRequests(token)}
              className="bg-foreground text-background px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all"
            >
              Retry
            </button>
          </div>
        ) : loading && rows.length === 0 ? (
          <div className="bg-background border border-border rounded-2xl p-16 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {slowServer
                ? "Waking up server, this may take a moment..."
                : "Loading customer requests..."}
            </p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="bg-background border border-dashed border-border rounded-2xl p-16 text-center space-y-2">
            <Inbox className="w-10 h-10 text-muted-foreground/50 mx-auto" />
            <p className="text-sm font-bold text-foreground">No requests found</p>
            <p className="text-xs text-muted-foreground">
              Try changing your filters or check back when customers submit enquiries.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden lg:block bg-background border border-border rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-secondary border-b border-border text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      <th className="py-3.5 px-4">Type</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4">Product / Time Slot</th>
                      <th className="py-3.5 px-4">Notes</th>
                      <th className="py-3.5 px-4">Received</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-sm">
                    {filteredRows.map((row) => {
                      const isEnquiry = row.request_type === "product_enquiry";
                      return (
                        <tr
                          key={row.id}
                          className="hover:bg-secondary/50 transition-colors align-top"
                        >
                          <td className="py-4 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                isEnquiry
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                            >
                              {isEnquiry ? (
                                <>
                                  <Package className="w-3 h-3" /> Enquiry
                                </>
                              ) : (
                                <>
                                  <PhoneCall className="w-3 h-3" /> Callback
                                </>
                              )}
                            </span>
                          </td>
                          <td className="py-4 px-4">
                            <p className="font-bold text-foreground">
                              {row.customer_name}
                            </p>
                            <p className="text-xs font-medium text-muted-foreground mt-0.5">
                              {row.mobile_number}
                            </p>
                            {row.email && (
                              <p className="text-[11px] text-muted-foreground truncate max-w-[190px]">
                                {row.email}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 max-w-[210px]">
                            {isEnquiry ? (
                              <p className="text-xs font-bold text-foreground">
                                {row.product_name || "—"}
                              </p>
                            ) : (
                              <p className="text-xs font-bold text-foreground inline-flex items-center gap-1.5">
                                <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                                {row.preferred_callback_time || "—"}
                              </p>
                            )}
                          </td>
                          <td className="py-4 px-4 max-w-[220px]">
                            {row.additional_requirements ? (
                              <button
                                type="button"
                                onClick={() => setSelectedRow(row)}
                                className="text-left text-xs text-muted-foreground hover:text-primary line-clamp-2 transition-colors"
                              >
                                {row.additional_requirements}
                              </button>
                            ) : (
                              <span className="text-xs text-muted-foreground/50">—</span>
                            )}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap text-xs text-muted-foreground font-medium">
                            {formatDate(row.created_at)}
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <select
                              value={row.status}
                              disabled={updatingId === row.id}
                              onChange={(e) =>
                                handleStatusChange(row.id, e.target.value as RequestStatus)
                              }
                              aria-label={`Status for ${row.customer_name}`}
                              className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer disabled:opacity-60 ${
                                STATUS_STYLES[row.status] || STATUS_STYLES.New
                              }`}
                            >
                              {STATUS_OPTIONS.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <a
                                href={`tel:${row.mobile_number}`}
                                title="Call customer"
                                className="p-2 rounded-lg border border-border bg-background text-foreground hover:bg-primary hover:text-white hover:border-primary transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                              <a
                                href={`https://wa.me/${toWhatsAppDigits(row.mobile_number)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Message on WhatsApp"
                                className="p-2 rounded-lg border border-border bg-background text-emerald-600 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 transition-colors"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                              {row.email && (
                                <a
                                  href={`mailto:${row.email}`}
                                  title="Send Email"
                                  className="p-2 rounded-lg border border-border bg-background text-muted-foreground hover:bg-foreground hover:text-background transition-colors"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                </a>
                              )}
                              {confirmDeleteId === row.id ? (
                                <div className="inline-flex items-center gap-1 ml-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === row.id}
                                    onClick={() => handleDelete(row.id)}
                                    className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase hover:bg-red-700 disabled:opacity-50"
                                  >
                                    {deletingId === row.id ? "..." : "Yes"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 rounded-lg border border-border bg-secondary text-[10px] font-black uppercase"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  title="Delete request"
                                  className="p-2 rounded-lg border border-border bg-background text-muted-foreground hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile / Tablet Stacked Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:hidden gap-4">
              {filteredRows.map((row) => {
                const isEnquiry = row.request_type === "product_enquiry";
                return (
                  <div
                    key={row.id}
                    className="bg-background border border-border rounded-2xl p-5 shadow-sm space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          isEnquiry
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {isEnquiry ? (
                          <>
                            <Package className="w-3 h-3" /> Enquiry
                          </>
                        ) : (
                          <>
                            <PhoneCall className="w-3 h-3" /> Callback
                          </>
                        )}
                      </span>
                      <select
                        value={row.status}
                        disabled={updatingId === row.id}
                        onChange={(e) =>
                          handleStatusChange(row.id, e.target.value as RequestStatus)
                        }
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border outline-none ${
                          STATUS_STYLES[row.status] || STATUS_STYLES.New
                        }`}
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <p className="text-base font-black text-foreground">
                        {row.customer_name}
                      </p>
                      <p className="text-xs font-bold text-muted-foreground mt-0.5">
                        {row.mobile_number}
                      </p>
                      {row.email && (
                        <p className="text-xs text-muted-foreground">{row.email}</p>
                      )}
                    </div>

                    <div className="bg-secondary rounded-xl p-3 border border-border/60 text-xs space-y-1.5">
                      {isEnquiry ? (
                        <p>
                          <span className="font-black uppercase text-[10px] text-muted-foreground mr-2">
                            Product:
                          </span>
                          <span className="font-bold text-foreground">
                            {row.product_name || "—"}
                          </span>
                        </p>
                      ) : (
                        <p>
                          <span className="font-black uppercase text-[10px] text-muted-foreground mr-2">
                            Time Slot:
                          </span>
                          <span className="font-bold text-foreground">
                            {row.preferred_callback_time || "—"}
                          </span>
                        </p>
                      )}
                      {row.additional_requirements && (
                        <p className="text-muted-foreground leading-relaxed">
                          {row.additional_requirements}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground/80 pt-1">
                        {formatDate(row.created_at)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex gap-2">
                        <a
                          href={`tel:${row.mobile_number}`}
                          className="px-3 py-2 rounded-lg border border-border bg-secondary text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-primary" /> Call
                        </a>
                        <a
                          href={`https://wa.me/${toWhatsAppDigits(row.mobile_number)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-lg border border-border bg-secondary text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 text-emerald-700"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                      </div>
                      {confirmDeleteId === row.id ? (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={deletingId === row.id}
                            onClick={() => handleDelete(row.id)}
                            className="px-2.5 py-2 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-2 rounded-lg border border-border text-[10px] font-black uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.id)}
                          aria-label="Delete request"
                          className="p-2 rounded-lg border border-border text-muted-foreground hover:text-red-600 hover:border-red-200"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* Details Modal for long notes */}
      <AnimatePresence>
        {selectedRow && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedRow(null)}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-background border border-border rounded-3xl p-6 sm:p-8 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-black uppercase tracking-tight">
                    {selectedRow.customer_name}
                  </h3>
                  <p className="text-xs text-muted-foreground font-medium">
                    {selectedRow.mobile_number}
                    {selectedRow.email ? ` • ${selectedRow.email}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRow(null)}
                  className="p-2 rounded-full border border-border bg-secondary text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-secondary border border-border rounded-2xl p-4 text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                {selectedRow.additional_requirements || "No additional notes."}
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{formatDate(selectedRow.created_at)}</span>
                <span className="font-mono">#{selectedRow.id.slice(0, 8).toUpperCase()}</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-foreground text-background px-5 py-3 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

