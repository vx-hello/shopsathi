import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { jsPDF } from 'jspdf';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { getIndianMobileError } from '../utils/phoneValidation';
import { Button, Card, Input, PageContainer } from '../components/UI';
import {
  Receipt,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  IndianRupee,
  User,
  ShoppingBag,
  CreditCard,
  QrCode,
  BookOpen,
  Pause,
  Play,
  MessageCircle,
  X,
  AlertCircle,
  UserPlus,
  Phone,
} from 'lucide-react';

const EditableQuantity = ({ name, quantity, onCommit }) => {
  const [draft, setDraft] = useState(String(quantity));

  useEffect(() => {
    setDraft(String(quantity));
  }, [quantity]);

  const commitDraft = () => {
    const parsedQty = Number(draft);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setDraft(String(quantity));
      return;
    }

    onCommit(Number(parsedQty.toFixed(2)));
  };

  return (
    <input
      type="number"
      min="0.1"
      step="0.01"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commitDraft}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
      aria-label={`${name} quantity`}
      className="ui-number h-11 w-16 rounded-lg border border-slate-200 text-center text-sm font-bold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
    />
  );
};

const UPI_ID_PATTERN = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/;
const BILL_HISTORY_PAGE_SIZE = 10;
const formatPaymentMethod = (method) =>
  String(method).toUpperCase() === 'UDHAAR' ? 'CREDIT' : String(method).toUpperCase();
const getPositiveCreditBalance = (balance) => Math.max(0, Number(balance) || 0);

const focusNextBillingField = (event) => {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;

  const nextFieldId = event.currentTarget.dataset.enterNext;
  const nextField = nextFieldId ? document.getElementById(nextFieldId) : null;
  if (!nextField || nextField.disabled) return;

  event.preventDefault();
  nextField.focus();
};

const isValidHeldBill = (bill) =>
  bill &&
  typeof bill.id === 'string' &&
  Number.isFinite(Date.parse(bill.heldAt)) &&
  typeof bill.walkinName === 'string' &&
  typeof bill.walkinPhone === 'string' &&
  Number.isFinite(Number(bill.discount)) &&
  (bill.discountType === undefined || ['amount', 'percent'].includes(bill.discountType)) &&
  (bill.gstRate === undefined ||
    (Number.isFinite(Number(bill.gstRate)) &&
      Number(bill.gstRate) >= 0 &&
      Number(bill.gstRate) <= 100)) &&
  ['CASH', 'UPI', 'UDHAAR', 'SPLIT'].includes(bill.paymentMethod) &&
  Number.isFinite(Number(bill.paidAmount)) &&
  typeof bill.notes === 'string' &&
  typeof bill.upiId === 'string' &&
  (bill.selectedCustomer === null ||
    (bill.selectedCustomer &&
      typeof bill.selectedCustomer.name === 'string' &&
      typeof bill.selectedCustomer.phone === 'string')) &&
  Array.isArray(bill.cart) &&
  bill.cart.length > 0 &&
  bill.cart.every(
    (item) =>
      item &&
      typeof item.name === 'string' &&
      typeof item.unit === 'string' &&
      Number.isFinite(Number(item.quantity)) &&
      Number.isFinite(Number(item.unitPrice)) &&
      Number.isFinite(Number(item.total))
  );

