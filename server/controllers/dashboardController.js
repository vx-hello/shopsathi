const Bill = require('../models/Bill');
const redactBillPurchasePrices = require('../utils/redactBillPurchasePrices');
const Customer = require('../models/Customer');
const Product = require('../models/Product');
const LedgerEntry = require('../models/LedgerEntry');
const escapeRegex = require('../utils/escapeRegex');
const User = require('../models/User');
const getOwnerId = require('../utils/getOwnerId');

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

const getIndiaSalesDateRange = (days = 7, startDate) => {
  const today = getIndiaDateKey(new Date());
  const rangeStart = startDate || shiftDateKey(today, -(days - 1));
  const dates = Array.from({ length: days }, (_, index) => shiftDateKey(rangeStart, index));

  return {
    dates,
    start: new Date(`${rangeStart}T00:00:00.000+05:30`),
    end: new Date(`${shiftDateKey(dates[days - 1], 1)}T00:00:00.000+05:30`),
  };
};

const isValidDateKey = (dateKey) => {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const timestamp = Date.parse(`${dateKey}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === dateKey;
};

const calculateTrackedProductGrossProfit = (bills) => {
  const profit = bills.reduce((totalProfit, bill) => {
    let trackedRevenue = 0;
    let trackedCost = 0;

    for (const item of bill.items || []) {
      const quantity = Number(item.quantity);
      const purchasePrice = Number(item.purchasePrice);
      const itemTotal = Number(item.total);
      if (
        !item.product ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(purchasePrice) ||
        purchasePrice <= 0 ||
        !Number.isFinite(itemTotal) ||
        itemTotal < 0
      ) {
        continue;
      }

      trackedRevenue += itemTotal;
      trackedCost += purchasePrice * quantity;
    }

    const subtotal = Number(bill.subtotal);
    const discount = Number(bill.discount) || 0;
    const discountShare =
      Number.isFinite(subtotal) && subtotal > 0
        ? discount * (trackedRevenue / subtotal)
        : 0;

    return totalProfit + trackedRevenue - trackedCost - discountShare;
  }, 0);

  return Math.round((profit + Number.EPSILON) * 100) / 100;
};

// @desc    Get live dashboard analytics & summary cards with strict Role-Based Access
// @route   GET /api/dashboard/stats
// @access  Private
const getDashboardStats = async (req, res, next) => {
  try {
    const requestedDays = req.query.days;
    const requestedStartDate = req.query.startDate;
    const requestedEndDate = req.query.endDate;
    let chartDays = 7;
    let chartStartDate;

    if (requestedStartDate !== undefined || requestedEndDate !== undefined) {
      const today = getIndiaDateKey(new Date());
      const startTimestamp = isValidDateKey(requestedStartDate)
        ? Date.parse(`${requestedStartDate}T00:00:00.000Z`)
        : NaN;
      const endTimestamp = isValidDateKey(requestedEndDate)
        ? Date.parse(`${requestedEndDate}T00:00:00.000Z`)
        : NaN;
      const rangeDays = (endTimestamp - startTimestamp) / 86400000 + 1;

      if (
        requestedDays !== undefined ||
        !Number.isFinite(startTimestamp) ||
        !Number.isFinite(endTimestamp) ||
        requestedStartDate > requestedEndDate ||
        requestedEndDate > today ||
        rangeDays > 30
      ) {
        return res.status(400).json({
          success: false,
          message: 'Choose a valid sales date range of up to 30 days ending today or earlier.',
        });
      }

      chartDays = rangeDays;
      chartStartDate = requestedStartDate;
    } else if (requestedDays !== undefined) {
      const parsedDays = Number(requestedDays);
      if (
        typeof requestedDays !== 'string' ||
        !/^\d+$/.test(requestedDays) ||
        !Number.isInteger(parsedDays) ||
        parsedDays < 1 ||
        parsedDays > 30
      ) {
        return res.status(400).json({
          success: false,
          message: 'Sales chart days must be a whole number between 1 and 30.',
        });
      }

      chartDays = parsedDays;
    }

    const ownerId = await getOwnerId(req.user);
    const isOwner = req.user.role === 'owner';

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    // Filter bills: Owner sees all store bills; Staff sees only their own counter bills
    const billFilter = {
      owner: ownerId,
      createdAt: { $gte: startOfToday, $lte: endOfToday },
    };

    if (!isOwner) {
      billFilter.createdBy = req.user._id;
    }

    const topSellingDateRange = getIndiaSalesDateRange();
    const salesDateRange = getIndiaSalesDateRange(chartDays, chartStartDate);
    const recentSalesBillFilter = {
      owner: ownerId,
      createdAt: {
        $gte: topSellingDateRange.start,
        $lt: topSellingDateRange.end,
      },
    };
    const chartSalesBillFilter = {
      owner: ownerId,
      createdAt: { $gte: salesDateRange.start, $lt: salesDateRange.end },
    };

    if (!isOwner) {
      recentSalesBillFilter.createdBy = req.user._id;
      chartSalesBillFilter.createdBy = req.user._id;
    }

    const [todayBills, topSellingProducts, dailySalesAggregates] = await Promise.all([
      Bill.find(billFilter),
      Bill.aggregate([
        { $match: recentSalesBillFilter },
        { $sort: { createdAt: -1 } },
        { $unwind: '$items' },
        { $match: { 'items.product': { $ne: null } } },
        {
          $group: {
            _id: '$items.product',
            name: { $first: '$items.name' },
            unitsSold: { $sum: '$items.quantity' },
          },
        },
        { $sort: { unitsSold: -1, _id: 1 } },
        { $limit: 5 },
        {
          $project: {
            _id: 0,
            productId: '$_id',
            name: 1,
            unitsSold: 1,
          },
        },
      ]),
      Bill.aggregate([
        { $match: chartSalesBillFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: 'Asia/Kolkata',
              },
            },
            totalSales: { $sum: '$totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const salesByDate = new Map(
      dailySalesAggregates.map((day) => [day._id, day.totalSales])
    );
    const dailySales = salesDateRange.dates.map((date) => ({
      date,
      totalSales: salesByDate.get(date) || 0,
    }));
    const todaySales = todayBills.reduce((acc, curr) => acc + (curr.totalAmount || 0), 0);
    const todayBillsCount = todayBills.length;
    const todayProfit = isOwner ? calculateTrackedProductGrossProfit(todayBills) : undefined;

    // Products & Stock Counts (both can view catalog stock)
    const allProducts = await Product.find({ owner: ownerId, isActive: true })
      .select('name category stock lowStockThreshold unit')
      .lean();
    const totalProducts = allProducts.length;
    const lowStockItems = allProducts.filter(
      (product) => product.stock <= product.lowStockThreshold
    );
    const lowStockCount = lowStockItems.length;
    const lowStockProducts = lowStockItems
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 5)
      .map((product) => ({
        _id: product._id,
        name: product.name,
        category: product.category,
        stock: product.stock,
        unit: product.unit,
        lowStockThreshold: product.lowStockThreshold,
      }));

    // Owner-Only Sensitive Financial Metrics
    let totalPendingUdhaar = null;
    let totalCustomers = null;
    let staffCount = 0;
    let staffMembers = [];
    let recentLedger = [];
    let recentBills = [];

    if (isOwner) {
      // Calculate total outstanding customer credit.
      const customersWithUdhaar = await Customer.find({
        owner: ownerId,
        isActive: true,
        balance: { $gt: 0 },
      });

      totalPendingUdhaar = customersWithUdhaar.reduce(
        (acc, curr) => acc + (curr.balance || 0),
        0
      );

      totalCustomers = await Customer.countDocuments({ owner: ownerId, isActive: true });
      const staffQuery = {
        role: 'staff',
        $or: [{ ownerId: req.user._id }],
      };
      if (req.user.shopName) {
        staffQuery.$or.push({
          shopName: {
            $regex: new RegExp(`^${escapeRegex(req.user.shopName.trim())}$`, 'i'),
          },
        });
      }

      staffMembers = await User.find(staffQuery)
        .select('name isActive')
        .sort({ createdAt: -1 })
        .lean();
      staffCount = staffMembers.length;

      // Recent 5 Bills for store
      recentBills = await Bill.find({ owner: ownerId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('customer', 'name phone')
        .populate('createdBy', 'name role');

      // Recent 5 Ledger Entries for store
      recentLedger = await LedgerEntry.find({ owner: ownerId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('customer', 'name phone')
        .populate('recordedBy', 'name role');
    } else {
      // Staff view: only recent bills they created
      recentBills = await Bill.find({ owner: ownerId, createdBy: req.user._id })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('customer', 'name phone');
      recentBills = redactBillPurchasePrices(recentBills, req.user.role);
    }

    res.status(200).json({
      success: true,
      data: {
        role: req.user.role,
        isOwner,
        todaySales,
        todayBillsCount,
        ...(isOwner ? { todayProfit } : {}),
        totalPendingUdhaar,
        totalProducts,
        lowStockCount,
        lowStockProducts,
        topSellingProducts,
        dailySales,
        totalCustomers,
        staffCount,
        staffMembers,
        recentBills,
        recentLedger,
      },
    });
  } catch (error) {
    next(error);
  }
};

const getUdhaarInvoices = async (req, res, next) => {
  try {
    if (req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        message: 'Only the shop owner can view all outstanding invoices.',
      });
    }

    const ownerId = await getOwnerId(req.user);
    const requestedPage = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit =
      Number.isInteger(requestedLimit) && requestedLimit > 0
        ? Math.min(requestedLimit, 50)
        : 10;
    const query = {
      owner: ownerId,
      $or: [{ paymentMethod: 'UDHAAR' }, { balanceDue: { $gt: 0 } }],
    };

    const [invoices, total] = await Promise.all([
      Bill.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('invoiceNumber customer customerName customerPhone totalAmount paidAmount cashReceived upiReceived creditAdded previousCreditBalance outstandingCreditBalance balanceDue paymentStatus paymentMethod createdAt')
        .populate('customer', 'name phone')
        .lean(),
      Bill.countDocuments(query),
    ]);

    res.status(200).json({
      success: true,
      data: invoices,
      page,
      pages: Math.ceil(total / limit),
      total,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardStats,
  getUdhaarInvoices,
  calculateTrackedProductGrossProfit,
};
