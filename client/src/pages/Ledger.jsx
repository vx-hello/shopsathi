import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { getIndianMobileError } from '../utils/phoneValidation';
import Toast from '../components/Toast';
import { Badge, Button, Card, Input, PageContainer } from '../components/UI';
import {
  BookOpen,
  Plus,
  Search,
  Receipt,
  Phone,
  User,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  Send,
  RefreshCw,
  SlidersHorizontal,
  CheckCircle2,
} from 'lucide-react';

const Ledger = () => {
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    customersWithDues: 0,
    totalPendingUdhaar: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [hasUdhaarOnly, setHasUdhaarOnly] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [isSavingTransaction, setIsSavingTransaction] = useState(false);
  const [customerPhoneError, setCustomerPhoneError] = useState('');

  // Modal States
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [transactionCustomer, setTransactionCustomer] = useState(null);
  const [customerLedger, setCustomerLedger] = useState([]);
  const [customerBills, setCustomerBills] = useState([]);
  const [customerDetailTab, setCustomerDetailTab] = useState('ledger');
  const [customerDetailError, setCustomerDetailError] = useState('');
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);

  // Quick Transaction Modal
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txType, setTxType] = useState('DEBIT'); // DEBIT (credit issued) or CREDIT (payment received)
  const [txAmount, setTxAmount] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txMethod, setTxMethod] = useState('CASH');

  // Add Customer Form
  const [customerForm, setCustomerForm] = useState({
    name: '',
    phone: '',
    address: '',
    creditLimit: '',
    initialBalance: '',
    notes: '',
  });

  const formatCurrency = (value) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);

  const fetchCustomers = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search) params.search = search;
      if (hasUdhaarOnly) params.hasUdhaar = 'true';

      const res = await api.get('/customers', { params });
      setCustomers(res.data.data || []);
      if (res.data.summary) setSummary(res.data.summary);
    } catch (err) {
      console.error('Error fetching customers:', err);
      setFeedback({ type: 'error', message: 'Failed to load customers.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, hasUdhaarOnly]);

  const handleOpenLedger = async (customer) => {
    setSelectedCustomer(customer);
    setCustomerBills([]);
    setCustomerDetailTab('ledger');
    setCustomerDetailError('');
    setIsLedgerLoading(true);
    try {
      const res = await api.get(`/customers/${customer._id}`);
      setSelectedCustomer(res.data.data.customer);
      setCustomerLedger(res.data.data.ledger || []);
      setCustomerBills(res.data.data.bills || []);
    } catch (err) {
      console.error('Error loading ledger:', err);
      setCustomerDetailError(err.response?.data?.message || 'Could not load customer history. Please try again.');
    } finally {
      setIsLedgerLoading(false);
    }
  };

  const handleAddCustomerSubmit = async (e) => {
    e.preventDefault();
    const phoneError = getIndianMobileError(customerForm.phone);
    setCustomerPhoneError(phoneError);
    if (phoneError) return;

    setIsSavingCustomer(true);
    try {
      await api.post('/customers', customerForm);
      setFeedback({
        type: 'success',
        message: `Customer "${customerForm.name}" added to the customer credit ledger.`,
      });
      setIsAddCustomerOpen(false);
      setCustomerForm({
        name: '',
        phone: '',
        address: '',
        creditLimit: '',
        initialBalance: '',
        notes: '',
      });
      setCustomerPhoneError('');
      fetchCustomers();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Error adding customer.',
      });
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const handleOpenTransaction = (customer, type) => {
    setTransactionCustomer(customer);
    setTxType(type);
    setTxAmount('');
    setTxNotes(type === 'DEBIT' ? 'Goods sold on credit' : 'Cash payment received');
    setTxMethod('CASH');
    setIsTxModalOpen(true);
  };

  const handleRecordTransaction = async (e) => {
    e.preventDefault();
    if (!txAmount || !Number.isFinite(Number(txAmount)) || Number(txAmount) <= 0) {
      setFeedback({ type: 'error', message: 'Enter an amount greater than zero.' });
      return;
    }

    setIsSavingTransaction(true);
    try {
      await api.post(`/customers/${transactionCustomer._id}/ledger`, {
        type: txType,
        amount: Number(txAmount),
        notes: txNotes,
        paymentMethod: txMethod,
      });

      setFeedback({
        type: 'success',
        message:
          txType === 'DEBIT'
            ? `${formatCurrency(txAmount)} credit recorded for ${transactionCustomer.name}`
            : `${formatCurrency(txAmount)} payment recorded from ${transactionCustomer.name}`,
      });

      setIsTxModalOpen(false);
      await fetchCustomers();

      if (selectedCustomer?._id === transactionCustomer._id) {
        await handleOpenLedger(selectedCustomer);
      }
      setTransactionCustomer(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to record transaction.',
      });
    } finally {
      setIsSavingTransaction(false);
    }
  };

  const getWhatsAppReminderUrl = (customer) => {
    const digits = customer.phone.replace(/\D/g, '');
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const text = encodeURIComponent(
      `Hello ${customer.name}, your outstanding balance at our store is ${formatCurrency(
        customer.balance
      )}. Please make your payment at your earliest convenience. Thank you.`
    );
    return `https://wa.me/${phone}?text=${text}`;
  };

  // Metrics
  const totalUdhaar = Number(summary.totalPendingUdhaar) || 0;
  const customersWithUdhaarCount = Number(summary.customersWithDues) || 0;

  return (
    <PageContainer className="py-8">
      <Toast
        type={feedback.type}
        message={feedback.message}
        onDismiss={() => setFeedback({ type: '', message: '' })}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">
            Customer accounts
          </p>
          <h1 className="ui-page-title mt-1 flex items-center gap-2.5 tracking-tight sm:text-3xl">
            Customer Credit Ledger
          </h1>
          <p className="mt-1 text-base text-slate-500">
            Track customer credit balances, record credit sales, and payments.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          onClick={() => setIsAddCustomerOpen(true)}
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-amber-200 bg-gradient-to-br from-white to-amber-50">
          <span className="ui-caption font-bold uppercase tracking-wider text-amber-700">
            Outstanding Customer Credit
          </span>
          <div className="ui-number mt-1 text-3xl font-black tracking-tight text-amber-700">
            {formatCurrency(totalUdhaar)}
          </div>
          <p className="mt-1 text-sm text-slate-500">Outstanding across all active customers</p>
        </Card>

        <Card className="border-red-100 bg-gradient-to-br from-white to-red-50/60">
          <span className="ui-caption font-bold uppercase tracking-wider">
            Customers with Dues
          </span>
          <div className="ui-number mt-1 text-3xl font-black tracking-tight text-slate-950">
            {customersWithUdhaarCount}
          </div>
          <p className="mt-1 text-sm text-slate-500">Customers with an outstanding balance</p>
        </Card>

        <Card className="flex items-center justify-between border-emerald-100 bg-gradient-to-br from-white to-emerald-50/60">
          <div>
            <span className="ui-caption font-bold uppercase tracking-wider">
              All customers
            </span>
            <div className="ui-number mt-1 text-3xl font-black tracking-tight text-slate-950">
              {summary.totalCustomers}
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <User className="h-5 w-5" />
          </div>
        </Card>
      </div>

      {/* Search Bar */}
      <Card className="mb-5 p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name or mobile number"
              aria-label="Search customers by name or mobile number"
              className="pl-10 pr-12"
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setSearch('')}
                aria-label="Clear customer search"
                className="absolute right-1 top-1/2 min-h-[44px] min-w-[44px] -translate-y-1/2 p-0 text-slate-500"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setHasUdhaarOnly((value) => !value)}
            aria-pressed={hasUdhaarOnly}
            className={`gap-2 text-sm ${
              hasUdhaarOnly
                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : ''
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            {hasUdhaarOnly ? 'Showing dues only' : 'Filter: all customers'}
          </Button>
        </div>
        <div className="flex items-center justify-between px-1 pt-3 text-sm text-slate-500">
          <span>
            {loading ? 'Updating customer list…' : `${customers.length} customer${customers.length === 1 ? '' : 's'} shown`}
          </span>
          {hasUdhaarOnly && (
            <span className="inline-flex items-center gap-1 font-medium text-amber-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Positive balance
            </span>
          )}
        </div>
      </Card>

      {/* Customer List */}
      <Card className="overflow-hidden p-0">
        {loading ? (
          <div className="space-y-3 p-5" role="status" aria-label="Loading customers">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center gap-3 rounded-xl border border-slate-100 p-4">
                <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : customers.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <BookOpen aria-hidden="true" className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">
              {search || hasUdhaarOnly ? 'No matching customers' : 'No customers yet'}
            </h3>
            <p className="max-w-sm text-base text-slate-600">
              {search || hasUdhaarOnly
                ? 'Try another name or phone number, or clear the dues filter.'
                : 'Add your regular customers to maintain a digital customer credit ledger.'}
            </p>
            {!search && !hasUdhaarOnly && (
              <Button
                type="button"
                variant="primary"
                onClick={() => setIsAddCustomerOpen(true)}
                className="mt-2"
              >
                Add your first customer
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-3 p-4 lg:gap-0 lg:p-0">
            {customers.map((c) => {
              const hasBalance = c.balance > 0;
              return (
                <Card
                  as="article"
                  key={c._id}
                  className="flex flex-col justify-between gap-4 p-4 transition hover:border-emerald-200 sm:p-5 lg:flex-row lg:items-center lg:rounded-none lg:border-0 lg:border-b lg:shadow-none"
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-base shrink-0">
                      {c.name?.charAt(0)?.toUpperCase() || '?'}
                    </div>
                    <div className="min-w-0">
                      <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-slate-900">
                        {c.name}
                        {c.address && (
                          <span className="text-sm font-normal text-slate-500">
                            ({c.address})
                          </span>
                        )}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                        <span className="flex items-center gap-1 font-mono">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {c.phone}
                        </span>
                        {c.creditLimit > 0 && (
                          <span className="ui-number">Limit: ₹{c.creditLimit.toFixed(2)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 border-t sm:border-t-0 pt-3 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <div
                        className={`ui-number text-lg font-extrabold ${
                          hasBalance
                            ? 'text-red-600'
                            : c.balance < 0
                            ? 'text-blue-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(Math.abs(c.balance))}
                      </div>
                      <Badge
                        variant={hasBalance ? 'danger' : c.balance < 0 ? 'info' : 'success'}
                        className="mt-1 uppercase tracking-wider"
                      >
                        {hasBalance ? 'Outstanding' : c.balance < 0 ? 'Customer Advance' : 'Settled'}
                      </Badge>
                      {c.creditLimit > 0 && (
                        <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-slate-100 sm:ml-auto">
                          <div
                            className={`h-full rounded-full ${
                              c.balance >= c.creditLimit ? 'bg-red-500' : 'bg-emerald-500'
                            }`}
                            style={{
                              width: `${Math.min(
                                (Math.max(c.balance, 0) / c.creditLimit) * 100,
                                100
                              )}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">
                      <Button
                        type="button"
                        variant="danger"
                        onClick={() => handleOpenTransaction(c, 'DEBIT')}
                        className="text-sm"
                      >
                        + Add Credit
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => handleOpenTransaction(c, 'CREDIT')}
                        className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-sm"
                      >
                        - Receive Payment
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => handleOpenLedger(c)}
                        className="text-sm"
                      >
                        View Ledger
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Card>

      {/* Customer Ledger Statement Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <Card
            as="section"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedCustomer.name}'s Credit Ledger`}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden p-0"
          >
            {/* Modal Header */}
            <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="min-w-0">
                <h2 className="ui-section-title flex items-center gap-2">
                  <User className="w-5 h-5 text-emerald-600" />
                  {selectedCustomer.name}'s Credit Ledger
                </h2>
                <p className="mt-0.5 font-mono text-sm text-slate-500">
                  Phone: {selectedCustomer.phone}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <div className="text-right">
                  <div
                    className={`ui-number text-lg font-black ${
                      selectedCustomer.balance > 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(Math.abs(selectedCustomer.balance))}
                  </div>
                  <span className="ui-caption font-bold uppercase">
                    {selectedCustomer.balance > 0
                      ? 'Outstanding Credit'
                      : selectedCustomer.balance < 0
                      ? 'Customer Advance'
                      : 'All Settled'}
                  </span>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setSelectedCustomer(null)}
                  aria-label="Close customer ledger"
                  className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </div>

            {/* Quick Actions inside Ledger */}
            <div className="flex flex-col gap-3 border-b border-emerald-100 bg-emerald-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => handleOpenTransaction(selectedCustomer, 'DEBIT')}
                >
                  + Add Credit
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => handleOpenTransaction(selectedCustomer, 'CREDIT')}
                  className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                >
                  - Receive Payment
                </Button>
              </div>

              {selectedCustomer.balance > 0 && (
                <a
                  href={getWhatsAppReminderUrl(selectedCustomer)}
                  target="_blank"
                  rel="noreferrer"
                  className="ui-button w-full bg-green-600 text-sm text-white shadow-sm hover:bg-green-700 sm:w-auto"
                >
                  <Send className="h-4 w-4" />
                  WhatsApp Reminder
                </a>
              )}
            </div>

            <div className="flex overflow-x-auto border-b border-slate-200 px-4 sm:px-5" role="tablist" aria-label="Customer history">
              <button
                type="button"
                role="tab"
                aria-selected={customerDetailTab === 'ledger'}
                onClick={() => setCustomerDetailTab('ledger')}
                className={`min-h-[44px] whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 ${
                  customerDetailTab === 'ledger'
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                Credit Ledger
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={customerDetailTab === 'purchases'}
                onClick={() => setCustomerDetailTab('purchases')}
                className={`inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap px-4 py-3 text-sm font-semibold border-b-2 ${
                  customerDetailTab === 'purchases'
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" /> Purchase History ({customerBills.length})
              </button>
            </div>

            {/* Customer History */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {isLedgerLoading ? (
                <div className="space-y-3 py-4" role="status" aria-label="Loading customer history">
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="rounded-lg border border-slate-100 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                        <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                      </div>
                      <div className="mt-3 h-3 w-2/3 animate-pulse rounded bg-slate-100" />
                      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : customerDetailError ? (
                <div className="py-12 text-center text-red-600 text-sm">
                  {customerDetailError}
                </div>
              ) : customerDetailTab === 'purchases' ? (
                customerBills.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-sm">
                    No linked purchases yet. For future POS bills, select this saved customer or enter their registered phone number.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {customerBills.map((bill) => (
                      <div key={bill._id} className="rounded-lg border border-slate-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <div className="text-sm font-bold text-slate-900">{bill.invoiceNumber}</div>
                            <div className="mt-0.5 text-xs text-slate-500">
                              {new Date(bill.createdAt).toLocaleString('en-IN')}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-extrabold text-slate-900">
                              {formatCurrency(bill.totalAmount)}
                            </div>
                            <div className="text-[10px] font-semibold uppercase text-slate-500">
                              {(bill.paymentMethod === 'UDHAAR' ? 'CREDIT' : bill.paymentMethod)} · {bill.paymentStatus}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                          <span className="text-slate-500">
                            Paid: <strong className="text-slate-700">{formatCurrency(bill.paidAmount)}</strong>
                          </span>
                          <span className={Number(bill.balanceDue) > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                            Due: <strong>{formatCurrency(bill.balanceDue)}</strong>
                          </span>
                          {Number(bill.cashReceived) > 0 && (
                            <span className="text-slate-500">
                              Cash: <strong className="text-slate-700">{formatCurrency(bill.cashReceived)}</strong>
                            </span>
                          )}
                          {Number(bill.upiReceived) > 0 && (
                            <span className="text-slate-500">
                              UPI: <strong className="text-slate-700">{formatCurrency(bill.upiReceived)}</strong>
                            </span>
                          )}
                          {Number(bill.creditAdded) > 0 && (
                            <span className="text-amber-700">
                              Added to Credit: <strong>{formatCurrency(bill.creditAdded)}</strong>
                            </span>
                          )}
                          {Number(bill.previousCreditBalance) > 0 && (
                            <span className="text-slate-500">
                              Previous Credit: <strong>{formatCurrency(bill.previousCreditBalance)}</strong>
                            </span>
                          )}
                          {bill.outstandingCreditBalance !== undefined && Number(bill.creditAdded) >= 0 && Number(bill.balanceDue) > 0 && (
                            <span className="text-amber-800">
                              Outstanding Credit: <strong>{formatCurrency(bill.outstandingCreditBalance)}</strong>
                            </span>
                          )}
                        </div>
                        <div className="mt-3 space-y-2">
                          {bill.items.map((item, index) => (
                            <div key={`${bill._id}-${index}`} className="flex justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <div className="truncate font-medium text-slate-700">{item.name}</div>
                                <div className="text-slate-500">
                                  {item.quantity} {item.unit} × {formatCurrency(item.unitPrice)}
                                </div>
                              </div>
                              <div className="shrink-0 font-semibold text-slate-700">
                                {formatCurrency(item.total)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : isLedgerLoading ? (
                <div className="space-y-3 py-4" role="status" aria-label="Loading ledger transactions">
                  {[0, 1, 2, 3].map((row) => (
                    <div key={row} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-4">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                        <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                      </div>
                      <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : customerLedger.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  No transactions recorded yet for this customer.
                </div>
              ) : (
                <div className="space-y-3">
                  {customerLedger.map((tx) => {
                    const isDebit = tx.type === 'DEBIT';
                    return (
                      <div
                        key={tx._id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between ${
                          isDebit
                            ? 'bg-red-50/40 border-red-200'
                            : 'bg-emerald-50/40 border-emerald-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center ${
                              isDebit
                                ? 'bg-red-100 text-red-600'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isDebit ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowDownLeft className="w-4 h-4" />
                            )}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900">
                              {isDebit ? 'Add Credit (+)' : 'Payment Received (-)'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {tx.notes || (isDebit ? 'Credit entry' : 'Payment received')} • Method:{' '}
                              {tx.paymentMethod}
                              {tx.bill?.invoiceNumber && (
                                <span className="ml-1 font-semibold text-emerald-700">
                                  • Invoice {tx.bill.invoiceNumber}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <div
                            className={`text-sm font-black ${
                              isDebit ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {isDebit ? '+' : '-'}{formatCurrency(tx.amount)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Bal: {formatCurrency(Math.abs(tx.balanceAfter || 0))}
                            {tx.balanceAfter < 0 ? ' advance' : ''} •{' '}
                            {new Date(tx.date || tx.createdAt).toLocaleDateString('en-IN')}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Record Transaction Modal */}
      {isTxModalOpen && transactionCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            as="section"
            role="dialog"
            aria-modal="true"
            aria-label={txType === 'DEBIT' ? 'Add credit' : 'Receive payment'}
            className="w-full max-w-md p-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="ui-section-title">
                {txType === 'DEBIT' ? '🔴 Add Credit' : '🟢 Receive Payment'}
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setIsTxModalOpen(false);
                  setTransactionCustomer(null);
                }}
                aria-label="Close transaction form"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form onSubmit={handleRecordTransaction} className="space-y-4 mt-4">
              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                Customer: <strong className="text-slate-900">{transactionCustomer.name}</strong> •
                Current Balance:{' '}
                <strong
                  className={`ui-number ${
                    transactionCustomer.balance > 0
                      ? 'text-red-600'
                      : transactionCustomer.balance < 0
                      ? 'text-blue-600'
                      : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(Math.abs(transactionCustomer.balance))}
                  {transactionCustomer.balance < 0 ? ' advance' : ''}
                </strong>
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Amount (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-500">₹</span>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    autoFocus
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="0.00"
                    className="pl-8 pr-4 font-bold"
                  />
                </div>
              </div>

              {txType === 'CREDIT' && (
                <div>
                  <p className="mb-2 text-sm text-slate-500">
                    This payment updates the customer’s ledger balance.
                  </p>
                  <label className="ui-field-label mb-1.5 block">
                    Payment Mode
                  </label>
                  <select
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value)}
                    className="ui-input bg-white"
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
              )}

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Notes / Remark
                </label>
                <Input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="e.g. Goods sold on credit / Payment received via Google Pay"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setIsTxModalOpen(false);
                    setTransactionCustomer(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingTransaction}
                  variant={txType === 'DEBIT' ? 'danger' : 'primary'}
                >
                  {isSavingTransaction ? 'Saving…' : 'Save Entry'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Add New Customer Modal */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            as="section"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ledger-add-customer-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto p-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 id="ledger-add-customer-title" className="ui-section-title">
                Add New Customer
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsAddCustomerOpen(false)}
                aria-label="Close add customer form"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form onSubmit={handleAddCustomerSubmit} className="space-y-4 mt-4">
              <div>
                <label htmlFor="ledger-customer-name" className="ui-field-label mb-1.5 block">
                  Customer Name *
                </label>
                <Input
                  id="ledger-customer-name"
                  type="text"
                  required
                  value={customerForm.name}
                  onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })}
                  placeholder="e.g. Mukesh Sharma"
                />
              </div>

              <div>
                <label htmlFor="ledger-customer-phone" className="ui-field-label mb-1.5 block">
                  Mobile Number * (10 Digits)
                </label>
                <Input
                  id="ledger-customer-phone"
                  type="tel"
                  required
                  value={customerForm.phone}
                  onChange={(e) => {
                    setCustomerForm({ ...customerForm, phone: e.target.value });
                    setCustomerPhoneError('');
                  }}
                  placeholder="e.g. 9876543210"
                  aria-invalid={Boolean(customerPhoneError)}
                />
                {customerPhoneError && (
                  <p className="mt-1 text-sm text-red-600" role="alert">{customerPhoneError}</p>
                )}
              </div>

              <div>
                <label htmlFor="ledger-customer-address" className="ui-field-label mb-1.5 block">
                  Address / Locality (Optional)
                </label>
                <Input
                  id="ledger-customer-address"
                  type="text"
                  value={customerForm.address}
                  onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                  placeholder="e.g. Gali No. 3, Near Temple"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ledger-initial-balance" className="ui-field-label mb-1.5 block">
                    Opening Credit Balance (₹)
                  </label>
                  <Input
                    id="ledger-initial-balance"
                    type="number"
                    step="0.01"
                    min="0"
                    value={customerForm.initialBalance}
                    onChange={(e) =>
                      setCustomerForm({ ...customerForm, initialBalance: e.target.value })
                    }
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label htmlFor="ledger-credit-limit" className="ui-field-label mb-1.5 block">
                    Credit Limit (₹)
                  </label>
                  <Input
                    id="ledger-credit-limit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={customerForm.creditLimit}
                    onChange={(e) =>
                      setCustomerForm({ ...customerForm, creditLimit: e.target.value })
                    }
                    placeholder="0 = No limit"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsAddCustomerOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingCustomer}
                  variant="primary"
                >
                  {isSavingCustomer ? 'Saving…' : 'Save Customer'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </PageContainer>
  );
};

export default Ledger;