const Billing = () => {
  const { user } = useAuth();
  const heldBillsStorageKey = user?.email
    ? `shopsathi:held-bills:${encodeURIComponent(user.email.toLowerCase())}`
    : null;

  // Inventory & Customers for picking
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [searchProduct, setSearchProduct] = useState('');

  // Cart & Customer State
  const [cart, setCart] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('amount');
  const [gstRate, setGstRate] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('CASH'); // CASH, UPI, customer credit
  const [paidAmount, setPaidAmount] = useState('');
  const [creditUpiAmount, setCreditUpiAmount] = useState('');
  const [splitCash, setSplitCash] = useState('');
  const [splitUpi, setSplitUpi] = useState('');
  const [notes, setNotes] = useState('');
  const [upiId, setUpiId] = useState(user?.upiId || '');

  // Quick Customer Creation Modal State
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [newCustPhoneError, setNewCustPhoneError] = useState('');
  const [walkinPhoneError, setWalkinPhoneError] = useState('');

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBill, setCreatedBill] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isBillHistoryOpen, setIsBillHistoryOpen] = useState(false);
  const [billHistory, setBillHistory] = useState([]);
  const [billHistorySearch, setBillHistorySearch] = useState('');
  const [billHistoryPage, setBillHistoryPage] = useState(1);
  const [billHistoryTotal, setBillHistoryTotal] = useState(0);
  const [selectedHistoryBill, setSelectedHistoryBill] = useState(null);
  const [isBillHistoryLoading, setIsBillHistoryLoading] = useState(false);
  const [billHistoryError, setBillHistoryError] = useState('');
  const [heldBillsState, setHeldBillsState] = useState({
    storageKey: null,
    bills: [],
    isLoaded: false,
  });
  const heldBills =
    heldBillsState.storageKey === heldBillsStorageKey ? heldBillsState.bills : [];
  const heldBillsReady =
    Boolean(heldBillsStorageKey) &&
    heldBillsState.storageKey === heldBillsStorageKey &&
    heldBillsState.isLoaded;

  // Custom Item Modal
  const [isCustomItemOpen, setIsCustomItemOpen] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemQty, setCustomItemQty] = useState(1);
  const [customItemUnit, setCustomItemUnit] = useState('pcs');

  // Load products and customers on mount
  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const [prodRes, custRes] = await Promise.all([
          api.get('/products'),
          api.get('/customers'),
        ]);
        setProducts(prodRes.data.data || []);
        setCustomers(custRes.data.data || []);
      } catch (err) {
        console.error('Failed to load billing data:', err);
      }
    };
    loadInitialData();
  }, []);

  useEffect(() => {
    if (!heldBillsStorageKey) {
      setHeldBillsState({ storageKey: null, bills: [], isLoaded: false });
      return;
    }

    try {
      const savedBills = sessionStorage.getItem(heldBillsStorageKey);
      const parsedBills = savedBills ? JSON.parse(savedBills) : [];
      if (!Array.isArray(parsedBills) || !parsedBills.every(isValidHeldBill)) {
        throw new Error('Saved held bills have an invalid format.');
      }
      setHeldBillsState({
        storageKey: heldBillsStorageKey,
        bills: parsedBills,
        isLoaded: true,
      });
    } catch (error) {
      console.error('Failed to load held bills:', error);
      setHeldBillsState({
        storageKey: heldBillsStorageKey,
        bills: [],
        isLoaded: false,
      });
      setErrorMsg('Held bills could not be read from this browser tab. They were not changed.');
    }
  }, [heldBillsStorageKey]);

  useEffect(() => {
    if (
      !heldBillsStorageKey ||
      heldBillsState.storageKey !== heldBillsStorageKey ||
      !heldBillsState.isLoaded
    ) {
      return;
    }

    try {
      sessionStorage.setItem(heldBillsStorageKey, JSON.stringify(heldBillsState.bills));
    } catch (error) {
      console.error('Failed to save held bills:', error);
      setErrorMsg('Held bills could not be saved in this browser tab.');
    }
  }, [heldBillsStorageKey, heldBillsState]);

  useEffect(() => {
    if (!isBillHistoryOpen) return undefined;

    let isActive = true;
    setIsBillHistoryLoading(true);
    setBillHistoryError('');
    const timer = setTimeout(async () => {
      try {
        const response = await api.get('/bills', {
          params: {
            page: billHistoryPage,
            limit: BILL_HISTORY_PAGE_SIZE,
            ...(billHistorySearch.trim() ? { search: billHistorySearch.trim() } : {}),
          },
        });
        if (!Array.isArray(response.data.data) || !Number.isFinite(Number(response.data.total))) {
          throw new Error('Bill history response has an invalid format.');
        }
        if (!isActive) return;
        setBillHistory(response.data.data);
        setBillHistoryTotal(Number(response.data.total));
      } catch (error) {
        console.error('Failed to load bill history:', error);
        if (!isActive) return;
        setBillHistory([]);
        setBillHistoryTotal(0);
        setSelectedHistoryBill(null);
        setBillHistoryError(error.response?.data?.message || 'Failed to load bill history.');
      } finally {
        if (isActive) setIsBillHistoryLoading(false);
      }
    }, billHistorySearch.trim() ? 250 : 0);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [isBillHistoryOpen, billHistoryPage, billHistorySearch]);

  // Filter products by search
  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchProduct.toLowerCase()) ||
      (p.barcode && p.barcode.toLowerCase().includes(searchProduct.toLowerCase())) ||
      p.category.toLowerCase().includes(searchProduct.toLowerCase())
  );

  // Add to cart
  const handleAddToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product._id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product._id
            ? { ...item, quantity: item.quantity + 1, total: (item.quantity + 1) * item.unitPrice }
            : item
        );
      } else {
        return [
          ...prev,
          {
            productId: product._id,
            name: product.name,
            quantity: 1,
            unit: product.unit || 'pcs',
            unitPrice: product.sellingPrice,
            purchasePrice: product.purchasePrice || 0,
            total: product.sellingPrice,
            stock: product.stock,
          },
        ];
      }
    });
  };

  // Add custom loose item
  const handleAddCustomItem = (e) => {
    e.preventDefault();
    if (!customItemName || !customItemPrice) return;

    const qty = Number(customItemQty) || 1;
    const price = Number(customItemPrice) || 0;

    setCart((prev) => [
      ...prev,
      {
        productId: null,
        name: customItemName.trim(),
        quantity: qty,
        unit: customItemUnit,
        unitPrice: price,
        purchasePrice: 0,
        total: qty * price,
        stock: 999,
      },
    ]);

    setCustomItemName('');
    setCustomItemPrice('');
    setCustomItemQty(1);
    setIsCustomItemOpen(false);
  };

  // Quick register customer from billing counter
  const handleQuickAddCustomer = async (e) => {
    e.preventDefault();
    if (!newCustName || !newCustPhone) return;
    const phoneError = getIndianMobileError(newCustPhone);
    setNewCustPhoneError(phoneError);
    if (phoneError) return;

    setIsSavingCustomer(true);
    try {
      const res = await api.post('/customers', {
        name: newCustName.trim(),
        phone: newCustPhone.trim(),
        address: newCustAddress.trim(),
      });
      const newCust = res.data.data;
      setCustomers((prev) => [newCust, ...prev]);
      setSelectedCustomer(newCust);
      setIsAddCustomerOpen(false);
      setNewCustName('');
      setNewCustPhone('');
      setNewCustPhoneError('');
      setNewCustAddress('');
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to add customer.');
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const handleUpdateQty = (index, delta) => {
    setCart((prev) =>
      prev
        .map((item, i) => {
          if (i === index) {
            const newQty = Math.max(0.1, Number((item.quantity + delta).toFixed(2)));
            return {
              ...item,
              quantity: newQty,
              total: Number((newQty * item.unitPrice).toFixed(2)),
            };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleSetQty = (index, value) => {
    const parsedQty = Number(value);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return;

    const newQty = Number(parsedQty.toFixed(2));
    setCart((prev) =>
      prev.map((item, i) =>
        i === index
          ? { ...item, quantity: newQty, total: Number((newQty * item.unitPrice).toFixed(2)) }
          : item
      )
    );
  };

  const handleRemoveItem = (index) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const handleHoldBill = () => {
    if (!heldBillsReady || !heldBillsStorageKey) {
      setErrorMsg('Held bills are not ready. Please wait and try again.');
      return;
    }
    if (cart.length === 0) {
      setErrorMsg('Add at least one item before holding a bill.');
      return;
    }

    const heldBill = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      heldAt: new Date().toISOString(),
      cart,
      selectedCustomer,
      walkinName,
      walkinPhone,
      discount,
      discountType,
      gstRate,
      paymentMethod,
      paidAmount,
      creditUpiAmount,
      splitCash,
      splitUpi,
      notes,
      upiId,
    };

    setHeldBillsState((current) => ({
      ...current,
      bills: [heldBill, ...current.bills],
    }));
    setCart([]);
    setSelectedCustomer(null);
    setWalkinName('');
    setWalkinPhone('');
    setDiscount(0);
    setDiscountType('amount');
    setGstRate(0);
    setPaymentMethod('CASH');
    setPaidAmount('');
    setCreditUpiAmount('');
    setSplitCash('');
    setSplitUpi('');
    setSplitCash('');
    setSplitUpi('');
    setSplitCash('');
    setSplitUpi('');
    setNotes('');
    setUpiId(user?.upiId || '');
    setErrorMsg('');
  };

  const handleResumeHeldBill = (billId) => {
    if (cart.length > 0) {
      setErrorMsg('Hold the current bill before resuming another one.');
      return;
    }

    const heldBill = heldBills.find((bill) => bill.id === billId);
    if (!heldBill) return;

    setCart(heldBill.cart);
    setSelectedCustomer(heldBill.selectedCustomer);
    setWalkinName(heldBill.walkinName);
    setWalkinPhone(heldBill.walkinPhone);
    setDiscount(heldBill.discount);
    setDiscountType(heldBill.discountType || 'amount');
    setGstRate(heldBill.gstRate ?? 0);
    setPaymentMethod(heldBill.paymentMethod);
    setPaidAmount(heldBill.paidAmount);
    setCreditUpiAmount(heldBill.creditUpiAmount || '');
    setSplitCash(heldBill.splitCash || '');
    setSplitUpi(heldBill.splitUpi || '');
    setNotes(heldBill.notes);
    setUpiId(heldBill.upiId);
    setHeldBillsState((current) => ({
      ...current,
      bills: current.bills.filter((bill) => bill.id !== billId),
    }));
    setErrorMsg('');
  };

  // Totals
  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  const discountAmount =
    discountType === 'percent'
      ? Number(((subtotal * (Number(discount) || 0)) / 100).toFixed(2))
      : Number(discount) || 0;
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(
    ((taxableAmount * (Number(gstRate) || 0)) / 100).toFixed(2)
  );
  const grandTotal = Math.max(0, taxableAmount + taxAmount);
  const matchingWalkinCustomer =
    !selectedCustomer && walkinPhone.trim()
      ? customers.find((customer) =>
          String(customer.phone).replace(/\D/g, '').slice(-10) ===
          walkinPhone.replace(/\D/g, '').slice(-10)
        ) || null
      : null;
  const paymentCustomer = selectedCustomer || matchingWalkinCustomer;
  const previousCreditBalance = getPositiveCreditBalance(paymentCustomer?.balance);
  const advanceBalance = Math.max(0, -(Number(paymentCustomer?.balance) || 0));
  const creditCashReceived = Number(paidAmount) || 0;
  const creditUpiReceived = Number(creditUpiAmount) || 0;
  const totalCreditPayment = creditCashReceived + creditUpiReceived;
  const creditAmountAfterPayments = Math.max(0, grandTotal - totalCreditPayment);
  const advanceUsed = Math.min(advanceBalance, creditAmountAfterPayments);
  const remainingAdvanceBalance = advanceBalance - advanceUsed;
  const newCreditAdded = Math.max(0, creditAmountAfterPayments - advanceUsed);
  const normalizedUpiId = upiId.trim();
  const isValidUpiId = UPI_ID_PATTERN.test(normalizedUpiId);
  const upiPaymentUri =
    isValidUpiId && grandTotal > 0
      ? `upi://pay?${new URLSearchParams({
          pa: normalizedUpiId,
          pn: user?.shopName || 'ShopSathi Store',
          am: grandTotal.toFixed(2),
          cu: 'INR',
          tn: 'ShopSathi bill',
        }).toString()}`
      : '';

  const handleCheckout = async () => {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg('Please add at least one product to the bill.');
      return;
    }

    const discountValue = Number(discount);
    if (
      !Number.isFinite(discountValue) ||
      discountValue < 0 ||
      (discountType === 'percent'
        ? discountValue > 100
        : discountAmount > subtotal)
    ) {
      setErrorMsg(
        discountType === 'percent'
          ? 'Discount percentage must be between 0 and 100.'
          : 'Discount cannot exceed the bill subtotal.'
      );
      return;
    }

    const gstRateValue = Number(gstRate);
    if (!Number.isFinite(gstRateValue) || gstRateValue < 0 || gstRateValue > 100) {
      setErrorMsg('GST percentage must be between 0 and 100.');
      return;
    }

    if (!selectedCustomer && walkinPhone.trim() && getIndianMobileError(walkinPhone)) {
      setWalkinPhoneError(getIndianMobileError(walkinPhone));
      setErrorMsg(getIndianMobileError(walkinPhone));
      return;
    }

    // Credit sales require a registered customer or a walk-in phone number to track the balance.
    if (paymentMethod === 'UDHAAR') {
      const hasIdentity = selectedCustomer || Boolean(walkinPhone.trim() && !getIndianMobileError(walkinPhone));
      if (!hasIdentity) {
        setErrorMsg(
          'For credit billing, enter a valid 10-digit mobile number, or select a registered customer.'
        );
        return;
      }
    }

    if (paymentMethod === 'UDHAAR') {
      if (
        !Number.isFinite(creditCashReceived) ||
        !Number.isFinite(creditUpiReceived) ||
        creditCashReceived < 0 ||
        creditUpiReceived < 0 ||
        totalCreditPayment > grandTotal
      ) {
        setErrorMsg('Cash and online payments must be non-negative and cannot exceed the bill total.');
        return;
      }
    }

    if (paymentMethod === 'SPLIT') {
      const hasIdentity = selectedCustomer || Boolean(walkinPhone.trim() && !getIndianMobileError(walkinPhone));
      if (!hasIdentity) {
        setErrorMsg(
          'For split payments with credit, enter a valid 10-digit mobile number, or select a registered customer.'
        );
        return;
      }
      const cashReceived = Number(splitCash) || 0;
      const upiReceived = Number(splitUpi) || 0;
      if (
        cashReceived < 0 ||
        upiReceived < 0 ||
        cashReceived + upiReceived > grandTotal
      ) {
        setErrorMsg('Cash and UPI payments cannot exceed the bill total.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        customerId: selectedCustomer ? selectedCustomer._id : null,
        customerName: selectedCustomer ? selectedCustomer.name : walkinName || 'Walk-in Customer',
        customerPhone: selectedCustomer ? selectedCustomer.phone : walkinPhone || '',
        items: cart,
        discount: discountAmount,
        tax: taxAmount,
        paymentMethod,
        paidAmount: paymentMethod === 'UDHAAR' ? totalCreditPayment : grandTotal,
        cashReceived: paymentMethod === 'UDHAAR'
          ? creditCashReceived
          : paymentMethod === 'SPLIT' ? Number(splitCash) || 0 : 0,
        upiReceived: paymentMethod === 'UDHAAR'
          ? creditUpiReceived
          : paymentMethod === 'SPLIT' ? Number(splitUpi) || 0 : 0,
        notes,
      };

      const res = await api.post('/bills', payload);
      setCreatedBill(res.data.data);

      // Reload customers list to reflect new balances
      api.get('/customers').then((cRes) => setCustomers(cRes.data.data || []));

      // Reset cart and fields
      setCart([]);
      setDiscount(0);
      setDiscountType('amount');
      setGstRate(0);
      setPaymentMethod('CASH');
      setPaidAmount('');
      setCreditUpiAmount('');
      setNotes('');
      setWalkinName('');
      setWalkinPhone('');
      setSelectedCustomer(null);
      setUpiId(user?.upiId || '');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to complete bill.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleShareWhatsApp = async (billToShare = createdBill, printOnly = false) => {
    if (!billToShare) return;
    setErrorMsg('');

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 16;
      const contentWidth = pageWidth - margin * 2;
      const formatAmount = (value) => `Rs. ${Number(value || 0).toFixed(2)}`;
      let y = 18;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(18);
      pdf.text(user?.shopName || 'ShopSathi Store', pageWidth / 2, y, {
        align: 'center',
      });
      y += 7;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(user?.shopAddress || 'Local Market', pageWidth / 2, y, {
        align: 'center',
      });
      y += 5;
      pdf.text(`Phone: ${user?.phone || '-'}`, pageWidth / 2, y, {
        align: 'center',
      });
      y += 5;

      if (user?.gstNumber) {
        pdf.text(`GSTIN: ${user.gstNumber}`, pageWidth / 2, y, {
          align: 'center',
        });
        y += 5;
      }

      pdf.setDrawColor(180);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 7;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.text('TAX INVOICE', margin, y);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.text(`Invoice: ${billToShare.invoiceNumber}`, pageWidth - margin, y, {
        align: 'right',
      });
      y += 6;
      pdf.text(
        `Date: ${new Date(billToShare.createdAt).toLocaleDateString('en-IN')}`,
        pageWidth - margin,
        y,
        { align: 'right' }
      );
      y += 8;

      pdf.setFont('helvetica', 'bold');
      pdf.text('Bill To:', margin, y);
      pdf.setFont('helvetica', 'normal');
      pdf.text(billToShare.customerName || 'Walk-in Customer', margin + 18, y);
      y += 5;
      if (billToShare.customerPhone) {
        pdf.text(`Phone: ${billToShare.customerPhone}`, margin + 18, y);
        y += 5;
      }
      y += 3;

      const tableTop = y;
      pdf.setFillColor(240, 253, 250);
      pdf.rect(margin, tableTop, contentWidth, 8, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9);
      pdf.text('Item', margin + 2, tableTop + 5.5);
      pdf.text('Qty', margin + contentWidth * 0.58, tableTop + 5.5);
      pdf.text('Rate', margin + contentWidth * 0.78, tableTop + 5.5, {
        align: 'right',
      });
      pdf.text('Amount', pageWidth - margin - 2, tableTop + 5.5, {
        align: 'right',
      });
      y = tableTop + 12;

      pdf.setFont('helvetica', 'normal');
      for (const item of billToShare.items) {
        if (y > 265) {
          pdf.addPage();
          y = 18;
        }

        const itemName = pdf.splitTextToSize(
          `${item.name} (${item.unit})`,
          contentWidth * 0.5
        );
        pdf.text(itemName, margin + 2, y);
        pdf.text(String(item.quantity), margin + contentWidth * 0.58, y);
        pdf.text(
          formatAmount(item.unitPrice),
          margin + contentWidth * 0.78,
          y,
          { align: 'right' }
        );
        pdf.text(formatAmount(item.total), pageWidth - margin - 2, y, {
          align: 'right',
        });
        y += Math.max(6, itemName.length * 4.5);
      }

      y += 2;
      pdf.setDrawColor(180);
      pdf.line(margin, y, pageWidth - margin, y);
      y += 7;

      const addSummaryLine = (label, value, bold = false) => {
        pdf.setFont('helvetica', bold ? 'bold' : 'normal');
        pdf.text(label, margin + contentWidth * 0.55, y);
        pdf.text(value, pageWidth - margin - 2, y, { align: 'right' });
        y += 6;
      };

      addSummaryLine('Subtotal', formatAmount(billToShare.subtotal));
      if (Number(billToShare.discount) > 0) {
        addSummaryLine(
          'Discount',
          `-${formatAmount(billToShare.discount)}`
        );
      }
      if (Number(billToShare.tax) > 0) {
        addSummaryLine('GST', formatAmount(billToShare.tax));
      }
      addSummaryLine(
        'TOTAL',
        formatAmount(billToShare.totalAmount),
        true
      );
      y += 1;
      addSummaryLine(
        'Payment Mode',
        formatPaymentMethod(billToShare.paymentMethod)
      );
      if (Number(billToShare.paidAmount) > 0) {
        addSummaryLine('Paid', formatAmount(billToShare.paidAmount));
      }
      if (Number(billToShare.cashReceived) > 0) {
        addSummaryLine('Cash Received', formatAmount(billToShare.cashReceived));
      }
      if (Number(billToShare.upiReceived) > 0) {
        addSummaryLine('UPI Received', formatAmount(billToShare.upiReceived));
      }
      if (Number(billToShare.creditAdded) > 0) {
        addSummaryLine('Added to Credit', formatAmount(billToShare.creditAdded));
      }
      if (Number(billToShare.advanceUsed) > 0) {
        addSummaryLine('Advance Used', formatAmount(billToShare.advanceUsed));
      }
      if (Number(billToShare.previousCreditBalance) > 0) {
        addSummaryLine('Previous Credit Balance', formatAmount(billToShare.previousCreditBalance));
      }
      if (billToShare.outstandingCreditBalance !== undefined) {
        addSummaryLine(
          'Total Outstanding Credit',
          formatAmount(billToShare.outstandingCreditBalance),
          true
        );
      }
      if (Number(billToShare.balanceDue) > 0) {
        addSummaryLine('Balance Due', formatAmount(billToShare.balanceDue));
      }
      if (billToShare.paymentStatus) {
        addSummaryLine('Payment Status', String(billToShare.paymentStatus).toUpperCase());
      }

      y += 8;
      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(9);
      pdf.text(
        user?.billFooterText || 'Thank you for shopping with us!',
        pageWidth / 2,
        y,
        { align: 'center' }
      );

      const fileName = `${billToShare.invoiceNumber || 'Bill'}-ShopSathi.pdf`;
      if (printOnly) {
        pdf.autoPrint();
        const printWindow = window.open(pdf.output('bloburl'), '_blank');
        if (!printWindow) {
          throw new Error('The print window was blocked.');
        }
        return;
      }

      const pdfBlob = pdf.output('blob');
      const phoneDigits = String(billToShare.customerPhone || '').replace(/\D/g, '');
      const whatsappNumber =
        phoneDigits.length === 10
          ? `91${phoneDigits}`
          : phoneDigits.length === 12 && phoneDigits.startsWith('91')
            ? phoneDigits
            : '';
      const cashText = Number(billToShare.cashReceived) > 0
        ? `; Cash: Rs. ${Number(billToShare.cashReceived).toFixed(2)}`
        : '';
      const upiText = Number(billToShare.upiReceived) > 0
        ? `; UPI: Rs. ${Number(billToShare.upiReceived).toFixed(2)}`
        : '';
      const creditText = Number(billToShare.creditAdded) > 0
        ? `; Credit Added: Rs. ${Number(billToShare.creditAdded).toFixed(2)}`
        : '';
      const advanceText = Number(billToShare.advanceUsed) > 0
        ? `; Advance Used: Rs. ${Number(billToShare.advanceUsed).toFixed(2)}`
        : '';
      const shareText = `Bill ${billToShare.invoiceNumber} from ${user?.shopName || 'ShopSathi Store'}; Total: Rs. ${Number(billToShare.totalAmount).toFixed(2)}${cashText}${upiText}${advanceText}${creditText}`;

      if (
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        typeof File === 'function'
      ) {
        try {
          const pdfFile = new File([pdfBlob], fileName, {
            type: 'application/pdf',
          });
          if (navigator.canShare({ files: [pdfFile] })) {
            await navigator.share({
              files: [pdfFile],
              title: `Bill ${billToShare.invoiceNumber}`,
              text: shareText,
            });
            return;
          }
        } catch (error) {
          if (error?.name === 'AbortError') return;
        }
      }

      pdf.save(fileName);
      const shareUrl = new URL(
        whatsappNumber ? `https://wa.me/${whatsappNumber}` : 'https://wa.me/'
      );
      shareUrl.searchParams.set(
        'text',
        `${shareText}. The PDF was downloaded as ${fileName}; please attach it before sending.`
      );
      const whatsappWindow = window.open(shareUrl.toString(), '_blank');
      if (!whatsappWindow) {
        setErrorMsg(
          `PDF downloaded as ${fileName}. Your browser blocked WhatsApp; open it and attach the downloaded PDF.`
        );
      } else {
        whatsappWindow.opener = null;
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error('Failed to create or share PDF bill:', error);
        setErrorMsg(
          printOnly
            ? 'Could not create or print the PDF bill. Please try again.'
            : 'Could not create or share the PDF bill. Please try again.'
        );
      }
    }
  };

  return (
    <PageContainer className="pb-36 pt-8 lg:pb-8">
      {/* Page Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100/70 text-emerald-700 ring-1 ring-emerald-200">
            <Receipt aria-hidden="true" className="h-6 w-6" />
          </span>
          <div>
            <h1 className="ui-page-title tracking-tight sm:text-3xl">
              POS Billing Counter
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create a bill, choose a payment method, and check out.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setBillHistorySearch('');
              setBillHistoryPage(1);
              setSelectedHistoryBill(null);
              setIsBillHistoryOpen(true);
            }}
            className="rounded-lg text-sm"
          >
            <Receipt className="w-4 h-4 text-emerald-600" />
            Bill History
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsAddCustomerOpen(true)}
            className="rounded-lg border-emerald-200 bg-emerald-50 text-sm text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100"
          >
            <UserPlus className="w-4 h-4 text-emerald-600" />
            New Customer
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setIsCustomItemOpen(true)}
            className="rounded-lg bg-slate-100 text-sm text-slate-700 hover:bg-slate-200"
          >
            <Plus className="w-4 h-4" />
            Custom Loose Item
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-base text-red-700" role="alert">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {heldBillsStorageKey && !heldBillsReady && !errorMsg && (
        <div
          className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2"
          role="status"
          aria-label="Loading held bills"
        >
          {[0, 1].map((row) => (
            <div key={row} className="rounded-xl border border-amber-100 bg-amber-50/50 p-4">
              <div className="h-4 w-2/3 animate-pulse rounded bg-amber-100" />
              <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-amber-100" />
            </div>
          ))}
        </div>
      )}

      {heldBills.length > 0 && (
        <section className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-950">Held Bills ({heldBills.length})</h2>
            <p className="text-[11px] text-amber-800">
              Kept in this browser tab until it is closed.
            </p>
          </div>
          <div className="space-y-2">
            {heldBills.map((bill) => {
              const billSubtotal = bill.cart.reduce(
                (sum, item) => sum + Number(item.total),
                0
              );
              const billDiscountAmount =
                bill.discountType === 'percent'
                  ? Number(
                      ((billSubtotal * (Number(bill.discount) || 0)) / 100).toFixed(2)
                    )
                  : Number(bill.discount) || 0;
              const billTaxableAmount = Math.max(0, billSubtotal - billDiscountAmount);
              const billTaxAmount = Number(
                ((billTaxableAmount * (Number(bill.gstRate) || 0)) / 100).toFixed(2)
              );
              const billTotal = billTaxableAmount + billTaxAmount;
              const customerName =
                bill.selectedCustomer?.name || bill.walkinName || 'Walk-in Customer';

              return (
                <div
                  key={bill.id}
                  className="flex flex-col gap-2 rounded-xl border border-amber-100 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-xs text-slate-700">
                    <p className="font-bold">{customerName}</p>
                    <p className="text-slate-500">
                      {bill.cart.length} item(s) · ₹{billTotal.toFixed(2)} ·{' '}
                      {new Date(bill.heldAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleResumeHeldBill(bill.id)}
                    disabled={!heldBillsReady || cart.length > 0}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </button>
                </div>
              );
            })}
          </div>
          {cart.length > 0 && (
            <p className="mt-2 text-[11px] text-amber-800">
              Hold the current cart before resuming a held bill.
            </p>
          )}
        </section>
      )}

      {/* Main POS Layout */}
      <div className="grid grid-cols-1 gap-6 pb-4 lg:grid-cols-12 lg:pb-0">
        {/* Left 7 Columns: Product Selection Catalog */}
        <div className="space-y-4 lg:col-span-7">
          {/* Customer Selection Card */}
          <Card className="p-4">
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                  <User aria-hidden="true" className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-slate-900">Customer Details</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Choose a saved customer or enter walk-in details.</p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddCustomerOpen(true)}
                className="shrink-0 rounded-lg border-blue-100 bg-blue-50 px-3 text-sm text-blue-800 hover:border-blue-200 hover:bg-blue-100"
              >
                <Plus aria-hidden="true" className="h-4 w-4" /> Quick Add
              </Button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="ui-field-label mb-1.5 block">
                  Select Registered Customer
                </label>
                <select
                  value={selectedCustomer ? selectedCustomer._id : ''}
                  onChange={(e) => {
                    const cust = customers.find((c) => c._id === e.target.value);
                    setSelectedCustomer(cust || null);
                    setErrorMsg('');
                  }}
                  className="ui-input bg-white"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                        {c.name} ({c.phone}) - {Number(c.balance) > 0 ? 'Credit Balance' : 'Advance Balance'}: ₹{Math.abs(Number(c.balance) || 0).toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCustomer ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                  <div className="min-w-0">
                    <div className="font-bold text-base">{selectedCustomer.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span>Phone: {selectedCustomer.phone}</span>
                      <span className="font-bold">
                        {Number(selectedCustomer.balance) > 0
                          ? `Current Credit Balance: ₹${Number(selectedCustomer.balance).toFixed(2)}`
                          : Number(selectedCustomer.balance) < 0
                            ? `Advance Balance: ₹${Math.abs(Number(selectedCustomer.balance)).toFixed(2)}`
                            : 'No Outstanding Credit'}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSelectedCustomer(null)}
                    className="shrink-0 text-sm"
                  >
                    Change
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="ui-field-label mb-1.5 block">
                      Customer Name
                    </label>
                    <Input
                      id="billing-customer-name"
                      type="text"
                      value={walkinName}
                      onChange={(e) => setWalkinName(e.target.value)}
                      data-enter-next="billing-customer-phone"
                      onKeyDown={focusNextBillingField}
                      placeholder="e.g. Ramesh Kumar"
                    />
                  </div>

                  <div>
                    <label className="ui-field-label mb-1.5 block">
                      Mobile Number (Required for credit)
                    </label>
                    <Input
                      id="billing-customer-phone"
                      type="tel"
                      value={walkinPhone}
                      onChange={(e) => {
                        const value = e.target.value;
                        setWalkinPhone(value);
                        setWalkinPhoneError(value.trim() ? getIndianMobileError(value) : '');
                      }}
                      data-enter-next="billing-product-search"
                      onKeyDown={focusNextBillingField}
                      placeholder="e.g. 9876543210"
                      aria-invalid={Boolean(walkinPhoneError)}
                      className="font-mono"
                    />
                    {walkinPhoneError && (
                      <p className="mt-1 text-sm text-red-600" role="alert">{walkinPhoneError}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Product Catalog Picker */}
          <Card className="p-4">
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="billing-product-search"
                type="text"
                value={searchProduct}
                onChange={(e) => setSearchProduct(e.target.value)}
                data-enter-next="billing-discount"
                onKeyDown={focusNextBillingField}
                placeholder="Search items by name, barcode, or category..."
                className="pl-10 pr-4"
              />
            </div>

            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-sm font-bold text-slate-700">Products</span>
              <span className="text-xs font-medium text-slate-400">
                {filteredProducts.length} {filteredProducts.length === 1 ? 'product' : 'products'}
              </span>
            </div>

            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {filteredProducts.length === 0 ? (
                <div className="ui-empty-state">
                  <div className="ui-empty-state-icon">
                    <ShoppingBag aria-hidden="true" className="h-6 w-6" />
                  </div>
                  <p className="text-base text-slate-600">
                    No matching products. Add items from the Inventory page.
                  </p>
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const inCartItem = cart.find((item) => item.productId === p._id);
                  return (
                    <div
                      key={p._id}
                      onClick={() => handleAddToCart(p)}
                      className="group flex min-h-20 cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 transition hover:border-emerald-300 hover:bg-emerald-50/40 hover:shadow-sm"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900 group-hover:text-emerald-900">
                          {p.name}
                        </div>
                        <div className="ui-number mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-emerald-700">
                            ₹{Number(p.sellingPrice).toFixed(2)} / {p.unit}
                          </span>
                          <span
                            className={
                              p.stock <= p.lowStockThreshold
                                ? 'rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700'
                                : 'rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600'
                            }
                          >
                            Stock {p.stock} {p.unit}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {inCartItem && (
                          <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-800">
                            In bill · {inCartItem.quantity}
                          </span>
                        )}
                        <Button
                          type="button"
                          variant="primary"
                          className="min-h-11 shrink-0 gap-1.5 px-3 text-sm"
                        >
                          <Plus aria-hidden="true" className="h-4 w-4" />
                          Add
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </div>

        {/* Right 5 Columns: Cart & Checkout Summary */}
        <div className="lg:col-span-5">
          <Card className="flex h-full flex-col p-5">
            <h2 className="ui-section-title flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50">
                  <ShoppingBag aria-hidden="true" className="h-5 w-5 text-emerald-700" />
                </span>
                Current Bill
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                {cart.length} {cart.length === 1 ? 'item' : 'items'}
              </span>
            </h2>

            {/* Cart Items List */}
            <div className="my-3 max-h-[300px] flex-1 space-y-2 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200">
                    <ShoppingBag aria-hidden="true" className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-sm font-bold text-slate-800">
                    No items in this bill yet
                  </p>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                    Choose a product from the catalog to begin. You can adjust quantities before checkout.
                  </p>
                </div>
              ) : (
                cart.map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-emerald-200">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-slate-900">
                          {item.name}
                        </div>
                        <div className="ui-number mt-0.5 text-xs text-slate-500">
                          ₹{item.unitPrice.toFixed(2)} × {item.quantity}
                        </div>
                      </div>
                      <div className="ui-number shrink-0 text-right text-sm font-extrabold text-slate-900">
                        ₹{item.total.toFixed(2)}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleUpdateQty(idx, -1)}
                          aria-label={`Decrease ${item.name} quantity`}
                          className="h-11 min-h-[44px] w-11 p-0"
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <EditableQuantity
                          name={item.name}
                          quantity={item.quantity}
                          onCommit={(newQty) => handleSetQty(idx, newQty)}
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleUpdateQty(idx, 1)}
                          aria-label={`Increase ${item.name} quantity`}
                          className="h-11 min-h-[44px] w-11 p-0"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label={`Remove ${item.name} from bill`}
                        className="min-h-[44px] min-w-[44px] shrink-0 p-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    {item.productId && item.quantity > item.stock && (
                      <div
                        role="status"
                        className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs font-medium text-amber-800"
                      >
                        <AlertCircle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Out of stock — exceeds available stock by{' '}
                          {(item.quantity - item.stock).toLocaleString('en-IN', { maximumFractionDigits: 2 })}{' '}
                          {item.unit} ({item.stock} available).
                        </span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Bill Summary Calculations */}
            <div className="space-y-2 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between font-bold text-slate-900">
                <span>Subtotal:</span>
                <span className="ui-number font-bold">₹{subtotal.toFixed(2)}</span>
              </div>

              <div className="flex items-center justify-between text-slate-600">
                <span>Discount:</span>
                <div className="flex items-center gap-1">
                  <select
                    aria-label="Discount type"
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value)}
                    className="ui-input w-14 px-1 text-center text-sm font-bold"
                  >
                    <option value="amount">₹</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    id="billing-discount"
                    type="number"
                    min="0"
                    max={discountType === 'percent' ? 100 : subtotal}
                    step="0.01"
                    value={discount}
                    aria-label={discountType === 'percent' ? 'Discount percent' : 'Discount amount'}
                    onChange={(e) => setDiscount(e.target.value)}
                    data-enter-next="billing-gst-rate"
                    onKeyDown={focusNextBillingField}
                    className="ui-input w-20 px-2 text-right text-sm font-bold"
                  />
                </div>
              </div>
              {discountType === 'percent' && (
                <p className="text-right text-xs text-slate-500">
                  Discount amount: ₹{discountAmount.toFixed(2)}
                </p>
              )}

              <div className="flex items-center justify-between text-slate-600">
                <label htmlFor="billing-gst-rate">GST (%):</label>
                <input
                  id="billing-gst-rate"
                  aria-label="GST percentage"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  onKeyDown={focusNextBillingField}
                  className="ui-input w-20 px-2 text-right text-sm font-bold"
                />
              </div>
              {taxAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>GST amount:</span>
                  <span className="ui-number font-semibold text-slate-900">₹{taxAmount.toFixed(2)}</span>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-3 text-base font-extrabold text-slate-900">
                <span>Grand Total:</span>
                <span className="ui-number text-2xl font-black text-emerald-700 sm:text-3xl">
                  ₹{grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="mb-2">
                <p className="ui-field-label">Payment Method</p>
                <p className="mt-0.5 text-xs text-slate-500">Choose how the customer pays.</p>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'CASH'}
                  onClick={() => {
                    setPaymentMethod('CASH');
                    setErrorMsg('');
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:text-sm ${
                    paymentMethod === 'CASH'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/40'
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    paymentMethod === 'CASH' ? 'bg-white text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <IndianRupee aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span>Cash</span>
                  <span className="text-[10px] font-medium opacity-70">In person</span>
                </button>

                <button
                  type="button"
                  aria-pressed={paymentMethod === 'SPLIT'}
                  onClick={() => {
                    setPaymentMethod('SPLIT');
                    setErrorMsg('');
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 sm:text-sm ${
                    paymentMethod === 'SPLIT'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-200 hover:bg-indigo-50/40'
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    paymentMethod === 'SPLIT' ? 'bg-white text-indigo-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <CreditCard aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span>Split Payment</span>
                  <span className="text-[10px] font-medium opacity-70">Cash / UPI + credit</span>
                </button>

                <button
                  type="button"
                  aria-pressed={paymentMethod === 'UPI'}
                  onClick={() => {
                    setPaymentMethod('UPI');
                    setErrorMsg('');
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:text-sm ${
                    paymentMethod === 'UPI'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/40'
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    paymentMethod === 'UPI' ? 'bg-white text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <QrCode aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span>UPI / QR</span>
                  <span className="text-[10px] font-medium opacity-70">Scan & pay</span>
                </button>

                <button
                  type="button"
                  aria-pressed={paymentMethod === 'UDHAAR'}
                  onClick={() => {
                    setPaymentMethod('UDHAAR');
                    setErrorMsg('');
                  }}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-bold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 sm:text-sm ${
                    paymentMethod === 'UDHAAR'
                      ? 'border-amber-600 bg-amber-50 text-amber-900 ring-2 ring-amber-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-amber-200 hover:bg-amber-50/40'
                  }`}
                >
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    paymentMethod === 'UDHAAR' ? 'bg-white text-amber-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    <BookOpen aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span className="text-center">Customer Credit</span>
                  <span className="text-[10px] font-medium opacity-70">Add to ledger</span>
                </button>
              </div>

              {paymentMethod === 'UDHAAR' && (
                <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="space-y-2">
                      <label className="ui-field-label">
                        Cash Received
                        <Input
                          type="number"
                          min="0"
                          max={grandTotal}
                          step="0.01"
                          value={paidAmount}
                          onChange={(e) => setPaidAmount(e.target.value)}
                          placeholder="0.00"
                          className="mt-1"
                        />
                      </label>
                      <label className="ui-field-label">
                        Online / UPI Received
                        <Input
                          type="number"
                          min="0"
                          max={grandTotal}
                          step="0.01"
                          value={creditUpiAmount}
                          onChange={(e) => setCreditUpiAmount(e.target.value)}
                          placeholder="0.00"
                          className="mt-1"
                        />
                      </label>
                    </div>
                    <div className="space-y-1.5 rounded-lg bg-white p-2.5 text-xs">
                      <div className="flex justify-between gap-3">
                        <span>Previous Credit Balance</span>
                        <strong>₹{previousCreditBalance.toFixed(2)}</strong>
                      </div>
                      {advanceBalance > 0 && (
                        <div className="flex justify-between gap-3 text-emerald-700">
                          <span>Advance Balance</span>
                          <strong>₹{advanceBalance.toFixed(2)}</strong>
                        </div>
                      )}
                      <div className="flex justify-between gap-3">
                        <span>Total Bill Amount</span>
                        <strong>₹{grandTotal.toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Cash Received</span>
                        <strong>₹{creditCashReceived.toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Online / UPI Received</span>
                        <strong>₹{creditUpiReceived.toFixed(2)}</strong>
                      </div>
                      {advanceUsed > 0 && (
                        <div className="flex justify-between gap-3 text-emerald-700">
                          <span>Advance Used</span>
                          <strong>₹{advanceUsed.toFixed(2)}</strong>
                        </div>
                      )}
                      {remainingAdvanceBalance > 0 && (
                        <div className="flex justify-between gap-3 text-emerald-700">
                          <span>Remaining Advance Balance</span>
                          <strong>₹{remainingAdvanceBalance.toFixed(2)}</strong>
                        </div>
                      )}
                      <div className="flex justify-between gap-3 text-amber-800">
                        <span>New Credit Added</span>
                        <strong>₹{newCreditAdded.toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5 text-sm">
                        <span className="font-semibold">Total Outstanding Credit</span>
                        <strong>₹{(previousCreditBalance + newCreditAdded).toFixed(2)}</strong>
                      </div>
                    </div>
                  </div>
                  {paymentCustomer ? (
                    <>
                      <p className="mt-2 text-xs">
                        Adding <strong>₹{newCreditAdded.toFixed(2)}</strong> to{' '}
                        <strong>{paymentCustomer.name}</strong>'s credit ledger.
                      </p>
                    </>
                  ) : walkinPhone ? (
                    <>
                      <p className="mt-2 text-xs">
                        Customer with mobile <strong>{walkinPhone}</strong> will be automatically added
                        to the customer ledger as <strong>₹{newCreditAdded.toFixed(2)}</strong> in credit.
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 rounded-lg border border-amber-300 bg-white p-2 text-xs font-semibold">
                      ⚠️ Please select a customer or enter a valid mobile number to add this credit.
                    </p>
                  )}
                </div>
              )}

              {paymentMethod === 'SPLIT' && (
                <div className="mt-2.5 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="ui-field-label">
                      Cash Received
                      <Input
                        type="number"
                        min="0"
                        max={grandTotal}
                        step="0.01"
                        value={splitCash}
                        onChange={(e) => setSplitCash(e.target.value)}
                        placeholder="0.00"
                        className="mt-1"
                      />
                    </label>
                    <label className="ui-field-label">
                      UPI Received
                      <Input
                        type="number"
                        min="0"
                        max={grandTotal}
                        step="0.01"
                        value={splitUpi}
                        onChange={(e) => setSplitUpi(e.target.value)}
                        placeholder="0.00"
                        className="mt-1"
                      />
                    </label>
                    <div className="space-y-1.5 rounded-lg bg-white p-2.5 text-xs">
                      <div className="flex justify-between gap-3">
                        <span>Previous Credit Balance</span>
                        <strong>₹{previousCreditBalance.toFixed(2)}</strong>
                      </div>
                      {advanceBalance > 0 && (
                        <div className="flex justify-between gap-3 text-emerald-700">
                          <span>Advance Balance</span>
                          <strong>₹{advanceBalance.toFixed(2)}</strong>
                        </div>
                      )}
                      <div className="flex justify-between gap-3">
                        <span>Total Bill Amount</span>
                        <strong>₹{grandTotal.toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>Cash Received</span>
                        <strong>₹{(Number(splitCash) || 0).toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span>UPI Received</span>
                        <strong>₹{(Number(splitUpi) || 0).toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3 text-indigo-800">
                        <span>New Credit Added</span>
                        <strong>₹{Math.max(0, grandTotal - (Number(splitCash) || 0) - (Number(splitUpi) || 0)).toFixed(2)}</strong>
                      </div>
                      <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5 text-sm">
                        <span className="font-semibold">Total Outstanding Credit</span>
                        <strong>₹{(previousCreditBalance + Math.max(0, grandTotal - (Number(splitCash) || 0) - (Number(splitUpi) || 0))).toFixed(2)}</strong>
                      </div>
                    </div>
                  </div>
                  {!(paymentCustomer || (walkinPhone && !getIndianMobileError(walkinPhone))) && (
                    <p className="mt-2 rounded-lg border border-indigo-300 bg-white p-2 text-xs font-semibold">
                      ⚠️ Please select a customer or enter a valid mobile number to add this credit.
                    </p>
                  )}
                </div>
              )}

              {paymentMethod === 'UPI' && (
                <div className="mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <label
                    htmlFor="upi-id"
                    className="ui-field-label mb-1.5 block"
                  >
                    Store UPI ID
                  </label>
                  <Input
                    id="upi-id"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="shopname@upi"
                    autoComplete="off"
                    aria-invalid={Boolean(normalizedUpiId && !isValidUpiId)}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {user?.upiId
                      ? 'Prefilled from Store Settings; changes apply to this bill only.'
                      : user?.role === 'owner'
                        ? 'Used for this bill only; save a default in Store Settings if needed.'
                        : 'Used for this bill only; ask the shop owner to set a default.'}
                  </p>
                  {normalizedUpiId && !isValidUpiId && (
                    <p className="mt-1 text-sm text-red-600" role="alert">
                      Enter a valid UPI ID, for example shopname@upi.
                    </p>
                  )}
                  {upiPaymentUri && (
                    <div className="mt-3 flex flex-col items-center gap-2 rounded-lg bg-white p-3">
                      <QRCodeSVG
                        value={upiPaymentUri}
                        size={160}
                        level="M"
                        includeMargin
                        title={`UPI payment QR for ₹${grandTotal.toFixed(2)}`}
                      />
                      <p className="text-sm font-bold text-slate-800">
                        Scan to pay ₹{grandTotal.toFixed(2)}
                      </p>
                    </div>
                  )}
                  <p className="mt-2 text-xs text-amber-800">
                    Verify payment in your UPI app before completing the bill. ShopSathi cannot confirm UPI transfers.
                  </p>
                </div>
              )}
            </div>

            {/* Complete Bill Button */}
            <div className="fixed inset-x-0 bottom-0 z-40 mt-5 flex flex-col gap-2 rounded-t-2xl border-t border-slate-200 bg-white/95 p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur lg:static lg:inset-auto lg:z-auto lg:mt-5 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:pb-0 lg:shadow-none lg:backdrop-blur-none">
              <Button
                type="button"
                variant="secondary"
                onClick={handleHoldBill}
                disabled={isSubmitting || cart.length === 0 || !heldBillsReady}
                className="min-h-11 w-full rounded-xl border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:opacity-100 disabled:shadow-none"
              >
                <Pause aria-hidden="true" className="h-4 w-4" />
                Hold Bill
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleCheckout}
                disabled={isSubmitting || cart.length === 0}
                className="min-h-12 w-full rounded-xl text-base shadow-sm disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-600 disabled:opacity-100 disabled:shadow-none"
              >
                {isSubmitting ? (
                  'Saving Bill...'
                ) : (
                  <>
                    <Printer aria-hidden="true" className="w-4 h-4" />
                    Complete Bill (₹{grandTotal.toFixed(2)})
                  </>
                )}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {isBillHistoryOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <section className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Bill History</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Search invoices or customers and select a bill to view its details.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bill history"
                onClick={() => setIsBillHistoryOpen(false)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-4">
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search bill history"
                  value={billHistorySearch}
                  onChange={(event) => {
                    setBillHistorySearch(event.target.value);
                    setBillHistoryPage(1);
                    setSelectedHistoryBill(null);
                  }}
                  placeholder="Search invoice, customer name, or phone..."
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {billHistoryError && (
                <p className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700" role="alert">
                  {billHistoryError}
                </p>
              )}

              {isBillHistoryLoading ? (
                <div className="space-y-2 py-4" role="status" aria-label="Loading bill history">
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-3"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                      </div>
                      <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : billHistoryError ? null : billHistory.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No matching bills found.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
                  {billHistory.map((bill) => (
                    <button
                      key={bill._id}
                      type="button"
                      aria-pressed={selectedHistoryBill?._id === bill._id}
                      onClick={() => setSelectedHistoryBill(bill)}
                      className={`flex w-full items-center justify-between gap-3 p-3 text-left transition hover:bg-slate-50 ${
                        selectedHistoryBill?._id === bill._id ? 'bg-emerald-50' : 'bg-white'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-slate-900">
                          {bill.invoiceNumber} · {bill.customerName || 'Walk-in Customer'}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {new Date(bill.createdAt).toLocaleString('en-IN')} · {formatPaymentMethod(bill.paymentMethod)}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-extrabold text-slate-900">
                        ₹{Number(bill.totalAmount || 0).toFixed(2)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                <span>
                  {billHistoryTotal} bill(s) · Page {billHistoryPage} of{' '}
                  {Math.max(1, Math.ceil(billHistoryTotal / BILL_HISTORY_PAGE_SIZE))}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={billHistoryPage <= 1 || isBillHistoryLoading}
                    onClick={() => {
                      setSelectedHistoryBill(null);
                      setBillHistoryPage((page) => page - 1);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={
                      billHistoryPage >=
                        Math.max(1, Math.ceil(billHistoryTotal / BILL_HISTORY_PAGE_SIZE)) ||
                      isBillHistoryLoading
                    }
                    onClick={() => {
                      setSelectedHistoryBill(null);
                      setBillHistoryPage((page) => page + 1);
                    }}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>

              {selectedHistoryBill && (
                <section className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/50 p-4">
                  <h3 className="text-sm font-bold text-slate-900">
                    {selectedHistoryBill.invoiceNumber} ·{' '}
                    {selectedHistoryBill.customerName || 'Walk-in Customer'}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {new Date(selectedHistoryBill.createdAt).toLocaleString('en-IN')}
                    {selectedHistoryBill.customerPhone
                      ? ` · ${selectedHistoryBill.customerPhone}`
                      : ''}
                  </p>
                  <div className="mt-3 divide-y divide-emerald-100">
                    {(Array.isArray(selectedHistoryBill.items) ? selectedHistoryBill.items : []).map(
                      (item, index) => (
                        <div key={`${item.name}-${index}`} className="flex justify-between gap-3 py-2 text-xs">
                          <span className="text-slate-700">
                            {item.name} · {item.quantity} {item.unit}
                          </span>
                          <span className="shrink-0 font-semibold text-slate-900">
                            ₹{Number(item.total || 0).toFixed(2)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                  <div className="mt-2 space-y-1 border-t border-emerald-100 pt-2 text-xs">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>₹{Number(selectedHistoryBill.subtotal || 0).toFixed(2)}</span>
                    </div>
                    {Number(selectedHistoryBill.discount) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span>-₹{Number(selectedHistoryBill.discount).toFixed(2)}</span>
                      </div>
                    )}
                    {Number(selectedHistoryBill.tax) > 0 && (
                      <div className="flex justify-between">
                        <span>GST</span>
                        <span>₹{Number(selectedHistoryBill.tax).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>Total · {formatPaymentMethod(selectedHistoryBill.paymentMethod)}</span>
                      <span>₹{Number(selectedHistoryBill.totalAmount || 0).toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleShareWhatsApp(selectedHistoryBill)}
                      aria-label="Share bill on WhatsApp"
                      className="flex-1 rounded-xl bg-green-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-green-700"
                    >
                      <MessageCircle aria-hidden="true" className="mr-1.5 inline h-3.5 w-3.5" />
                      Share Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareWhatsApp(selectedHistoryBill, true)}
                      aria-label="Print bill"
                      className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                    >
                      <Printer aria-hidden="true" className="mr-1.5 inline h-3.5 w-3.5" />
                      Print Bill
                    </button>
                  </div>
                </section>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {isAddCustomerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-sm p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                Add Customer
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsAddCustomerOpen(false)}
                aria-label="Close add customer"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-400 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form onSubmit={handleQuickAddCustomer} className="mt-4 space-y-4">
              <div>
                <label htmlFor="billing-quick-customer-name" className="ui-field-label mb-1.5 block">
                  Customer Name *
                </label>
                <Input
                  id="billing-quick-customer-name"
                  type="text"
                  required
                  autoFocus
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="e.g. Ramesh Kumar"
                />
              </div>

              <div>
                <label htmlFor="billing-quick-customer-phone" className="ui-field-label mb-1.5 block">
                  Mobile Number * (10 Digits)
                </label>
                <Input
                  id="billing-quick-customer-phone"
                  type="tel"
                  required
                  value={newCustPhone}
                  onChange={(e) => {
                    setNewCustPhone(e.target.value);
                    setNewCustPhoneError('');
                  }}
                  placeholder="e.g. 9876543210"
                  aria-invalid={Boolean(newCustPhoneError)}
                  className="font-mono"
                />
                {newCustPhoneError && (
                  <p className="mt-1 text-sm text-red-600" role="alert">{newCustPhoneError}</p>
                )}
              </div>

              <div>
                <label htmlFor="billing-quick-customer-address" className="ui-field-label mb-1.5 block">
                  Address / Locality (Optional)
                </label>
                <Input
                  id="billing-quick-customer-address"
                  type="text"
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="e.g. Ward No. 3, Near Temple"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsAddCustomerOpen(false)}
                  className="text-sm"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingCustomer}
                  className="text-sm"
                >
                  {isSavingCustomer ? 'Saving...' : 'Save & Select'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Bill Receipt Modal (Printable) */}
      {createdBill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl border border-slate-200 p-6 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Bill Generated
              </span>
              <button
                onClick={() => setCreatedBill(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thermal / Paper Receipt Layout */}
            <div id="printable-receipt" className="my-4 font-mono text-xs text-slate-800 space-y-2">
              <div className="text-center pb-2 border-b border-dashed border-slate-300">
                {user?.shopLogoUrl && (
                  <img
                    src={user.shopLogoUrl}
                    alt="Shop logo"
                    referrerPolicy="no-referrer"
                    className="mx-auto mb-2 max-h-14 max-w-full object-contain"
                  />
                )}
                <div className="font-extrabold text-sm uppercase">
                  {user?.shopName || 'ShopSathi Store'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {user?.shopAddress || 'Local Market'}
                </div>
                <div className="text-[10px] text-slate-500">Phone: {user?.phone}</div>
                {user?.gstNumber && (
                  <div className="text-[10px] text-slate-500">GSTIN: {user.gstNumber}</div>
                )}
                <div className="text-[10px] text-slate-500 mt-1">
                  Inv: {createdBill.invoiceNumber} •{' '}
                  {new Date(createdBill.createdAt).toLocaleDateString('en-IN')}
                </div>
              </div>

              <div className="text-[11px] pb-1 border-b border-dashed border-slate-200">
                Customer: <strong>{createdBill.customerName}</strong>
                {createdBill.customerPhone && <span> ({createdBill.customerPhone})</span>}
              </div>

              {/* Items */}
              <div className="space-y-1.5 py-1">
                {createdBill.items.map((it, i) => (
                  <div key={i} className="flex justify-between text-[11px]">
                    <span className="truncate pr-2">
                      {it.name} ({it.quantity} {it.unit})
                    </span>
                    <span className="shrink-0">₹{it.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-dashed border-slate-300 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>₹{createdBill.subtotal.toFixed(2)}</span>
                </div>
                {createdBill.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount:</span>
                    <span>-₹{createdBill.discount.toFixed(2)}</span>
                  </div>
                )}
                {createdBill.tax > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>GST:</span>
                    <span>₹{createdBill.tax.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-slate-200">
                  <span>TOTAL:</span>
                  <span>₹{createdBill.totalAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Payment Mode:</span>
                  <span className="font-bold uppercase">{formatPaymentMethod(createdBill.paymentMethod)}</span>
                </div>
                {Number(createdBill.cashReceived) > 0 && (
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>Cash Received:</span>
                    <span className="font-bold">₹{createdBill.cashReceived.toFixed(2)}</span>
                  </div>
                )}
                {Number(createdBill.upiReceived) > 0 && (
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>UPI Received:</span>
                    <span className="font-bold">₹{createdBill.upiReceived.toFixed(2)}</span>
                  </div>
                )}
                {Number(createdBill.advanceUsed) > 0 && (
                  <div className="flex justify-between text-[10px] text-emerald-700">
                    <span>Advance Used:</span>
                    <span className="font-bold">₹{createdBill.advanceUsed.toFixed(2)}</span>
                  </div>
                )}
                {Number(createdBill.creditAdded) > 0 && (
                  <div className="flex justify-between text-[10px] text-amber-700">
                    <span>Added to Credit:</span>
                    <span className="font-bold">₹{createdBill.creditAdded.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <div className="text-center pt-3 text-[10px] text-slate-400">
                {user?.billFooterText || '*** Dhanyawaad! Phir Aayein 🙏 ***'}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
              <div className="flex gap-2">
                <button
                  onClick={handlePrint}
                  className="flex-1 py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Bill
                </button>
                <button
                  onClick={() => handleShareWhatsApp()}
                  aria-label="Share bill on WhatsApp"
                  className="flex-1 py-2 px-3 bg-green-600 hover:bg-green-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Share PDF on WhatsApp
                </button>
              </div>
              <button
                onClick={() => setCreatedBill(null)}
                className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition"
              >
                Done (New Bill)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Loose Item Modal */}
      {isCustomItemOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Add Custom Loose Item</h3>
              <button
                onClick={() => setIsCustomItemOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomItem} className="space-y-3 mt-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                  Item Description *
                </label>
                <input
                  type="text"
                  required
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                  placeholder="e.g. Loose Sugar (500g)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={customItemQty}
                    onChange={(e) => setCustomItemQty(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCustomItemOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm"
                >
                  Add to Cart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageContainer>
  );
};

export default Billing;
