import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { getIndianMobileError } from '../utils/phoneValidation';
import Toast from '../components/Toast';
import { Badge, Button, Card, Input, PageContainer } from '../components/UI';
import {
  Store,
  Users,
  UserPlus,
  Lock,
  Trash2,
  XCircle,
  X,
  AlertCircle,
  Save,
  RefreshCw,
} from 'lucide-react';

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/;
const UPI_ID_PATTERN = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/;
const isValidHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
};

const Settings = () => {
  const { user, updateProfile } = useAuth();

  // Store Profile State
  const [profileForm, setProfileForm] = useState({
    shopName: user?.shopName || '',
    shopAddress: user?.shopAddress || '',
    name: user?.name || '',
    phone: user?.phone || '',
    gstNumber: user?.gstNumber || '',
    shopLogoUrl: user?.shopLogoUrl || '',
    upiId: user?.upiId || '',
    billFooterText: user?.billFooterText || '',
  });
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [profilePhoneError, setProfilePhoneError] = useState('');
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Staff Management State
  const [staffList, setStaffList] = useState([]);
  const [isStaffLoading, setIsStaffLoading] = useState(true);
  const [staffLoadError, setStaffLoadError] = useState('');
  const [staffPhoneError, setStaffPhoneError] = useState('');
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });

  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Sync profile form when user changes
  useEffect(() => {
    if (user) {
      setProfileForm({
        shopName: user.shopName || '',
        shopAddress: user.shopAddress || '',
        name: user.name || '',
        phone: user.phone || '',
        gstNumber: user.gstNumber || '',
        shopLogoUrl: user.shopLogoUrl || '',
        upiId: user.upiId || '',
        billFooterText: user.billFooterText || '',
      });
    }
  }, [user]);

  // Load Staff List
  const fetchStaff = async (showLoading = false) => {
    try {
      if (showLoading) setIsStaffLoading(true);
      const res = await api.get('/auth/staff');
      setStaffList(res.data.data || []);
      setStaffLoadError('');
    } catch (err) {
      console.error('Error fetching staff members:', err);
      setStaffLoadError(err.response?.data?.message || 'Could not load staff accounts. Please try again.');
    } finally {
      if (showLoading) setIsStaffLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff(true);
    const refreshInterval = window.setInterval(() => fetchStaff(), 30000);
    const refreshOnFocus = () => fetchStaff();
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      window.clearInterval(refreshInterval);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, []);

  // Update Store Profile
  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    const phoneError = getIndianMobileError(profileForm.phone);
    setProfilePhoneError(phoneError);
    if (phoneError) return;

    const gstNumber = profileForm.gstNumber.trim().toUpperCase();
    if (gstNumber && !GSTIN_PATTERN.test(gstNumber)) {
      setFeedback({ type: 'error', message: 'Enter a valid 15-character GSTIN.' });
      return;
    }
    if (profileForm.upiId.trim() && !UPI_ID_PATTERN.test(profileForm.upiId.trim())) {
      setFeedback({ type: 'error', message: 'Enter a valid UPI ID, for example shopname@upi.' });
      return;
    }
    if (profileForm.shopLogoUrl.trim() && !isValidHttpsUrl(profileForm.shopLogoUrl.trim())) {
      setFeedback({ type: 'error', message: 'Shop logo must be a valid HTTPS URL.' });
      return;
    }

    setIsUpdatingProfile(true);
    setFeedback({ type: '', message: '' });

    const result = await updateProfile(profileForm);
    setIsUpdatingProfile(false);

    if (result.success) {
      setFeedback({ type: 'success', message: 'Shop and Profile details updated successfully!' });
    } else {
      setFeedback({ type: 'error', message: result.message });
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    if (passwordForm.newPassword.length < 6) {
      setFeedback({ type: 'error', message: 'New password must be at least 6 characters.' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedback({ type: 'error', message: 'New password and confirmation do not match.' });
      return;
    }

    setIsChangingPassword(true);
    try {
      const response = await api.put('/auth/change-password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setFeedback({ type: 'success', message: response.data.message });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to change password.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Add Staff Member
  const handleAddStaffSubmit = async (e) => {
    e.preventDefault();
    const phoneError = getIndianMobileError(staffForm.phone);
    setStaffPhoneError(phoneError);
    if (phoneError) return;

    try {
      await api.post('/auth/staff', staffForm);
      setFeedback({
        type: 'success',
        message: `Staff account created for ${staffForm.name}. They can now login with email & password.`,
      });
      setIsAddStaffOpen(false);
      setStaffForm({ name: '', email: '', phone: '', password: '' });
      fetchStaff();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to create staff account.',
      });
    }
  };

  // Toggle Staff Status (Active/Deactive)
  const handleToggleStatus = async (staffId, currentStatus, staffName) => {
    try {
      await api.put(`/auth/staff/${staffId}/status`);
      setFeedback({
        type: 'success',
        message: `${staffName} has been ${currentStatus ? 'deactivated' : 'activated'}.`,
      });
      fetchStaff();
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to update staff status.' });
    }
  };

  // Delete Staff Member
  const handleDeleteStaff = async (staffId, staffName) => {
    if (!window.confirm(`Are you sure you want to remove staff member "${staffName}"?`)) return;
    try {
      await api.delete(`/auth/staff/${staffId}`);
      setFeedback({ type: 'success', message: `Staff member ${staffName} removed.` });
      fetchStaff();
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to delete staff member.' });
    }
  };

  return (
    <PageContainer className="py-8">
      {/* Page Header */}
      <div className="mb-7 flex items-start gap-3">
        <div className="mt-1 grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200">
          <Store className="h-6 w-6" />
        </div>
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-emerald-700">
            Store & team
          </p>
          <h1 className="ui-page-title tracking-tight sm:text-3xl">Store settings</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500 sm:text-base">
            Manage your shop profile, account security, and staff access in one place.
          </p>
        </div>
      </div>

      <Toast
        type={feedback.type}
        message={feedback.message}
        onDismiss={() => setFeedback({ type: '', message: '' })}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left Column: Store Profile Edit */}
        <div className="lg:col-span-6">
          <Card className="p-5 sm:p-6">
            <h2 className="ui-section-title flex items-center gap-3 border-b border-slate-100 pb-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <Store className="h-5 w-5" />
              </span>
              <span>
                <span className="block">Shop & Owner Profile</span>
                <span className="mt-0.5 block text-sm font-normal text-slate-500">
                  Your store details appear on bills and receipts.
                </span>
              </span>
            </h2>

            <form onSubmit={handleProfileSubmit} className="space-y-4 mt-4">
              <div>
                <label className="ui-field-label mb-1.5 block">
                  Shop / Store Name *
                </label>
                <Input
                  type="text"
                  required
                  value={profileForm.shopName}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, shopName: e.target.value })
                  }
                  placeholder="e.g. Gupta General Store"
                  className="font-semibold"
                />
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Owner Full Name *
                </label>
                <Input
                  type="text"
                  required
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, name: e.target.value })
                  }
                  placeholder="Owner Name"
                />
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Mobile Number *
                </label>
                <Input
                  type="tel"
                  required
                  value={profileForm.phone}
                  onChange={(e) => {
                    setProfileForm({ ...profileForm, phone: e.target.value });
                    setProfilePhoneError('');
                  }}
                  placeholder="10-digit mobile"
                  aria-invalid={Boolean(profilePhoneError)}
                  className="font-mono"
                />
                {profilePhoneError && (
                  <p className="mt-1 text-sm text-red-600" role="alert">{profilePhoneError}</p>
                )}
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Shop Address (Printed on Bills)
                </label>
                <textarea
                  rows="3"
                  value={profileForm.shopAddress}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, shopAddress: e.target.value })
                  }
                  placeholder="Shop No., Market road, City, State"
                  className="ui-input min-h-24 resize-y"
                />
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  GSTIN (Optional)
                </label>
                <Input
                  type="text"
                  maxLength={15}
                  autoCapitalize="characters"
                  value={profileForm.gstNumber}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, gstNumber: e.target.value.toUpperCase() })
                  }
                  placeholder="15-character GSTIN"
                />
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Shop Logo HTTPS URL (Optional)
                </label>
                <Input
                  type="url"
                  maxLength={2048}
                  value={profileForm.shopLogoUrl}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, shopLogoUrl: e.target.value })
                  }
                  placeholder="https://example.com/shop-logo.png"
                />
                <p className="mt-1 text-sm text-slate-500">
                  Use a public HTTPS image URL; file uploads are not supported.
                </p>
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Store UPI ID (Optional)
                </label>
                <Input
                  type="text"
                  maxLength={254}
                  autoComplete="off"
                  value={profileForm.upiId}
                  onChange={(e) => setProfileForm({ ...profileForm, upiId: e.target.value })}
                  placeholder="shopname@upi"
                />
              </div>

              <div>
                <label className="ui-field-label mb-1.5 block">
                  Bill Footer Text (Optional)
                </label>
                <textarea
                  rows="2"
                  maxLength={200}
                  value={profileForm.billFooterText}
                  onChange={(e) =>
                    setProfileForm({ ...profileForm, billFooterText: e.target.value })
                  }
                  placeholder="Thank you for shopping with us!"
                  className="ui-input min-h-20 resize-y"
                />
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isUpdatingProfile}
                  className="w-full"
                >
                  <Save className="w-4 h-4" />
                  {isUpdatingProfile ? 'Saving Changes...' : 'Save Store Details'}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="mt-6 p-5 sm:p-6">
            <h2 className="ui-section-title flex items-center gap-3 border-b border-slate-100 pb-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
                <Lock className="h-5 w-5" />
              </span>
              <span>Change Password</span>
            </h2>
            <p className="mt-3 text-sm text-slate-500">
              Existing signed-in sessions remain active until they expire.
            </p>
            <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="current-password"
                  className="ui-field-label mb-1.5 block"
                >
                  Current Password
                </label>
                <Input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={passwordForm.currentPassword}
                  onChange={(e) =>
                    setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                  }
                  disabled={isChangingPassword}
                />
              </div>
              <div>
                <label
                  htmlFor="new-password"
                  className="ui-field-label mb-1.5 block"
                >
                  New Password
                </label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={passwordForm.newPassword}
                  onChange={(e) =>
                    setPasswordForm({ ...passwordForm, newPassword: e.target.value })
                  }
                  disabled={isChangingPassword}
                />
              </div>
              <div>
                <label
                  htmlFor="confirm-password"
                  className="ui-field-label mb-1.5 block"
                >
                  Confirm New Password
                </label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={passwordForm.confirmPassword}
                  onChange={(e) =>
                    setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                  }
                  disabled={isChangingPassword}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                disabled={isChangingPassword}
                className="w-full"
              >
                <Lock className="h-4 w-4" />
                {isChangingPassword ? 'Changing Password...' : 'Change Password'}
              </Button>
            </form>
          </Card>
        </div>

        {/* Right Column: Staff Management (6 Cols) */}
        <div className="lg:col-span-6">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
                  <Users className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="ui-section-title">Staff Counter Accounts</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Staff can generate bills & check stock, but cannot see wholesale purchase prices or store profits.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fetchStaff(true)}
                  aria-label="Refresh staff list"
                  title="Refresh staff list"
                  className="min-h-[44px] min-w-[44px] p-0 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isStaffLoading ? 'animate-spin' : ''}`} />
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setIsAddStaffOpen(true)}
                  className="text-sm"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  + Add Staff
                </Button>
              </div>
            </div>

            {/* Staff List */}
            <div className="mt-4">
              {isStaffLoading ? (
                <div className="space-y-3 py-2" role="status" aria-label="Loading staff accounts">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                      </div>
                      <div className="h-8 w-20 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : staffLoadError ? (
                <div className="ui-empty-state text-red-700" role="alert">
                  <div className="ui-empty-state-icon">
                    <AlertCircle aria-hidden="true" className="h-6 w-6" />
                  </div>
                  <p className="text-base">{staffLoadError}</p>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => fetchStaff(true)}
                    className="mt-1"
                  >
                    Try again
                  </Button>
                </div>
              ) : staffList.length === 0 ? (
                <div className="ui-empty-state">
                  <div className="ui-empty-state-icon">
                    <Users aria-hidden="true" className="h-6 w-6" />
                  </div>
                  <p className="text-base text-slate-600">
                    No staff members created yet. Click "+ Add Staff" to create counter logins for your store assistants.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 pt-4 lg:gap-0">
                  {staffList.map((st) => (
                    <Card
                      as="article"
                      key={st._id}
                      className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5 lg:rounded-none lg:border-0 lg:border-b lg:shadow-none"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-slate-900">{st.name}</span>
                          <Badge variant={st.isActive ? 'success' : 'danger'} className="uppercase tracking-wider">
                            {st.isActive ? 'Active' : 'Deactivated'}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 break-all font-mono text-sm text-slate-600">
                          <span>{st.email}</span>
                          <span className="hidden sm:inline">•</span>
                          <span>{st.phone}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant={st.isActive ? 'danger' : 'secondary'}
                          onClick={() => handleToggleStatus(st._id, st.isActive, st.name)}
                          className={`text-sm ${st.isActive ? '' : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}`}
                        >
                          {st.isActive ? 'Deactivate' : 'Activate'}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => handleDeleteStaff(st._id, st.name)}
                          aria-label={`Delete ${st.name} staff account`}
                          title="Delete staff account"
                          className="min-h-[44px] min-w-[44px] p-0 text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Add Staff Modal */}
      {isAddStaffOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <Card
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-staff-title"
            className="max-h-[90vh] w-full max-w-md overflow-y-auto p-5 sm:p-6"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 id="add-staff-title" className="ui-section-title flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-emerald-600" />
                Add Staff Member
              </h3>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsAddStaffOpen(false)}
                aria-label="Close add staff form"
                className="min-h-[44px] min-w-[44px] p-0 text-slate-500"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <form onSubmit={handleAddStaffSubmit} className="space-y-4 mt-4">
              <div>
                <label htmlFor="settings-staff-name" className="ui-field-label mb-1.5 block">
                  Staff Full Name *
                </label>
                <Input
                  id="settings-staff-name"
                  type="text"
                  required
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  placeholder="e.g. Suresh Kumar"
                />
              </div>

              <div>
                <label htmlFor="settings-staff-email" className="ui-field-label mb-1.5 block">
                  Staff Login Email *
                </label>
                <Input
                  id="settings-staff-email"
                  type="email"
                  required
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  placeholder="suresh@yourstore.com"
                />
              </div>

              <div>
                <label htmlFor="settings-staff-phone" className="ui-field-label mb-1.5 block">
                  Mobile Number *
                </label>
                <Input
                  id="settings-staff-phone"
                  type="tel"
                  required
                  value={staffForm.phone}
                  onChange={(e) => {
                    setStaffForm({ ...staffForm, phone: e.target.value });
                    setStaffPhoneError('');
                  }}
                  placeholder="9876501234"
                  aria-invalid={Boolean(staffPhoneError)}
                  className="font-mono"
                />
                {staffPhoneError && (
                  <p className="mt-1 text-sm text-red-600" role="alert">{staffPhoneError}</p>
                )}
              </div>

              <div>
                <label htmlFor="settings-staff-password" className="ui-field-label mb-1.5 block">
                  Assign Password * (Min 6 chars)
                </label>
                <Input
                  id="settings-staff-password"
                  type="password"
                  required
                  minLength={6}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="••••••••"
                />
              </div>

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-100 pt-2 sm:flex-row">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setIsAddStaffOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                >
                  Create Staff Account
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </PageContainer>
  );
};

export default Settings;
