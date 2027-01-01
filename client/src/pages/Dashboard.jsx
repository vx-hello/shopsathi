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
      <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-white to-emerald-50/40 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-800">
            <Store aria-hidden="true" className="h-3.5 w-3.5" />
            {isOwner ? 'Owner workspace' : 'Counter workspace'}
          </p>
          <h1 className="ui-page-title mt-2 tracking-tight sm:text-3xl">
            {isOwner ? 'Store overview' : 'Your dashboard'}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Clock aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              {new Date().toLocaleDateString('en-IN', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 font-medium text-slate-600 ring-1 ring-slate-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Updates every 30 seconds
            </span>
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={handleRefresh}
          disabled={refreshing}
          aria-label={refreshing ? 'Refreshing dashboard data' : 'Refresh dashboard data'}
          className="min-h-11 self-start rounded-xl border-slate-200 bg-white px-4 font-bold shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 sm:self-auto"
        >
          <RefreshCw aria-hidden="true" className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing…' : 'Refresh'}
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
        className={`relative mb-6 overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-7 ${
          isOwner
            ? 'bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700'
            : 'bg-gradient-to-r from-slate-800 via-slate-700 to-emerald-800'
        }`}
      >
        <div className="pointer-events-none absolute right-0 top-0 h-64 w-64 translate-x-8 -translate-y-8 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-40 w-40 translate-y-20 rounded-full bg-teal-300/10 blur-2xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white backdrop-blur-sm">
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-emerald-200" />
              {isOwner ? 'Shop owner account' : 'Counter staff account'}
            </div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Hello, {user?.name}!
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-emerald-100 sm:text-base">
              {isOwner ? (
                <>
                  An at-a-glance view of{' '}
                  <span className="font-bold text-white">{user?.shopName || 'your store'}</span>
                  {' '}sales, profit, inventory, and customer credit.
                </>
              ) : (
                <>
                  You’re on counter at{' '}
                  <span className="font-bold text-white">{user?.shopName || 'ShopSathi Store'}</span>.
                  Ready for customer billing and quick stock lookups.
                </>
              )}
            </p>
          </div>

          <div className="flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-white/70 bg-white p-4 text-slate-700 shadow-xl sm:p-5 md:min-w-[280px]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
                  Store profile
                </p>
                <div className="mt-1 flex min-w-0 items-center gap-2">
                  <Store aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span className="truncate text-sm font-bold text-slate-900">
                    {user?.shopName || 'Retail Store'}
                  </span>
                </div>
              </div>
              {isOwner && (
                <Link
                  to="/settings"
                  className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  Edit details
                </Link>
              )}
            </div>
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
                <Phone aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{user?.phone || 'Phone not added'}</span>
              </div>
              <div className="flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
                <Mail aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="truncate">{user?.email || 'Email not added'}</span>
              </div>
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
          className="group flex min-h-24 items-center justify-between gap-3 rounded-2xl border border-emerald-700 bg-gradient-to-br from-emerald-600 to-emerald-700 p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
              <Receipt aria-hidden="true" className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">POS Billing</div>
              <div className="text-xs text-emerald-100">10-sec Invoice Generator</div>
            </div>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 transition group-hover:bg-white/20">
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        <Link
          to="/inventory"
          className="group flex min-h-24 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:bg-blue-50/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 ring-1 ring-blue-100">
              <Package aria-hidden="true" className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm">
                {isOwner ? 'Manage Inventory' : 'Product Catalog'}
              </div>
              <div className="text-xs text-slate-500">
                {isOwner ? 'Stock & purchase rates' : 'Check MRP & stock levels'}
              </div>
            </div>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-blue-100 group-hover:text-blue-700">
            <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>

        {isOwner && (
          <Link
            to="/ledger"
            className="group flex min-h-24 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-200 hover:bg-amber-50/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-100">
                <BookOpen aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm">Customer Credit Ledger</div>
                <div className="text-xs text-slate-500">Customer balances & payments</div>
              </div>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-amber-100 group-hover:text-amber-700">
              <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        )}

        {isOwner && (
          <Link
            to="/settings"
            className="group flex min-h-24 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:bg-violet-50/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 ring-1 ring-violet-100">
                <Settings aria-hidden="true" className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm">Settings & Staff</div>
                <div className="text-xs text-slate-500">Store info & staff logins</div>
              </div>
            </div>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-400 transition group-hover:bg-violet-100 group-hover:text-violet-700">
              <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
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
          isOwner ? 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6' : 'sm:grid-cols-3'
        } gap-5 mb-8`}
      >
        {/* Sales Card */}
        <Card className="flex h-full flex-col border-emerald-100 bg-gradient-to-br from-white to-emerald-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-600">
              {isOwner ? "Today's Total Sales" : "My Counter Sales Today"}
            </span>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-700">
              <IndianRupee aria-hidden="true" className="h-5 w-5" />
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
          <p className="mt-auto flex items-center gap-1.5 pt-2 text-xs text-slate-500">
            <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {stats.todayBillsCount} bill(s) generated today
          </p>
        </Card>

        {isOwner && (
          <Card className="flex h-full flex-col border-teal-100 bg-gradient-to-br from-white to-teal-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-teal-800">
                Today's Gross Profit
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100/70 text-teal-700">
                <IndianRupee aria-hidden="true" className="h-5 w-5" />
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
            <p className="mt-auto pt-2 text-xs leading-relaxed text-slate-500">
              Tracked products only; excludes custom items, unknown costs, and tax.
            </p>
          </Card>
        )}

        {/* Outstanding customer credit (owner only) */}
        {isOwner && (
          <Card className="flex h-full flex-col border-amber-100 bg-gradient-to-br from-white to-amber-50/70 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-amber-800">
                Outstanding Customer Credit
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100/70 text-amber-700">
                <BookOpen aria-hidden="true" className="h-5 w-5" />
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
            <p className="mt-auto pt-2 text-xs text-slate-500">Customer credit outstanding</p>
          </Card>
        )}

        {/* Catalog Items */}
        <Card className="flex h-full flex-col border-blue-100 bg-gradient-to-br from-white to-blue-50/50 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="mb-4 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-slate-600">
              Catalog Items
            </span>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100/70 text-blue-700">
              <Package aria-hidden="true" className="h-5 w-5" />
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
          <p className="mt-auto flex items-center gap-1 pt-2 text-xs text-slate-500">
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

        {/* Customer count (owner only) */}
        {isOwner && (
          <Card className="flex h-full flex-col border-sky-100 bg-gradient-to-br from-white to-sky-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-sky-800">Customers</span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100/70 text-sky-700">
                <Users aria-hidden="true" className="h-5 w-5" />
              </div>
            </div>
            <div className="ui-number text-3xl font-black tracking-tight text-slate-950" aria-busy={loading}>
              {loading ? (
                <>
                  <span className="sr-only" role="status">Loading customer count</span>
                  <Skeleton className="h-9 w-16 bg-sky-100" />
                </>
              ) : (
                stats.totalCustomers || 0
              )}
            </div>
            <p className="mt-auto pt-2 text-xs text-slate-500">
              {loading ? (
                <Skeleton className="h-3 w-36" />
              ) : (
                'Registered customer accounts'
              )}
            </p>
            <Link
              to="/ledger"
              className="mt-3 inline-flex items-center justify-between gap-2 rounded-lg border border-sky-100 bg-white/80 px-3 py-2 text-xs font-bold text-sky-700 transition hover:border-sky-200 hover:bg-sky-100"
            >
              Open Customer Ledger
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
          </Card>
        )}

        {/* Staff count (owner only) */}
        {isOwner && (
          <Card className="flex h-full flex-col border-violet-100 bg-gradient-to-br from-white to-violet-50/50 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-violet-800">Staff</span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100/70 text-violet-700">
                <ShieldCheck aria-hidden="true" className="h-5 w-5" />
              </div>
            </div>
            <div className="ui-number text-3xl font-black tracking-tight text-slate-950" aria-busy={loading}>
              {loading ? (
                <>
                  <span className="sr-only" role="status">Loading staff count</span>
                  <Skeleton className="h-9 w-16 bg-violet-100" />
                </>
              ) : (
                stats.staffCount || 0
              )}
            </div>
            <p className="mt-auto pt-2 text-xs text-slate-500">
              {loading ? (
                <Skeleton className="h-3 w-36" />
              ) : (
                `${stats.staffCount === 1 ? 'Staff counter account' : 'Staff counter accounts'}`
              )}
            </p>
            <div className="mt-3 max-h-20 overflow-y-auto divide-y divide-slate-100">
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
                <div className="flex items-center gap-2 rounded-lg border border-dashed border-violet-200 bg-violet-50/60 px-3 py-2.5">
                  <Users aria-hidden="true" className="h-4 w-4 shrink-0 text-violet-500" />
                  <p className="text-xs font-medium text-slate-600">No staff registered yet.</p>
                </div>
              )}
            </div>
            <Link
              to="/settings"
              className="mt-3 inline-flex items-center justify-between gap-2 rounded-lg border border-violet-100 bg-white/80 px-3 py-2 text-xs font-bold text-violet-700 transition hover:border-violet-200 hover:bg-violet-100"
            >
              Manage Staff
              <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
            </Link>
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

      <Card
        as="section"
        className={`mb-7 overflow-hidden p-0 ${
          !loading && !statsError && stats.lowStockCount === 0
            ? 'border-emerald-100'
            : 'border-red-100'
        }`}
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-gradient-to-r from-red-50/40 via-white to-white p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              !loading && !statsError && stats.lowStockCount === 0
                ? 'bg-emerald-100/70 text-emerald-700'
                : 'bg-red-100/70 text-red-700'
            }`}>
              {stats.lowStockCount === 0 && !loading && !statsError ? (
                <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
              ) : (
                <AlertTriangle aria-hidden="true" className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-950">Low-stock products</h2>
                {!loading && !statsError && (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                    stats.lowStockCount > 0
                      ? 'bg-red-100 text-red-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}>
                    {stats.lowStockCount} {stats.lowStockCount === 1 ? 'item' : 'items'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {loading
                  ? 'Checking inventory levels…'
                  : statsError
                    ? 'Inventory status is temporarily unavailable.'
                    : stats.lowStockCount > 0
                      ? `Showing ${lowStockProducts.length} of ${stats.lowStockCount} items that need restocking.`
                      : 'Items at or below their reorder level will appear here.'}
              </p>
            </div>
          </div>
          <Link
            to="/inventory"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50"
          >
            View inventory <ArrowRight aria-hidden="true" className="h-4 w-4" />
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
          <div className="px-5 py-6 sm:px-6">
            <div className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-100">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-emerald-900">Stock levels look good</p>
                <p className="mt-0.5 text-xs leading-relaxed text-emerald-800">
                  No products are currently at or below their reorder threshold.
                </p>
              </div>
            </div>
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
        <div className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/60 via-white to-white p-5 sm:px-6">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-700">
            <Package aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-slate-950">Top-selling products</h2>
            <p className="mt-1 text-xs text-slate-500">Last 7 days · ranked by quantity sold</p>
          </div>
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
          <ol className="space-y-2 p-4 sm:p-5">
            {topSellingProducts.map((product, index) => (
              <li
                key={product.productId}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white p-3 transition hover:border-emerald-200 hover:bg-emerald-50/30"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-xs font-extrabold text-emerald-800">
                    #{index + 1}
                  </span>
                  <span className="truncate text-sm font-bold text-slate-900">
                    {product.name}
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-emerald-50 px-3 py-1.5 text-right text-xs font-bold text-emerald-800">
                  <span className="ui-number text-sm font-extrabold">
                    {Number(product.unitsSold).toLocaleString()}
                  </span>{' '}
                  sold
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card as="section" className="mb-7 overflow-hidden border-blue-100 p-0">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-gradient-to-r from-blue-50/60 via-white to-white p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              {salesChartDays}-day sales
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Daily bill totals · India Standard Time
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-emerald-100 bg-white px-3 py-2 shadow-sm">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                  Range total
                </span>
                <span className="ui-number mt-0.5 block text-sm font-extrabold text-emerald-900">
                  {formatCurrency(totalChartSales)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Daily average
                </span>
                <span className="ui-number mt-0.5 block text-sm font-extrabold text-slate-800">
                  {formatCurrency(averageChartSales)}
                </span>
              </div>
            </div>
          </div>
          <form
            onSubmit={handleSalesChartRangeSubmit}
            className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white/80 p-3 shadow-sm sm:p-4"
            aria-label="Sales chart date range"
          >
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="sales-chart-start" className="text-xs font-bold text-slate-600">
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
                  className="min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="sales-chart-end" className="text-xs font-bold text-slate-600">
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
                  className="min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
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
                    <div key={day.date} className={`${salesChartCellClass} rounded-xl px-1 pt-2 text-center transition hover:bg-blue-50/50`}>
                      <p
                        className={`truncate text-[10px] sm:text-xs ${
                          totalSales > 0 ? 'font-extrabold text-slate-800' : 'font-medium text-slate-400'
                        }`}
                        title={formatCurrency(totalSales)}
                      >
                        {formatCurrency(totalSales)}
                      </p>
                      <div className="mt-2 flex h-28 items-end justify-center rounded-t-lg border-b border-slate-300 bg-slate-50/70">
                        <div
                          className={`transition-all ${
                            totalSales > 0
                              ? 'w-full max-w-[3rem] rounded-t-lg bg-gradient-to-t from-emerald-600 to-emerald-400 shadow-sm'
                              : 'h-1.5 w-3 rounded-full bg-slate-300'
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
                <BookOpen aria-hidden="true" className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">
                    Credit book
                  </p>
                  <span className="rounded-full border border-amber-200 bg-white/80 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {invoiceTotal} invoice{invoiceTotal === 1 ? '' : 's'}
                  </span>
                </div>
                <h2 className="mt-1 text-lg font-extrabold text-slate-950 sm:text-xl">
                  Credit invoices
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Review credit sales and follow customer balances and payments.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-40 rounded-xl border border-amber-200 bg-white px-4 py-2.5 shadow-sm">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Total outstanding
                </p>
                <p className="ui-number mt-0.5 text-xl font-black text-amber-700">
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
            <div className="px-5 py-7 sm:px-6">
              <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-dashed border-amber-200 bg-amber-50/50 px-5 py-7 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-amber-700 shadow-sm ring-1 ring-amber-100">
                  <Receipt aria-hidden="true" className="h-5 w-5" />
                </div>
                <p className="mt-3 font-bold text-slate-900">No credit invoices yet</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  Credit sales created at the billing counter will appear here. Customer balances and payments are available in the Credit Ledger.
                </p>
                <Link
                  to="/billing"
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-amber-700"
                >
                  Create a credit invoice <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>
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
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-900">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                <Receipt aria-hidden="true" className="h-4 w-4 text-emerald-700" />
              </span>
              {isOwner ? 'Recent Store Bills' : 'My Recent Counter Bills'}
            </h2>
            <Link
              to="/billing"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50"
            >
              Open POS <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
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
            <div className="space-y-2">
              {stats.recentBills.map((bill) => (
                <div
                  key={bill._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3 transition hover:border-emerald-200 hover:bg-emerald-50/30"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {bill.customerName || 'Walk-in Customer'}
                    </div>
                    <div className="mt-1 truncate text-xs text-slate-500">
                      <span className="font-semibold text-slate-600">{bill.invoiceNumber}</span>
                      {' · '}
                      {new Date(bill.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {isOwner && bill.createdBy?.name && (
                        <span> • by {bill.createdBy.name}</span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="ui-number text-sm font-extrabold text-slate-900">
                      {formatCurrency(bill.totalAmount || 0)}
                    </div>
                    <span className="mt-1 inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ring-1 ring-slate-200">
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
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <h2 className="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-900">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50">
                  <BookOpen aria-hidden="true" className="h-4 w-4 text-amber-700" />
                </span>
                Recent Customer Ledger Activity
              </h2>
              <Link
                to="/ledger"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-xs font-bold text-amber-700 transition hover:bg-amber-50"
              >
                Open Ledger <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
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
              <div className="space-y-2">
                {stats.recentLedger.map((tx) => {
                  const isDebit = tx.type === 'DEBIT';
                  return (
                    <div
                      key={tx._id}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                        isDebit
                          ? 'border-red-100 bg-red-50/40 hover:bg-red-50/70'
                          : 'border-emerald-100 bg-emerald-50/40 hover:bg-emerald-50/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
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
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {tx.customer?.name || 'Customer'}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-slate-600">
                            {tx.notes || (isDebit ? 'Credit issued' : 'Payment received')}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div
                          className={`ui-number text-sm font-extrabold ${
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
