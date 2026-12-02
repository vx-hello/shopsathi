import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, PageContainer, Skeleton } from '../components/UI';
import {
  Store,
  IndianRupee,
  Package,
  BookOpen,
  Users,
  ShieldCheck,
  Phone,
  Mail,
  Clock,
  ArrowRight,
  Receipt,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Settings,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';

const getIndiaDateKey = (date) => {
  const dateParts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(date)
    .reduce((parts, part) => {
      if (part.type !== 'literal') parts[part.type] = part.value;
      return parts;
    }, {});

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
};

const shiftDateKey = (dateKey, days) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

const getDateKeyTimestamp = (dateKey) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return NaN;
  const timestamp = Date.parse(`${dateKey}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === dateKey
    ? timestamp
    : NaN;
};

const getInclusiveDays = ({ startDate, endDate }) => {
  const start = getDateKeyTimestamp(startDate);
  const end = getDateKeyTimestamp(endDate);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start
    ? Math.floor((end - start) / 86400000) + 1
    : 0;
};

const getSalesChartRangeError = (range, today) => {
  const start = getDateKeyTimestamp(range.startDate);
  const end = getDateKeyTimestamp(range.endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return 'Choose a valid start and end date.';
  }
  if (end < start) return 'End date must be on or after the start date.';
  if (range.endDate > today) return 'Future dates are not available.';
  if (getInclusiveDays(range) > 30) return 'Choose a date range of 30 days or less.';
  return '';
};

const getDefaultSalesChartRange = () => {
  const endDate = getIndiaDateKey(new Date());
  return { startDate: shiftDateKey(endDate, -6), endDate };
};

const Dashboard = () => {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';

  const [stats, setStats] = useState({
    todaySales: 0,
    todayBillsCount: 0,
    todayProfit: 0,
    totalPendingUdhaar: null,
    totalProducts: 0,
    lowStockCount: 0,
    lowStockProducts: [],
    topSellingProducts: [],
    dailySales: [],
    totalCustomers: null,
    staffCount: 0,
    staffMembers: [],
    recentBills: [],
    recentLedger: [],
  });
  const [udhaarInvoices, setUdhaarInvoices] = useState([]);
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicePages, setInvoicePages] = useState(0);
  const [invoiceTotal, setInvoiceTotal] = useState(0);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [invoiceError, setInvoiceError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [salesChartRange, setSalesChartRange] = useState(getDefaultSalesChartRange);
  const [salesChartDraftRange, setSalesChartDraftRange] = useState(() => salesChartRange);
  const [salesChartLoading, setSalesChartLoading] = useState(false);
  const salesChartRangeRef = useRef(salesChartRange);
  const statsRequestIdRef = useRef(0);
  const todayDateKey = getIndiaDateKey(new Date());
  const salesChartRangeError = getSalesChartRangeError(salesChartDraftRange, todayDateKey);
  const salesChartDays = getInclusiveDays(salesChartRange);

  const formatCurrency = (value) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);

  const fetchStats = async (
    showLoading = false,
    range = salesChartRangeRef.current,
    showChartLoading = false
  ) => {
    const requestId = ++statsRequestIdRef.current;
    if (showLoading) setLoading(true);
    if (showChartLoading) setSalesChartLoading(true);
    try {
      const res = await api.get('/dashboard/stats', { params: range });
      if (requestId !== statsRequestIdRef.current) return;
      if (res.data.data) {
        setStats(res.data.data);
      }
      setStatsError('');
    } catch (err) {
      if (requestId !== statsRequestIdRef.current) return;
      console.error('Could not fetch live dashboard stats:', err);
      setStatsError('Dashboard data could not be refreshed. Check your connection and try again.');
    } finally {
      if (requestId === statsRequestIdRef.current) {
        setLoading(false);
        setSalesChartLoading(false);
      }
    }
  };

  const fetchUdhaarInvoices = async (page = 1) => {
    setInvoicesLoading(true);
    try {
      const res = await api.get('/dashboard/udhaar-invoices', {
        params: { page, limit: 8 },
      });
      setUdhaarInvoices(Array.isArray(res.data.data) ? res.data.data : []);
      const pages = res.data.pages || 0;
      setInvoicePages(pages);
      setInvoiceTotal(res.data.total || 0);
      setInvoiceError('');
      if (page > pages) setInvoicePage(Math.max(pages, 1));
    } catch (err) {
      console.error('Could not fetch credit invoices:', err);
      setInvoiceError('Credit invoices could not be loaded. Please try refreshing.');
    } finally {
      setInvoicesLoading(false);
    }
  };

  useEffect(() => {
    fetchStats(true);
    const refreshInterval = window.setInterval(() => fetchStats(), 30000);
    const refreshOnFocus = () => fetchStats();
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, []);

  useEffect(() => {
    if (!isOwner) return undefined;

    fetchUdhaarInvoices(invoicePage);
    const refreshInterval = window.setInterval(
      () => fetchUdhaarInvoices(invoicePage),
      30000
    );
    const refreshOnFocus = () => fetchUdhaarInvoices(invoicePage);
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [isOwner, invoicePage]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchStats(),
      isOwner ? fetchUdhaarInvoices(invoicePage) : Promise.resolve(),
    ]);
    setRefreshing(false);
  };

  const handleSalesChartRangeSubmit = (event) => {
    event.preventDefault();
    if (salesChartRangeError) return;

    const range = { ...salesChartDraftRange };
    if (
      range.startDate === salesChartRangeRef.current.startDate &&
      range.endDate === salesChartRangeRef.current.endDate
    ) {
      return;
    }

    salesChartRangeRef.current = range;
    setSalesChartRange(range);
    fetchStats(false, range, true);
  };

  const hasProducts = Number(stats.totalProducts) > 0;
  const onboardingSteps = [
    {
      label: 'Choose your store type',
      complete: Boolean(user?.shopType),
      to: '/inventory',
      action: 'Set up store',
    },
    {
      label: 'Add your first product',
      complete: hasProducts,
      to: '/inventory',
      action: 'Open inventory',
    },
    {
      label: 'Create your first bill',
      complete: Array.isArray(stats.recentBills) && stats.recentBills.length > 0,
      to: hasProducts ? '/billing' : null,
      action: hasProducts ? 'Open billing' : 'Add a product first',
    },
  ];
  const completedOnboardingSteps = onboardingSteps.filter((step) => step.complete).length;
  const showOnboarding =
    isOwner && !loading && !statsError && completedOnboardingSteps < onboardingSteps.length;
  const lowStockProducts = Array.isArray(stats.lowStockProducts) ? stats.lowStockProducts : [];
  const topSellingProducts = Array.isArray(stats.topSellingProducts)
    ? stats.topSellingProducts
    : [];
  const dailySales = Array.isArray(stats.dailySales) ? stats.dailySales : [];
  const salesChartDaysToRender = Array.from({ length: salesChartDays }, (_, index) => index);
  const salesChartCellClass =
    salesChartDays > 7 ? 'w-12 shrink-0' : 'min-w-0 flex-1';
  const totalChartSales = dailySales.reduce(
    (total, day) => total + (Number(day.totalSales) || 0),
    0
  );
  const averageChartSales = salesChartDays > 0 ? totalChartSales / salesChartDays : 0;
  const maxDailySales = Math.max(
    0,
    ...dailySales.map((day) => Number(day.totalSales) || 0)
  );
  const formatSalesChartDate = (dateKey) =>
    new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(`${dateKey}T00:00:00.000+05:30`));

  return (
    <PageContainer>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            {isOwner ? 'Owner workspace' : 'Counter workspace'}
          </p>
          <h1 className="ui-page-title mt-1 tracking-tight sm:text-3xl">
            {isOwner ? 'Store overview' : 'Your dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            <span className="mx-2 text-slate-300">•</span>
            Updates automatically every 30 seconds
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleRefresh}
          disabled={refreshing}
          className="self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {statsError && (
        <div
          role="alert"
          className="mb-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{statsError}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="font-bold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {/* Welcome Hero Banner */}
      <div
        className={`relative mb-6 overflow-hidden rounded-3xl p-4 text-white shadow-lg sm:p-6 ${
          isOwner
            ? 'bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700'
            : 'bg-gradient-to-r from-slate-800 via-slate-700 to-emerald-800'
        }`}
      >
        <div className="absolute right-0 top-0 translate-x-8 -translate-y-8 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-sm text-xs font-semibold uppercase tracking-wider text-white mb-3">
              <ShieldCheck className="w-4 h-4 text-emerald-200" />
              <span>
                {isOwner ? '👑 Shop Owner Account' : '👷 Counter Staff Account'}
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Hello, {user?.name}!
            </h1>
            <p className="mt-2 max-w-xl text-base text-emerald-100">
              {isOwner ? (
                <>
                  Managing <span className="font-bold text-white">{user?.shopName || 'ShopSathi Store'}</span>.
                  Here is your real-time store financial summary.
                </>
              ) : (
                <>
                  Logged in at counter for{' '}
                  <span className="font-bold text-white">{user?.shopName || 'ShopSathi Store'}</span>.
                  Ready for customer billing and stock lookups.
                </>
              )}
            </p>
          </div>

          <div className="flex min-w-[220px] flex-col gap-2 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur-md sm:p-4">
            <div className="flex items-center justify-between text-xs text-emerald-100">
              <div className="flex items-center gap-2">
                <Store className="w-4 h-4 text-emerald-300" />
                <span className="font-medium truncate">{user?.shopName || 'Retail Store'}</span>
              </div>
              {isOwner && (
                <Link
                  to="/settings"
                  className="text-[10px] text-emerald-200 hover:text-white underline"
                >
                  Edit
                </Link>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-100">
              <Phone className="w-4 h-4 text-emerald-300" />
              <span>{user?.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-100">
              <Mail className="w-4 h-4 text-emerald-300" />
              <span className="truncate">{user?.email}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Navigation Bar */}
      <div
        className={`grid grid-cols-1 ${
          isOwner ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-2'
        } gap-4 mb-8`}
      >
        <Link
          to="/billing"
          className="flex items-center justify-between p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Receipt className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-sm">POS Billing</div>
              <div className="text-xs text-emerald-100">10-sec Invoice Generator</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
        </Link>

        <Link
          to="/inventory"
          className="flex items-center justify-between p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 shadow-sm transition group"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-sm">
                {isOwner ? 'Manage Inventory' : 'Product Catalog'}
              </div>
              <div className="text-xs text-slate-500">
                {isOwner ? 'Stock & purchase rates' : 'Check MRP & stock levels'}
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
        </Link>

        {isOwner && (
          <Link
            to="/ledger"
            className="flex items-center justify-between p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 shadow-sm transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
                <BookOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm">Customer Credit Ledger</div>
                <div className="text-xs text-slate-500">Customer balances & payments</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}

        {isOwner && (
          <Link
            to="/settings"
            className="flex items-center justify-between p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-900 shadow-sm transition group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-sm">Settings & Staff</div>
                <div className="text-xs text-slate-500">Store info & staff logins</div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 transition-transform" />
          </Link>
        )}
      </div>

      {showOnboarding && (
        <Card
          as="section"
          aria-labelledby="dashboard-onboarding-title"
          className="mb-8 border-emerald-100 p-5 sm:p-6"
        >
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="dashboard-onboarding-title" className="text-lg font-bold text-slate-900">
                Get started with ShopSathi
              </h2>
              <p className="text-sm text-slate-500">
                Complete these steps to get your store ready.
              </p>
            </div>
            <span className="text-xs font-semibold text-emerald-700">
              {completedOnboardingSteps} of {onboardingSteps.length} complete
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {onboardingSteps.map((step) => (
              <div
                key={step.label}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <CheckCircle2
                  aria-hidden="true"
                  className={`mt-0.5 h-5 w-5 shrink-0 ${
                    step.complete ? 'text-emerald-600' : 'text-slate-300'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{step.label}</p>
                  {step.complete ? (
                    <span className="mt-1 inline-block text-xs text-emerald-700">Completed</span>
                  ) : step.to ? (
                    <Link
                      to={step.to}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      {step.action}
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  ) : (
                    <span className="mt-1 inline-block text-xs text-slate-500">{step.action}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Role-Sensitive Metrics Grid */}
      <div
        className={`grid grid-cols-1 ${
          isOwner ? 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5' : 'sm:grid-cols-3'
        } gap-5 mb-8`}
      >
        {/* Sales Card */}
        <Card className="border-emerald-100 bg-gradient-to-br from-white to-emerald-50/60 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isOwner ? "Today's Total Sales" : "My Counter Sales Today"}
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="ui-number text-3xl font-black tracking-tight text-slate-950" aria-busy={loading}>
            {loading ? (
              <>
                <span className="sr-only" role="status">Loading today’s sales</span>
                <Skeleton className="h-9 w-36 bg-emerald-100" />
              </>
            ) : (
              formatCurrency(stats.todaySales)
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {stats.todayBillsCount} bill(s) generated today
          </p>
        </Card>

        {isOwner && (
          <Card className="border-teal-100 bg-gradient-to-br from-white to-teal-50/60 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Today's Gross Profit
              </span>
              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                <IndianRupee className="w-5 h-5" />
              </div>
            </div>
            <div className="ui-number text-3xl font-black tracking-tight text-teal-700" aria-busy={loading}>
              {loading ? (
                <>
                  <span className="sr-only" role="status">Loading today’s profit</span>
                  <Skeleton className="h-9 w-36 bg-teal-100" />
                </>
              ) : (
                formatCurrency(stats.todayProfit ?? 0)
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Tracked products only; excludes custom items, unknown costs, and tax.
            </p>
          </Card>
        )}

        {/* Outstanding customer credit (owner only) */}
        {isOwner && (
          <Card className="border-amber-100 bg-gradient-to-br from-white to-amber-50/70 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                Outstanding Customer Credit
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <div className="ui-number text-3xl font-black tracking-tight text-amber-700" aria-busy={loading}>
              {loading ? (
                <>
                  <span className="sr-only" role="status">Loading outstanding credit</span>
                  <Skeleton className="h-9 w-36 bg-amber-100" />
                </>
              ) : (
                formatCurrency(stats.totalPendingUdhaar ?? 0)
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">Customer credit outstanding</p>
          </Card>
        )}

        {/* Catalog Items */}
        <Card className="border-blue-100 bg-gradient-to-br from-white to-blue-50/50 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Catalog Items
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
          </div>
          <div className="ui-number text-3xl font-black tracking-tight text-slate-950" aria-busy={loading}>
            {loading ? (
              <>
                <span className="sr-only" role="status">Loading catalog item count</span>
                <Skeleton className="h-9 w-16 bg-blue-100" />
              </>
            ) : (
              stats.totalProducts
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
            {loading ? (
              <>
                <span className="sr-only" role="status">Loading stock status</span>
                <Skeleton className="h-3 w-28" />
              </>
            ) : statsError && stats.totalProducts === 0 ? (
              <span>Inventory status unavailable</span>
            ) : stats.totalProducts === 0 ? (
              <Link to="/inventory" className="font-semibold text-blue-700 hover:underline">
                No products added yet · Add products
              </Link>
            ) : stats.lowStockCount > 0 ? (
              <Badge variant="warning">
                <AlertTriangle className="w-3.5 h-3.5" /> {stats.lowStockCount} item(s) low stock
              </Badge>
            ) : (
              <span>All items in stock</span>
            )}
          </p>
        </Card>

        {/* Customer and staff count (owner only) */}
        {isOwner && (
          <Card className="border-violet-100 bg-gradient-to-br from-white to-violet-50/50 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Customers & Staff
              </span>
              <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <div className="ui-number text-3xl font-black tracking-tight text-slate-950" aria-busy={loading}>
              {loading ? (
                <>
                  <span className="sr-only" role="status">Loading customer count</span>
                  <Skeleton className="h-9 w-16 bg-violet-100" />
                </>
              ) : (
                stats.totalCustomers || 0
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {loading ? (
                <Skeleton className="h-3 w-36" />
              ) : (
                `${stats.staffCount || 0} staff counter account(s)`
              )}
            </p>
            <div className="mt-2 max-h-24 overflow-y-auto divide-y divide-slate-100">
              {loading ? (
                <div className="space-y-2 py-1" role="status" aria-label="Loading staff accounts">
                  {[0, 1, 2].map((row) => (
                    <Skeleton key={row} className="h-4 w-full bg-slate-100" />
                  ))}
                </div>
              ) : stats.staffMembers?.length ? (
                stats.staffMembers.map((staff) => (
                  <div key={staff._id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <span className="font-medium text-slate-700">{staff.name}</span>
                    {!staff.isActive && <span className="text-[10px] text-red-600">Inactive</span>}
                  </div>
                ))
              ) : (
                <p className="py-1.5 text-xs text-slate-400">No staff registered yet.</p>
              )}
            </div>
          </Card>
        )}

        {/* Staff Quick Action for third box */}
        {!isOwner && (
          <Card className="flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Staff Quick Billing
              </span>
              <Receipt className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-sm font-semibold text-slate-700">
              Start new invoice for walk-in customer
            </div>
            <Link
              to="/billing"
              className="mt-2 inline-flex items-center justify-center py-2 px-3 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
            >
              Open POS Counter →
            </Link>
          </Card>
        )}
      </div>

      <Card as="section" className="mb-7 overflow-hidden border-red-100 p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">Low-stock products</h2>
            <p className="mt-1 text-xs text-slate-500">
              Showing up to 5 of {stats.lowStockCount || 0} items that need restocking.
            </p>
          </div>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 hover:underline"
          >
            View inventory <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div
            className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3"
            role="status"
            aria-label="Loading low-stock products"
          >
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3">
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="w-20 space-y-2">
                  <div className="ml-auto h-4 w-12 animate-pulse rounded bg-slate-200" />
                  <div className="ml-auto h-3 w-20 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : statsError ? (
          <div className="p-5 text-sm text-slate-500">Low-stock products are unavailable.</div>
        ) : lowStockProducts.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <CheckCircle2 aria-hidden="true" className="h-6 w-6" />
            </div>
            <p className="text-base font-medium text-slate-700">
              No products currently need restocking.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {lowStockProducts.map((product) => (
              <div
                key={product._id}
                className="flex items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50/40 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{product.name}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{product.category}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-extrabold text-red-700">
                    {product.stock} {product.unit}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Reorder at {product.lowStockThreshold} {product.unit}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card as="section" className="mb-7 overflow-hidden border-emerald-100 p-0">
        <div className="border-b border-slate-100 p-5 sm:px-6">
          <h2 className="text-lg font-extrabold text-slate-950">Top-selling products</h2>
          <p className="mt-1 text-xs text-slate-500">Last 7 days, ranked by quantity sold.</p>
        </div>

        {loading ? (
          <ol className="divide-y divide-slate-100" role="status" aria-label="Loading top-selling products">
            {[0, 1, 2, 3, 4].map((row) => (
              <li key={row} className="flex items-center justify-between gap-4 px-5 py-3 sm:px-6">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="h-7 w-7 animate-pulse rounded-full bg-slate-100" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                </div>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
              </li>
            ))}
          </ol>
        ) : statsError ? (
          <div className="p-5 text-sm text-slate-500">Top-selling products are unavailable.</div>
        ) : topSellingProducts.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <Package aria-hidden="true" className="h-6 w-6" />
            </div>
            <p className="text-base font-medium text-slate-700">
              No catalog product sales in the last 7 days.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-slate-100">
            {topSellingProducts.map((product, index) => (
              <li
                key={product.productId}
                className="flex items-center justify-between gap-4 px-5 py-3 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                    {index + 1}
                  </span>
                  <span className="truncate text-sm font-semibold text-slate-800">
                    {product.name}
                  </span>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-emerald-700">
                  {Number(product.unitsSold).toLocaleString()} sold
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card as="section" className="mb-7 overflow-hidden border-blue-100 p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              {salesChartDays}-day sales
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Daily bill totals · India Standard Time
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <div className="rounded-lg bg-emerald-50 px-3 py-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                  Range total
                </span>
                <span className="ml-2 text-xs font-bold text-emerald-900">
                  {formatCurrency(totalChartSales)}
                </span>
              </div>
              <div className="rounded-lg bg-slate-100 px-3 py-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Daily average
                </span>
                <span className="ml-2 text-xs font-bold text-slate-800">
                  {formatCurrency(averageChartSales)}
                </span>
              </div>
            </div>
          </div>
          <form
            onSubmit={handleSalesChartRangeSubmit}
            className="flex flex-col gap-2"
            aria-label="Sales chart date range"
          >
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="sales-chart-start" className="text-[11px] font-semibold text-slate-500">
                  From
                </label>
                <input
                  id="sales-chart-start"
                  type="date"
                  value={salesChartDraftRange.startDate}
                  max={todayDateKey}
                  onChange={(event) =>
                    setSalesChartDraftRange((range) => ({
                      ...range,
                      startDate: event.target.value,
                    }))
                  }
                  className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="sales-chart-end" className="text-[11px] font-semibold text-slate-500">
                  To
                </label>
                <input
                  id="sales-chart-end"
                  type="date"
                  value={salesChartDraftRange.endDate}
                  min={salesChartDraftRange.startDate}
                  max={todayDateKey}
                  onChange={(event) =>
                    setSalesChartDraftRange((range) => ({
                      ...range,
                      endDate: event.target.value,
                    }))
                  }
                  className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <Button type="submit" variant="secondary" disabled={Boolean(salesChartRangeError) || salesChartLoading}>
                Apply
              </Button>
            </div>
            {salesChartRangeError && (
              <p className="text-xs text-red-600" role="alert">
                {salesChartRangeError}
              </p>
            )}
          </form>
        </div>

        {loading || salesChartLoading ? (
          <div className="overflow-x-auto">
            <div
              className="flex gap-2 p-4 sm:gap-4 sm:p-6"
              role="status"
              aria-label="Loading sales chart"
            >
              {salesChartDaysToRender.map((day) => (
                <div key={day} className={`${salesChartCellClass} text-center`}>
                  <div className="mx-auto h-3 w-full animate-pulse rounded bg-slate-100" />
                  <div className="mt-2 flex h-28 items-end justify-center rounded-t bg-slate-50">
                    <div className="h-1/2 w-full max-w-[3rem] animate-pulse rounded-t bg-slate-200" />
                  </div>
                  <div className="mx-auto mt-2 h-3 w-10 animate-pulse rounded bg-slate-100" />
                </div>
              ))}
            </div>
          </div>
        ) : statsError ? (
          <div className="p-5 text-sm text-slate-500">Sales chart is unavailable.</div>
        ) : dailySales.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <IndianRupee aria-hidden="true" className="h-6 w-6" />
            </div>
            <p className="text-base font-medium text-slate-700">Sales chart data is unavailable.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div
              className={`relative p-4 sm:p-6 ${
                salesChartDays > 7 ? 'w-max min-w-full' : 'w-full'
              }`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 bottom-10 top-10 flex flex-col justify-between sm:inset-x-6 sm:bottom-12 sm:top-12"
              >
                {[0, 1, 2, 3].map((line) => (
                  <div key={line} className="border-t border-dashed border-slate-200" />
                ))}
              </div>
              <div className="relative z-10 flex gap-2 sm:gap-4">
                {dailySales.map((day) => {
                  const totalSales = Number(day.totalSales) || 0;
                  const barHeight =
                    maxDailySales > 0 ? (totalSales / maxDailySales) * 100 : 0;

                  return (
                    <div key={day.date} className={`${salesChartCellClass} text-center`}>
                      <p
                        className="truncate text-[10px] font-semibold text-slate-600 sm:text-xs"
                        title={formatCurrency(totalSales)}
                      >
                        {formatCurrency(totalSales)}
                      </p>
                      <div className="mt-2 flex h-28 items-end justify-center border-b border-slate-300">
                        <div
                          className={`w-full max-w-[3rem] transition-all ${
                            totalSales > 0
                              ? 'rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-sm'
                              : 'h-1 rounded-full bg-slate-300'
                          }`}
                          style={totalSales > 0 ? { height: `${Math.max(barHeight, 4)}%` } : undefined}
                          role="img"
                          aria-label={`${formatSalesChartDate(day.date)}: ${formatCurrency(totalSales)}`}
                        />
                      </div>
                      <p className="mt-2 truncate text-[10px] font-medium text-slate-500 sm:text-xs">
                        {formatSalesChartDate(day.date)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Card>

      {isOwner && (
        <Card as="section" className="mb-7 overflow-hidden rounded-3xl border-amber-200/80 p-0">
          <div className="flex flex-col gap-4 border-b border-amber-100 bg-gradient-to-r from-amber-50 via-white to-white p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <BookOpen className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">
                  Credit book
                </p>
                <h2 className="mt-1 text-lg font-extrabold text-slate-950 sm:text-xl">
                  Credit invoices
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {invoiceTotal} invoice{invoiceTotal === 1 ? '' : 's'} across all pages
                  {' · '}payments update the live customer ledger balance
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-amber-200 bg-white px-4 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Total outstanding
                </p>
                <p className="mt-0.5 text-lg font-black text-amber-700">
                  {formatCurrency(stats.totalPendingUdhaar)}
                </p>
              </div>
              <Link
                to="/ledger"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-amber-700"
              >
                Open Credit Ledger <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {invoicesLoading && udhaarInvoices.length === 0 ? (
            <div className="space-y-3 p-5 sm:p-6" aria-label="Loading credit invoices">
              {[0, 1, 2].map((row) => (
                <div key={row} className="h-12 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : udhaarInvoices.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-4 py-3">Invoice</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Bill total</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-6 py-3 text-right">Credit at issue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {udhaarInvoices.map((bill) => {
                      const balanceDue = Number(bill.balanceDue) || 0;
                      return (
                        <tr key={bill._id} className="transition hover:bg-amber-50/40">
                          <td className="px-6 py-4">
                            <p className="font-bold text-slate-900">
                              {bill.customer?.name || bill.customerName || 'Walk-in Customer'}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {bill.customer?.phone || bill.customerPhone || 'No phone on file'}
                            </p>
                          </td>
                          <td className="px-4 py-4 font-semibold text-slate-700">
                            {bill.invoiceNumber}
                          </td>
                          <td className="px-4 py-4 text-slate-500">
                            {new Date(bill.createdAt).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-4 text-right font-semibold text-slate-700">
                            {formatCurrency(bill.totalAmount)}
                          </td>
                          <td className="px-4 py-4 text-right text-slate-600">
                            {formatCurrency(bill.paidAmount)}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="font-extrabold text-amber-700">
                              {formatCurrency(balanceDue)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="text-xs text-slate-500">
                  Showing {Math.min((invoicePage - 1) * 8 + 1, invoiceTotal)}–
                  {Math.min(invoicePage * 8, invoiceTotal)} of {invoiceTotal} invoices
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInvoicePage((page) => Math.max(1, page - 1))}
                    disabled={invoicePage <= 1 || invoicesLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </button>
                  <span className="min-w-16 text-center text-xs font-semibold text-slate-600">
                    {invoicePage} / {Math.max(invoicePages, 1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInvoicePage((page) => Math.min(invoicePages, page + 1))}
                    disabled={invoicePage >= invoicePages || invoicesLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          ) : invoiceError ? (
            <div className="px-5 py-10 text-center sm:px-6">
              <p className="font-semibold text-red-700">Could not load invoices</p>
              <button
                type="button"
                onClick={() => fetchUdhaarInvoices(invoicePage)}
                className="mt-2 text-sm font-bold text-emerald-700 underline underline-offset-2"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="ui-empty-state px-5 py-10 sm:px-6">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Receipt className="h-5 w-5" />
              </div>
              <p className="mt-3 font-semibold text-slate-800">No credit invoices yet</p>
              <p className="mt-1 text-sm text-slate-500">
                Credit invoices created at the billing counter will appear here.
              </p>
            </div>
          )}
        </Card>
      )}

      {/* Tables Row: Recent Bills & Ledger (Ledger feed is Owner-Only) */}
      <div
        className={`grid grid-cols-1 ${
          isOwner ? 'lg:grid-cols-2' : 'max-w-3xl mx-auto'
        } gap-6`}
      >
        {/* Recent Bills */}
        <Card className="p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-600" />{' '}
              {isOwner ? 'Recent Store Bills' : 'My Recent Counter Bills'}
            </h2>
            <Link to="/billing" className="text-xs font-bold text-emerald-600 hover:underline">
              Open POS →
            </Link>
          </div>

          {stats.recentBills.length === 0 ? (
            <div className="ui-empty-state py-8 text-sm">
              <div className="ui-empty-state-icon">
                <Receipt aria-hidden="true" className="h-6 w-6" />
              </div>
              <p className="text-base text-slate-700">
                No bills generated yet today. Go to{' '}
                <Link
                  to="/billing"
                  className="font-semibold text-emerald-700 underline underline-offset-2"
                >
                POS Billing
                </Link>{' '}
                to start billing!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {stats.recentBills.map((bill) => (
                <div key={bill._id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <div className="font-bold text-slate-900">
                      {bill.customerName || 'Walk-in Customer'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {bill.invoiceNumber} •{' '}
                      {new Date(bill.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {isOwner && bill.createdBy?.name && (
                        <span> • by {bill.createdBy.name}</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="ui-number font-extrabold text-slate-900">
                      {formatCurrency(bill.totalAmount || 0)}
                    </div>
                    <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {bill.paymentMethod}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Owner-only recent customer ledger activity */}
        {isOwner && (
          <Card className="p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-600" /> Recent Customer Ledger Activity
              </h2>
              <Link to="/ledger" className="text-xs font-bold text-amber-600 hover:underline">
                Open Credit Ledger →
              </Link>
            </div>

            {stats.recentLedger.length === 0 ? (
              <div className="ui-empty-state py-8 text-sm">
                <div className="ui-empty-state-icon">
                  <BookOpen aria-hidden="true" className="h-6 w-6" />
                </div>
                <p className="text-base text-slate-700">
                  No customer ledger transactions recorded yet. Go to{' '}
                  <Link
                    to="/ledger"
                    className="font-semibold text-amber-700 underline underline-offset-2"
                  >
                  Customer Credit Ledger
                  </Link>{' '}
                  to record credit!
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recentLedger.map((tx) => {
                  const isDebit = tx.type === 'DEBIT';
                  return (
                    <div
                      key={tx._id}
                      className="py-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                            isDebit
                              ? 'bg-red-100 text-red-600'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isDebit ? (
                            <ArrowUpRight className="w-3 h-3" />
                          ) : (
                            <ArrowDownLeft className="w-3 h-3" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">
                            {tx.customer?.name || 'Customer'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {tx.notes || (isDebit ? 'Credit issued' : 'Payment received')}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`ui-number font-extrabold ${
                            isDebit ? 'text-red-600' : 'text-emerald-700'
                          }`}
                        >
                          {isDebit ? '+' : '-'}{formatCurrency(tx.amount || 0)}
                        </div>
                        <div className="text-xs text-slate-400">
                          {new Date(tx.date || tx.createdAt).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        )}
      </div>
    </PageContainer>
  );
};

export default Dashboard;
