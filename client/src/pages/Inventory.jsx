import React, { useState, useEffect, useRef } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import Toast from '../components/Toast';
import { Badge, Button, Card, Input, PageContainer } from '../components/UI';
import {
  createProductImportTemplate,
  MAX_PRODUCT_IMPORT_ROWS,
  parseProductImportFile,
} from '../utils/productImport';
import {
  Package,
  Plus,
  Search,
  ChevronDown,
  AlertTriangle,
  Edit2,
  Trash2,
  X,
  RefreshCw,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';

const EXPIRY_ALERT_WINDOW_DAYS = 30;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

const getDaysUntilExpiry = (expiryDate) => {
  if (!expiryDate) return null;

  const dateText = String(expiryDate).slice(0, 10);
  const expiryTime = Date.parse(`${dateText}T00:00:00Z`);
  if (
    !Number.isFinite(expiryTime) ||
    new Date(expiryTime).toISOString().slice(0, 10) !== dateText
  ) {
    return null;
  }

  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((expiryTime - today) / MILLISECONDS_PER_DAY);
};

const SHOP_TYPE_CATEGORIES = {
  'General Store': [
    'Grocery & Pantry',
    'Rice & Pulses',
    'Snacks & Beverages',
    'Dairy & Bakery',
    'Cooking Oils & Ghee',
    'Spices & Seasonings',
    'Household & Cleaning',
    'Personal Care',
    'Kitchenware',
    'Stationery',
    'Baby Products',
    'Small Electronics',
  ],
  'Book & Stationery Store': [
    'School Textbooks',
    'Reference & Exam Books',
    'Fiction & Nonfiction',
    'Notebooks & Paper',
    'Pens & Writing Supplies',
    'Art & Craft Supplies',
    'School Supplies',
    'Office Supplies',
    'School Bags',
  ],
  'Electrical & Electronics Store': [
    'Wires & Cables',
    'Switches & Sockets',
    'Electrical Tools',
    'Lighting',
    'Fans & Cooling',
    'Batteries & Chargers',
    'Mobile Phones & Accessories',
    'Computer Accessories',
    'Electronics',
    'Home Appliances',
    'Audio & Video',
  ],
  'Bike & Automotive Shop': [
    'Bikes & Scooters',
    'Engine Parts',
    'Brakes & Suspension',
    'Electrical Parts',
    'Tyres & Tubes',
    'Batteries',
    'Lubricants',
    'Helmets & Safety Gear',
    'Bike Accessories',
    'Automotive Parts',
  ],
  'Grocery Store': [
    'Grains & Flour',
    'Rice & Pulses',
    'Oils & Ghee',
    'Spices & Seasonings',
    'Dairy & Bakery',
    'Beverages',
    'Snacks & Packaged Foods',
    'Frozen Foods',
    'Household & Cleaning',
    'Personal Care',
  ],
  'Clothing & Apparel Store': [
    'Mens Clothing',
    'Womens Clothing',
    'Kids Clothing',
    'Ethnic Wear',
    'Western Wear',
    'Fabric',
    'Fashion Accessories',
    'Innerwear',
  ],
  'Footwear Store': [
    'Mens Footwear',
    'Womens Footwear',
    'Kids Footwear',
    'Sports Footwear',
    'Sandals & Slippers',
    'Shoe Care & Accessories',
  ],
  Pharmacy: [
    'Prescription Medicines',
    'Over-the-Counter Medicines',
    'First Aid',
    'Medical Supplies',
    'Personal Care',
    'Health Supplements',
    'Baby Care',
    'Medical Devices',
  ],
  'Hardware & Building Materials Store': [
    'Hand Tools',
    'Power Tools',
    'Fasteners & Fittings',
    'Electrical Supplies',
    'Plumbing Supplies',
    'Building Materials',
    'Paints & Finishes',
    'Safety Gear',
    'Garden & Outdoor',
  ],
  'Furniture Store': [
    'Living Room Furniture',
    'Bedroom Furniture',
    'Office Furniture',
    'Dining Furniture',
    'Mattresses',
    'Home Decor & Furnishings',
    'Storage & Shelving',
  ],
};

const SHOP_TYPES = [
  'General Store',
  'Book & Stationery Store',
  'Electrical & Electronics Store',
  'Bike & Automotive Shop',
  'Grocery Store',
  'Clothing & Apparel Store',
  'Footwear Store',
  'Pharmacy',
  'Hardware & Building Materials Store',
  'Furniture Store',
  'Other',
];

const UNITS = ['pcs', 'kg', 'g', 'litre', 'ml', 'packet', 'box', 'dozen', 'meter'];

const Inventory = () => {
  const { user, updateProfile } = useAuth();
  const isOwner = user?.role === 'owner';
  const shopTypeCategories = Object.prototype.hasOwnProperty.call(SHOP_TYPE_CATEGORIES, user?.shopType)
    ? SHOP_TYPE_CATEGORIES[user.shopType]
    : [];
  const customCategories = Array.isArray(user?.customCategories)
    ? user.customCategories.filter((category) => typeof category === 'string' && category.trim())
    : [];
  const otherStoreTypeCategories = Object.entries(SHOP_TYPE_CATEGORIES)
    .filter(([storeType]) => storeType !== user?.shopType)
    .flatMap(([, storeCategories]) => storeCategories);
  const isCategoryFromOtherStore = (category) =>
    !shopTypeCategories.some((storeCategory) => storeCategory.toLowerCase() === category.toLowerCase()) &&
    otherStoreTypeCategories.some((storeCategory) => storeCategory.toLowerCase() === category.toLowerCase());
  const relevantCustomCategories = customCategories.filter(
    (category) => !isCategoryFromOtherStore(category)
  );
  const hiddenCategories = Array.isArray(user?.hiddenCategories)
    ? user.hiddenCategories.filter((category) => typeof category === 'string' && category.trim())
    : [];
  const categories = [...shopTypeCategories];
  for (const customCategory of relevantCustomCategories) {
    if (!categories.some((category) => category.toLowerCase() === customCategory.toLowerCase())) {
      categories.push(customCategory);
    }
  }
  const isCategoryVisible = (category) =>
    !['general', 'other'].includes(category.toLowerCase()) &&
    !hiddenCategories.some((hiddenCategory) => hiddenCategory.toLowerCase() === category.toLowerCase());
  const currentStoreCategories = shopTypeCategories.filter(isCategoryVisible);
  const customStoreCategories = categories.filter(
    (category) =>
      !shopTypeCategories.some(
        (storeCategory) => storeCategory.toLowerCase() === category.toLowerCase()
      ) && isCategoryVisible(category)
  );
  const visibleCategories = [...currentStoreCategories, ...customStoreCategories];

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedShopType, setSelectedShopType] = useState('');
  const [customShopType, setCustomShopType] = useState('');
  const [isSavingShopType, setIsSavingShopType] = useState(false);
  const [isEditingShopType, setIsEditingShopType] = useState(false);
  const [search, setSearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const [expiryFilter, setExpiryFilter] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isParsingImport, setIsParsingImport] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importRows, setImportRows] = useState([]);
  const [importError, setImportError] = useState('');
  const [importProgress, setImportProgress] = useState(0);
  const [importResult, setImportResult] = useState(null);
  const importFileInput = useRef(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [editingProduct, setEditingProduct] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    category: visibleCategories[0] || '',
    barcode: '',
    mrp: '',
    purchasePrice: '',
    sellingPrice: '',
    gstRate: 0,
    expiryDate: '',
    supplier: '',
    stock: '',
    unit: 'pcs',
    lowStockThreshold: 5,
  });
  const preservedProductCategory =
    editingProduct &&
    formData.category &&
    !['general', 'other'].includes(formData.category.toLowerCase()) &&
    !visibleCategories.some((category) => category.toLowerCase() === formData.category.toLowerCase())
      ? formData.category
      : '';
  const formCategories = preservedProductCategory
    ? [preservedProductCategory, ...visibleCategories]
    : visibleCategories;
  const categoryMatchesSearch = (category) =>
    category.toLowerCase().includes(categorySearch.trim().toLowerCase());
  const visibleFilterCategories = visibleCategories.filter(categoryMatchesSearch);
  const fetchProducts = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search) params.search = search;
      if (selectedCategory !== 'All') params.category = selectedCategory;
      if (lowStockFilter) params.lowStock = 'true';

      const res = await api.get('/products', { params });
      setProducts(res.data.data || []);
    } catch (err) {
      console.error('Error fetching products:', err);
      setFeedback({ type: 'error', message: 'Failed to load inventory products.' });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenImportModal = () => {
    setImportFileName('');
    setImportRows([]);
    setImportError('');
    setImportProgress(0);
    setImportResult(null);
    setIsImportModalOpen(true);
  };

  const handleImportFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportFileName(file.name);
    setImportRows([]);
    setImportError('');
    setImportProgress(0);
    setImportResult(null);
    setIsParsingImport(true);
    try {
      setImportRows(await parseProductImportFile(file));
    } catch (error) {
      setImportError(error.message || 'Unable to read this import file.');
    } finally {
      setIsParsingImport(false);
    }
  };

  const handleDownloadImportTemplate = () => {
    const blob = new Blob([createProductImportTemplate()], { type: 'text/csv;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'shopsathi-products-template.csv';
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const handleImportProducts = async () => {
    const validRows = importRows.filter((row) => row.errors.length === 0);
    if (validRows.length === 0 || importResult) return;

    setIsImporting(true);
    setImportProgress(0);
    const failures = [];
    let importedCount = 0;

    for (let index = 0; index < validRows.length; index += 1) {
      const row = validRows[index];
      try {
        await api.post('/products', row.product);
        importedCount += 1;
      } catch (error) {
        failures.push({
          rowNumber: row.rowNumber,
          name: row.product.name,
          message: error.response?.data?.message || error.message || 'Product could not be imported.',
        });
      }
      setImportProgress(index + 1);
    }

    setImportResult({ importedCount, failures });
    setIsImporting(false);
    setFeedback({
      type: importedCount > 0 ? 'success' : 'error',
      message: `Imported ${importedCount} product${importedCount === 1 ? '' : 's'}; ${failures.length} failed.`,
    });
    await fetchProducts();
  };

  useEffect(() => {
    if (isOwner && !user?.shopType) {
      setLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      fetchProducts();
    }, 250);
    return () => clearTimeout(timer);
  }, [search, selectedCategory, lowStockFilter, isOwner, user?.shopType]);

  const handleShopTypeSubmit = async (e) => {
    e.preventDefault();
    const shopType = selectedShopType === 'Other' ? customShopType.trim() : selectedShopType;

    if (!shopType) {
      setFeedback({ type: 'error', message: 'Please select or enter your store type.' });
      return;
    }

    const newTypeCategories = SHOP_TYPE_CATEGORIES[shopType] || [];
    const currentTypeCategories = SHOP_TYPE_CATEGORIES[user?.shopType] || [];
    const isChangingType = Boolean(user?.shopType && user.shopType !== shopType);
    if (
      isChangingType &&
      !window.confirm(
        'Changing your store type will not delete products or change their stock. Your existing categories will be merged with the new store type categories so products keep their categories.'
      )
    ) {
      return;
    }

    const mergedCustomCategories = [...customCategories];
    for (const category of currentTypeCategories) {
      const existsInNewType = newTypeCategories.some(
        (newCategory) => newCategory.toLowerCase() === category.toLowerCase()
      );
      const alreadyPreserved = mergedCustomCategories.some(
        (existingCategory) => existingCategory.toLowerCase() === category.toLowerCase()
      );
      if (!existsInNewType && !alreadyPreserved) {
        mergedCustomCategories.push(category);
      }
    }

    setIsSavingShopType(true);
    setFeedback({ type: '', message: '' });
    const result = await updateProfile({
      shopType,
      ...(isChangingType ? { customCategories: mergedCustomCategories } : {}),
    });
    setIsSavingShopType(false);

    if (!result.success) {
      setFeedback({ type: 'error', message: result.message });
      return;
    }

    setIsEditingShopType(false);
    setSelectedCategory('All');
  };

  const handleOpenShopTypeEditor = () => {
    const isPredefinedType = SHOP_TYPES.includes(user.shopType) && user.shopType !== 'Other';
    setSelectedShopType(isPredefinedType ? user.shopType : 'Other');
    setCustomShopType(isPredefinedType ? '' : user.shopType);
    setFeedback({ type: '', message: '' });
    setIsEditingShopType(true);
  };

  const handleOpenAddCategory = () => {
    setNewCategoryName('');
    setCategoryError('');
    setIsCategoryDropdownOpen(false);
    setIsAddCategoryOpen(true);
  };

  const handleAddCategorySubmit = async (e) => {
    e.preventDefault();
    const categoryName = newCategoryName.trim();

    if (!categoryName) {
      setCategoryError('Enter a category name.');
      return;
    }

    if (['all', 'general', 'other'].includes(categoryName.toLowerCase())) {
      setCategoryError('All, General, and Other are reserved and cannot be added as categories.');
      return;
    }

    if (
      visibleCategories.some((category) => category.toLowerCase() === categoryName.toLowerCase()) ||
      customCategories.some((category) => category.toLowerCase() === categoryName.toLowerCase())
    ) {
      setCategoryError('This category already exists.');
      return;
    }

    const updatedCustomCategories = [...customCategories, categoryName];
    const updatedHiddenCategories = hiddenCategories.filter(
      (category) => category.toLowerCase() !== categoryName.toLowerCase()
    );
    setIsSavingCategory(true);
    setCategoryError('');
    const result = await updateProfile({
      customCategories: updatedCustomCategories,
      hiddenCategories: updatedHiddenCategories,
    });
    setIsSavingCategory(false);

    if (!result.success) {
      setCategoryError(result.message);
      return;
    }

    setIsAddCategoryOpen(false);
    setNewCategoryName('');
    setCategorySearch('');
    setSelectedCategory(categoryName);
    if (isModalOpen) {
      setFormData((previous) => ({ ...previous, category: categoryName }));
    }
  };

  const handleDeleteCategory = async (categoryName) => {
    if (!isOwner || !categoryName || categoryName === 'All') return;
    if (!window.confirm(`Remove "${categoryName}" from the category list? Existing products will keep this category.`)) {
      return;
    }

    const updatedCustomCategories = customCategories.filter(
      (category) => category.toLowerCase() !== categoryName.toLowerCase()
    );
    const updatedHiddenCategories = [...hiddenCategories];
    if (!updatedHiddenCategories.some((category) => category.toLowerCase() === categoryName.toLowerCase())) {
      updatedHiddenCategories.push(categoryName);
    }

    const result = await updateProfile({
      customCategories: updatedCustomCategories,
      hiddenCategories: updatedHiddenCategories,
    });
    if (!result.success) {
      setFeedback({ type: 'error', message: result.message });
      return;
    }

    setSelectedCategory('All');
    setCategorySearch('');
    setIsCategoryDropdownOpen(false);
    setFeedback({ type: 'success', message: `Category "${categoryName}" removed.` });
  };

  const renderCategoryOption = (category) => (
    <div key={category} className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        aria-pressed={selectedCategory === category}
        onClick={() => {
          setSelectedCategory(category);
          setCategorySearch('');
          setIsCategoryDropdownOpen(false);
        }}
        className="min-h-[44px] min-w-0 flex-1 justify-start truncate px-3 text-left text-sm"
      >
        {category}
      </Button>
      {isOwner && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => handleDeleteCategory(category)}
          aria-label={`Delete ${category} category`}
          title={`Delete ${category} category`}
          className="min-h-[44px] min-w-[44px] p-0 text-red-600 hover:bg-red-50"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      )}
    </div>
  );

  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setCategorySearch('');
    setFormData({
      name: '',
      category: visibleCategories[0] || '',
      barcode: '',
      mrp: '',
      purchasePrice: '',
      sellingPrice: '',
      gstRate: 0,
      expiryDate: '',
      supplier: '',
      stock: '',
      unit: 'pcs',
      lowStockThreshold: 5,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (product) => {
    setEditingProduct(product);
    setCategorySearch('');
    setFormData({
      name: product.name,
      category: ['general', 'other'].includes((product.category || '').toLowerCase())
        ? visibleCategories[0] || ''
        : product.category,
      barcode: product.barcode || '',
      mrp: product.mrp ?? '',
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      gstRate: product.gstRate ?? 0,
      expiryDate: product.expiryDate ? new Date(product.expiryDate).toISOString().slice(0, 10) : '',
      supplier: product.supplier || '',
      stock: product.stock,
      unit: product.unit,
      lowStockThreshold: product.lowStockThreshold || 5,
    });
    setIsModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, formData);
        setFeedback({ type: 'success', message: `Product "${formData.name}" updated successfully.` });
      } else {
        await api.post('/products', formData);
        setFeedback({ type: 'success', message: `Product "${formData.name}" added to inventory.` });
      }
      setIsModalOpen(false);
      fetchProducts();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Error saving product. Please check inputs.',
      });
    }
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove "${name}" from inventory?`)) return;
    try {
      await api.delete(`/products/${id}`);
      setFeedback({ type: 'success', message: `Product "${name}" removed.` });
      fetchProducts();
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to delete product.' });
    }
  };

  const handleQuickStock = async (product, change) => {
    const newStock = Math.max(0, product.stock + change);
    try {
      await api.put(`/products/${product._id}`, { stock: newStock });
      setProducts((prev) =>
        prev.map((p) => (p._id === product._id ? { ...p, stock: newStock } : p))
      );
    } catch (err) {
      console.error('Failed to update stock:', err);
    }
  };

  // Metrics
  const totalProducts = products.length;
  const lowStockCount = products.filter((p) => p.stock <= p.lowStockThreshold).length;
  const isExpiryAlert = (product) => {
    const daysUntilExpiry = getDaysUntilExpiry(product.expiryDate);
    return daysUntilExpiry !== null && daysUntilExpiry <= EXPIRY_ALERT_WINDOW_DAYS;
  };
  const expiryAlertCount = products.filter(isExpiryAlert).length;
  const visibleProducts = expiryFilter ? products.filter(isExpiryAlert) : products;
  const renderExpiryBadge = (product) => {
    const daysUntilExpiry = getDaysUntilExpiry(product.expiryDate);
    if (daysUntilExpiry === null || daysUntilExpiry > EXPIRY_ALERT_WINDOW_DAYS) return null;

    const expiryLabel =
      daysUntilExpiry < 0
        ? `Expired ${Math.abs(daysUntilExpiry)} day${Math.abs(daysUntilExpiry) === 1 ? '' : 's'} ago`
        : daysUntilExpiry === 0
          ? 'Expires today'
          : `Expires in ${daysUntilExpiry} day${daysUntilExpiry === 1 ? '' : 's'}`;

    return (
      <Badge
        variant={daysUntilExpiry < 0 ? 'danger' : 'warning'}
        className="mt-1"
      >
        {expiryLabel} ·{' '}
        {new Date(`${String(product.expiryDate).slice(0, 10)}T00:00:00`).toLocaleDateString()}
      </Badge>
    );
  };
  const renderStockControls = (product) => (
    <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-0.5">
      <Button
        type="button"
        variant="secondary"
        onClick={() => handleQuickStock(product, -1)}
        aria-label={`Decrease ${product.name} stock by 1`}
        title="Decrease 1"
        className="h-11 min-h-[44px] w-11 p-0 text-base"
      >
        -
      </Button>
      <Button
        type="button"
        variant="secondary"
        onClick={() => handleQuickStock(product, 1)}
        aria-label={`Increase ${product.name} stock by 1`}
        title="Add 1"
        className="h-11 min-h-[44px] w-11 p-0 text-base"
      >
        +
      </Button>
    </div>
  );
  const renderProductActions = (product) => (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        onClick={() => handleOpenEditModal(product)}
        aria-label={`Edit ${product.name}`}
        title="Edit Product"
        className="min-h-[44px] min-w-[44px] p-0 text-slate-500 hover:text-emerald-700"
      >
        <Edit2 className="h-4 w-4" />
      </Button>
      {isOwner && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => handleDelete(product._id, product.name)}
          aria-label={`Delete ${product.name}`}
          title="Delete Product"
          className="min-h-[44px] min-w-[44px] p-0 text-slate-500 hover:text-red-700"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );

  if (isOwner && (!user.shopType || isEditingShopType)) {
    return (
      <PageContainer className="max-w-3xl py-12">
        <Toast
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback({ type: '', message: '' })}
        />
        <Card className="p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <Package className="w-7 h-7 text-emerald-600" />
            <h1 className="ui-page-title">
              {user.shopType ? 'Edit Store Type' : 'Set Up Your Store'}
            </h1>
          </div>
          <p className="text-base text-slate-600 mb-6">
            {user.shopType
              ? 'Choose a new store type. Existing products and stock stay unchanged, and categories are merged with the new store type.'
              : 'Choose your store type first. You can add your own products to the inventory next.'}
          </p>

          <form onSubmit={handleShopTypeSubmit} className="space-y-4">
            <div>
              <label htmlFor="shopType" className="ui-field-label mb-1.5 block">
                Store Type *
              </label>
              <select
                id="shopType"
                required
                value={selectedShopType}
                onChange={(e) => setSelectedShopType(e.target.value)}
                className="ui-input bg-white"
              >
                <option value="">Select your store type</option>
                {SHOP_TYPES.map((shopType) => (
                  <option key={shopType} value={shopType}>
                    {shopType}
                  </option>
                ))}
              </select>
            </div>

            {selectedShopType === 'Other' && (
              <div>
                <label htmlFor="customShopType" className="ui-field-label mb-1.5 block">
                  Enter Store Type *
                </label>
                <Input
                  id="customShopType"
                  type="text"
                  required
                  maxLength={80}
                  value={customShopType}
                  onChange={(e) => setCustomShopType(e.target.value)}
                  placeholder="e.g. Music Store"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={isSavingShopType || !selectedShopType || (selectedShopType === 'Other' && !customShopType.trim())}
            >
              {isSavingShopType ? 'Saving...' : user.shopType ? 'Save Store Type' : 'Continue to Inventory'}
            </Button>
            {user.shopType && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsEditingShopType(false)}
                className="ml-3"
              >
                Cancel
              </Button>
            )}
          </form>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="py-8">
      <Toast
        type={feedback.type}
        message={feedback.message}
        onDismiss={() => setFeedback({ type: '', message: '' })}
      />
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="ui-page-title flex items-center gap-2.5 tracking-tight sm:text-3xl">
            <Package className="w-7 h-7 text-emerald-600" />
            Inventory & Stock Tracker
          </h1>
          <p className="mt-1 text-base text-slate-500">
            Manage your store items, purchase & selling prices, and track low stock.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          {isOwner && (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={handleOpenShopTypeEditor}
              >
                Edit Store Type
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleOpenImportModal}
                className="border-emerald-600 text-emerald-700 hover:bg-emerald-50"
              >
                <Upload className="w-4 h-4" />
                Import Products
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="primary"
            onClick={handleOpenAddModal}
          >
            <Plus className="w-4 h-4" />
            Add New Product
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Card>
          <span className="ui-caption font-bold uppercase tracking-wider">
            Total Catalog Items
          </span>
          <div className="ui-number mt-1 text-3xl font-black text-slate-900">{totalProducts}</div>
        </Card>
        <Card>
          <span className="ui-caption font-bold uppercase tracking-wider text-amber-700">
            Low Stock Alerts
          </span>
          <div className="ui-number mt-1 text-3xl font-black text-amber-700">{lowStockCount}</div>
          <span className="text-sm text-slate-500">items</span>
        </Card>
        <Card className="flex items-center justify-between gap-3">
          <div>
            <span className="ui-caption font-bold uppercase tracking-wider text-red-700">
              Expiry Alerts
            </span>
            <div className="ui-number mt-1 text-3xl font-black text-red-700">{expiryAlertCount}</div>
            <div className="mt-1 text-sm text-slate-600">Expired or expiring within 30 days</div>
          </div>
          <Button
            type="button"
            variant={expiryFilter ? 'danger' : 'secondary'}
            onClick={() => setExpiryFilter(!expiryFilter)}
            aria-pressed={expiryFilter}
            className="shrink-0 text-sm"
          >
            {expiryFilter ? 'Showing Alerts' : 'Show Alerts'}
          </Button>
        </Card>
        <Card className="flex items-center justify-between gap-3">
          <div>
            <span className="ui-caption font-bold uppercase tracking-wider">
              Quick Filter
            </span>
            <div className="mt-1 text-sm text-slate-600">Show items needing reorder</div>
          </div>
          <Button
            type="button"
            variant={lowStockFilter ? 'primary' : 'secondary'}
            onClick={() => setLowStockFilter(!lowStockFilter)}
            aria-pressed={lowStockFilter}
            className={`shrink-0 text-sm ${lowStockFilter ? 'bg-amber-600 border-amber-600 hover:bg-amber-700' : ''}`}
          >
            {lowStockFilter ? 'Showing Low Stock' : 'Show Low Stock'}
          </Button>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card className="mb-6 flex flex-col gap-3 p-4 md:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name, barcode or category..."
            className="pl-10 pr-4"
          />
        </div>

        <div className="relative flex-1 md:max-w-xs">
          <Button
            type="button"
            variant="secondary"
            aria-haspopup="dialog"
            aria-expanded={isCategoryDropdownOpen}
            onClick={() => {
              if (!isCategoryDropdownOpen) setCategorySearch('');
              setIsCategoryDropdownOpen((open) => !open);
            }}
            className="w-full justify-between"
          >
            <span className="truncate">
              {selectedCategory === 'All' ? 'All Categories' : selectedCategory}
            </span>
            <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
          </Button>

          {isCategoryDropdownOpen && (
            <div
              role="dialog"
              aria-label="Category filter"
              className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg"
            >
              <div className="relative p-2 border-b border-slate-100">
                <Search className="w-4 h-4 absolute left-5 top-4 text-slate-400" />
                <Input
                  type="search"
                  autoFocus
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Search categories..."
                  aria-label="Search categories"
                  className="pl-9 pr-3"
                />
              </div>
              <div className="max-h-64 overflow-y-auto p-1">
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={selectedCategory === 'All'}
                  onClick={() => {
                    setSelectedCategory('All');
                    setCategorySearch('');
                    setIsCategoryDropdownOpen(false);
                  }}
                  className="w-full justify-start text-left text-sm"
                >
                  All Categories
                </Button>
                {visibleFilterCategories.map(renderCategoryOption)}
                {visibleFilterCategories.length === 0 && (
                  <p className="px-3 py-2 text-sm text-slate-500">No matching categories.</p>
                )}
              </div>
            </div>
          )}
        </div>

        {isOwner && (
          <Button
            type="button"
            variant="secondary"
            onClick={handleOpenAddCategory}
            aria-label="Add category"
            title="Add category"
            className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
          >
            <Plus className="w-4 h-4" />
            <span>Add category</span>
          </Button>
        )}
      </Card>

      {/* Products Table */}
      <Card className="overflow-hidden p-0">
        {loading ? (
          <div className="space-y-3 p-5" role="status" aria-label="Loading products">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 p-4"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-4 w-16 animate-pulse rounded bg-slate-100" />
                <div className="hidden h-4 w-20 animate-pulse rounded bg-slate-100 sm:block" />
                <div className="h-8 w-16 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <Package aria-hidden="true" className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">No products found</h3>
            <p className="max-w-sm text-base text-slate-600">
              Start building your store inventory by clicking "+ Add New Product" above.
            </p>
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="ui-empty-state">
            <div className="ui-empty-state-icon">
              <Package aria-hidden="true" className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">No expiry alerts found</h3>
            <p className="max-w-sm text-base text-slate-600">
              No expired or soon-to-expire products match the current filters.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:hidden">
              {visibleProducts.map((p) => {
                const isLow = p.stock <= p.lowStockThreshold;
                return (
                  <Card as="article" key={p._id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="break-words text-base font-bold text-slate-900">{p.name}</h3>
                        {p.barcode && (
                          <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                            SKU: {p.barcode}
                          </p>
                        )}
                        {renderExpiryBadge(p)}
                      </div>
                      {renderProductActions(p)}
                    </div>

                    <div className="mt-3">
                      <Badge variant="neutral">{p.category}</Badge>
                    </div>

                    <dl className="mt-4 grid grid-cols-2 gap-3">
                      {isOwner && (
                        <div>
                          <dt className="ui-caption">Purchase price</dt>
                          <dd className="ui-number mt-0.5 text-sm font-semibold text-slate-700">
                            ₹{p.purchasePrice !== undefined ? Number(p.purchasePrice).toFixed(2) : '0.00'}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="ui-caption">MRP (Selling)</dt>
                        <dd className="ui-number mt-0.5 text-sm font-bold text-emerald-700">
                          ₹{Number(p.sellingPrice).toFixed(2)}
                        </dd>
                      </div>
                      <div>
                        <dt className="ui-caption">Stock in hand</dt>
                        <dd className="mt-1 flex items-center gap-1.5">
                          <Badge variant={isLow ? 'danger' : 'success'}>
                            {p.stock} {p.unit}
                          </Badge>
                          {isLow && (
                            <AlertTriangle
                              aria-label="Low stock reorder alert"
                              className="h-4 w-4 text-amber-600"
                            />
                          )}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-sm text-slate-600">Adjust stock</span>
                      {renderStockControls(p)}
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Item Name</th>
                  <th className="px-4 py-3">Category</th>
                  {isOwner && <th className="px-4 py-3">Cost (Purchase)</th>}
                  <th className="px-4 py-3">MRP (Selling)</th>
                  <th className="px-4 py-3">Stock In Hand</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-base">
                {visibleProducts.map((p) => {
                  const isLow = p.stock <= p.lowStockThreshold;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        <div>{p.name}</div>
                        {p.barcode && (
                          <div className="font-mono text-xs text-slate-500">
                            SKU: {p.barcode}
                          </div>
                        )}
                        {renderExpiryBadge(p)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="neutral">
                          {p.category}
                        </Badge>
                      </td>
                      {isOwner && (
                        <td className="ui-number px-4 py-3.5 font-mono text-slate-600">
                          ₹{p.purchasePrice !== undefined ? Number(p.purchasePrice).toFixed(2) : '0.00'}
                        </td>
                      )}
                      <td className="ui-number px-4 py-3.5 font-bold text-emerald-700">
                        ₹{Number(p.sellingPrice).toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <Badge variant={isLow ? 'danger' : 'success'}>
                            {p.stock} {p.unit}
                          </Badge>
                          {isLow && (
                            <span
                              title="Low stock reorder alert"
                              className="text-amber-500 flex items-center"
                            >
                              <AlertTriangle className="w-4 h-4" />
                            </span>
                          )}
                          {renderStockControls(p)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {renderProductActions(p)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>

      {isImportModalOpen && (
        <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-import-title"
            className="max-h-[90vh] w-full max-w-4xl overflow-y-auto p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="product-import-title" className="ui-section-title">
                  Import Products
                </h2>
                <p className="mt-1 text-base text-slate-500">
                  Upload CSV or Excel (.xlsx) with up to {MAX_PRODUCT_IMPORT_ROWS} product rows.
                  Products are created only after you confirm the import.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsImportModalOpen(false)}
                disabled={isImporting || isParsingImport}
                aria-label="Close product import"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={handleDownloadImportTemplate}
              >
                <Download className="w-4 h-4" />
                Download CSV Template
              </Button>
              <input
                ref={importFileInput}
                type="file"
                accept=".csv,.xlsx"
                className="hidden"
                onChange={handleImportFileChange}
                disabled={isParsingImport || isImporting}
              />
              <Button
                type="button"
                variant="primary"
                onClick={() => importFileInput.current?.click()}
                disabled={isParsingImport || isImporting}
              >
                <FileSpreadsheet className="w-4 h-4" />
                {isParsingImport ? 'Reading file...' : 'Choose CSV or .xlsx'}
              </Button>
              {importFileName && <span className="text-sm text-slate-600">{importFileName}</span>}
            </div>

            <p className="mt-3 text-sm text-slate-500">
              Required columns: name, purchasePrice, sellingPrice. Optional columns: category,
              barcode, mrp, gstRate, expiryDate, supplier, stock, unit, lowStockThreshold.
              Expiry dates in CSV must use YYYY-MM-DD. Unit values: pcs, kg, g, litre, ml, packet,
              box, dozen, meter.
            </p>

            {importError && (
              <p role="alert" className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {importError}
              </p>
            )}

            {importRows.length > 0 && (
              <div className="mt-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-sm font-bold text-slate-800">Import preview</h3>
                  <p className="text-xs text-slate-600">
                    {importRows.filter((row) => row.errors.length === 0).length} ready ·{' '}
                    {importRows.filter((row) => row.errors.length > 0).length} invalid (will be skipped)
                  </p>
                </div>
                <div className="max-h-64 overflow-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2">Row</th>
                        <th className="px-3 py-2">Product</th>
                        <th className="px-3 py-2">Validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importRows.map((row) => (
                        <tr key={row.rowNumber}>
                          <td className="px-3 py-2 text-slate-500">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">
                            {row.product.name || 'Unnamed product'}
                          </td>
                          <td
                            className={`px-3 py-2 ${
                              row.errors.length > 0 ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {row.errors.length > 0 ? row.errors.join(' ') : 'Ready'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {isImporting && (
              <p className="mt-4 text-sm text-emerald-700" role="status" aria-live="polite">
                Importing {importProgress} of {importRows.filter((row) => row.errors.length === 0).length} products...
              </p>
            )}

            {importResult && (
              <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                <p className="font-semibold text-slate-800">
                  Imported {importResult.importedCount}; {importResult.failures.length} failed.
                </p>
                {importResult.failures.length > 0 && (
                  <ul className="mt-2 space-y-1 text-red-700">
                    {importResult.failures.map((failure) => (
                      <li key={`${failure.rowNumber}-${failure.name}`}>
                        Row {failure.rowNumber} ({failure.name}): {failure.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsImportModalOpen(false)}
                disabled={isImporting || isParsingImport}
              >
                Close
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={handleImportProducts}
                disabled={
                  isImporting ||
                  isParsingImport ||
                  Boolean(importResult) ||
                  !importRows.some((row) => row.errors.length === 0)
                }
              >
                {isImporting
                  ? `Importing ${importProgress}...`
                  : importResult
                    ? 'Import complete'
                    : `Import ${importRows.filter((row) => row.errors.length === 0).length} Products`}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {isAddCategoryOpen && (
        <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-category-title"
            className="w-full max-w-md p-6"
          >
            <h2 id="add-category-title" className="ui-section-title">
              Add Custom Category
            </h2>
            <p className="mt-1 text-base text-slate-500">
              This category will be available across all shop types.
            </p>

            {categoryError && (
              <p className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {categoryError}
              </p>
            )}

            <form onSubmit={handleAddCategorySubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="newCategoryName" className="ui-field-label mb-1.5 block">
                  Category Name *
                </label>
                <Input
                  id="newCategoryName"
                  type="text"
                  required
                  maxLength={80}
                  autoFocus
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. Mobile Accessories"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsAddCategoryOpen(false)}
                  disabled={isSavingCategory}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingCategory || !newCategoryName.trim()}
                  variant="primary"
                >
                  <Plus className="w-4 h-4" />
                  {isSavingCategory ? 'Saving...' : 'Add Category'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-form-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto p-0"
          >
            <div className="flex items-center justify-between p-5 border-b border-slate-100">
              <h2 id="product-form-title" className="ui-section-title">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close product form"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
              <div>
                <label className="ui-field-label mb-1.5 block">
                  Product Name *
                </label>
                <Input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Fortune Sunflower Oil (1L) / Tata Salt"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="ui-field-label">
                      Category
                    </label>
                    {isOwner && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={handleOpenAddCategory}
                        aria-label="Add category"
                        title="Add category"
                        className="min-h-[44px] min-w-[44px] p-0 text-emerald-700"
                      >
                        <Plus className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="ui-input bg-white"
                  >
                    <option value="" disabled>
                      Select a category
                    </option>
                    {formCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Barcode / SKU (Optional)
                  </label>
                  <Input
                    type="text"
                    value={formData.barcode}
                    onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                    placeholder="e.g. 890123456789"
                  />
                </div>
              </div>

              <div className={isOwner ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : 'grid grid-cols-1 gap-3'}>
                {isOwner && (
                  <div>
                    <label className="ui-field-label mb-1.5 block">
                      Purchase Price (Wholesale ₹) *
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      required={isOwner}
                      value={formData.purchasePrice}
                      onChange={(e) => setFormData({ ...formData, purchasePrice: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                )}

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Selling Price (₹) *
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={formData.sellingPrice}
                    onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="ui-field-label mb-1.5 block">
                    MRP (₹, Optional)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.mrp}
                    onChange={(e) => setFormData({ ...formData, mrp: e.target.value })}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Supplier (Optional)
                  </label>
                  <Input
                    type="text"
                    maxLength="120"
                    value={formData.supplier}
                    onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                    placeholder="Supplier name"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="ui-field-label mb-1.5 block">
                    GST Rate (%)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={formData.gstRate}
                    onChange={(e) => setFormData({ ...formData, gstRate: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Expiry Date (Optional)
                  </label>
                  <Input
                    type="date"
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Initial Stock *
                  </label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={formData.stock}
                    onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                    placeholder="0"
                  />
                </div>

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Unit
                  </label>
                  <select
                    value={formData.unit}
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                    className="ui-input bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="ui-field-label mb-1.5 block">
                    Low Stock Alert
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={formData.lowStockThreshold}
                    onChange={(e) =>
                      setFormData({ ...formData, lowStockThreshold: e.target.value })
                    }
                    placeholder="5"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  {editingProduct ? 'Save Changes' : 'Add to Inventory'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </PageContainer>
  );
};

export default Inventory;
