import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { Button, Card, Input } from '../components/UI';
import { Eye, EyeOff, Lock, Mail, AlertCircle, ArrowRight, ShieldCheck } from 'lucide-react';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedDemoRole, setSelectedDemoRole] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRecoverySubmitting, setIsRecoverySubmitting] = useState(false);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [formError, setFormError] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const resetParams = new URLSearchParams(location.hash.slice(1));
  const resetToken = resetParams.get('resetToken') || '';
  const resetUserId = resetParams.get('userId') || '';
  const isResetMode = Boolean(resetToken || resetUserId);

  const from = location.state?.from?.pathname || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !password) {
      setFormError('Please enter both email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(normalizedEmail, password);
      if (result.success) {
        navigate(from, { replace: true });
      } else {
        setFormError(result.message);
      }
    } catch (error) {
      console.error('Unexpected login error:', error);
      setFormError('Sign in failed unexpectedly. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestPasswordReset = async (e) => {
    e.preventDefault();
    setRecoveryError('');
    setRecoveryMessage('');

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setRecoveryError('Enter your email address to request a reset link.');
      return;
    }

    setIsRecoverySubmitting(true);
    try {
      const response = await api.post('/auth/forgot-password', { email: normalizedEmail });
      setRecoveryMessage(response.data.message);
    } catch (error) {
      setRecoveryError(
        error.response?.data?.message || 'Unable to request a reset link. Please try again.'
      );
    } finally {
      setIsRecoverySubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setRecoveryError('');
    setRecoveryMessage('');

    if (!resetToken || !resetUserId) {
      setRecoveryError('This password reset link is invalid. Request a new one.');
      return;
    }
    if (newPassword.length < 6) {
      setRecoveryError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setRecoveryError('The passwords do not match.');
      return;
    }

    setIsRecoverySubmitting(true);
    try {
      const response = await api.post('/auth/reset-password', {
        token: resetToken,
        userId: resetUserId,
        newPassword,
      });
      setRecoveryMessage(response.data.message);
      setNewPassword('');
      setConfirmNewPassword('');
      setForgotPasswordMode(false);
      navigate('/login', { replace: true });
    } catch (error) {
      setRecoveryError(
        error.response?.data?.message || 'Unable to reset your password. Please try again.'
      );
    } finally {
      setIsRecoverySubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand header */}
        <div className="flex justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-2xl font-black text-white shadow-lg shadow-emerald-900/10">
            ₹
          </div>
        </div>
        <h2 className="mt-4 text-center text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
          Welcome to Shop<span className="text-emerald-600">Sathi</span>
        </h2>
        <p className="mt-1 text-center text-sm text-slate-600">
          Your shop operations, all in one place.
        </p>
      </div>

      <div className="mt-8 w-full px-4 sm:mx-auto sm:max-w-md sm:px-0">
        <Card className="px-6 py-7 sm:px-8 sm:py-9">
          {formError && (
            <div
              id="login-error"
              role="alert"
              aria-live="polite"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-base text-red-700"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <span>{formError}</span>
            </div>
          )}
          {recoveryError && (
            <div
              id="recovery-error"
              role="alert"
              aria-live="polite"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-base text-red-700"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />
              <span>{recoveryError}</span>
            </div>
          )}
          {recoveryMessage && (
            <div
              role="status"
              aria-live="polite"
              className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-base text-emerald-800"
            >
              {recoveryMessage}
            </div>
          )}

          {!isResetMode && !forgotPasswordMode && (
          <div className="mb-6 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-sm">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Sign in to your shop account</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDemoRole('owner');
                  setPassword('Password@123');
                  setFormError('');
                }}
                disabled={isSubmitting}
                aria-label="Fill demo owner password"
                aria-pressed={selectedDemoRole === 'owner'}
                className={`ui-button min-h-[44px] w-full px-3 text-sm shadow-sm ${
                  selectedDemoRole === 'owner'
                    ? 'border-emerald-500 bg-emerald-100 text-emerald-950 ring-2 ring-emerald-500/30'
                    : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100/70'
                }`}
              >
                Shop Owner
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDemoRole('staff');
                  setPassword('Password@123');
                  setFormError('');
                }}
                disabled={isSubmitting}
                aria-label="Fill demo staff password"
                aria-pressed={selectedDemoRole === 'staff'}
                className={`ui-button min-h-[44px] w-full px-3 text-sm shadow-sm ${
                  selectedDemoRole === 'staff'
                    ? 'border-emerald-500 bg-emerald-100 text-emerald-950 ring-2 ring-emerald-500/30'
                    : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100/70'
                }`}
              >
                Staff Member
              </button>
            </div>
          </div>
          )}

          <form
            className="space-y-5"
            onSubmit={
              isResetMode
                ? handleResetPassword
                : forgotPasswordMode
                  ? handleRequestPasswordReset
                  : handleSubmit
            }
            aria-busy={isSubmitting || isRecoverySubmitting}
          >
            {!isResetMode && (
            <div>
              <label
                htmlFor="email"
                className="ui-field-label mb-2 block"
              >
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck="false"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formError) setFormError('');
                    setRecoveryError('');
                    setRecoveryMessage('');
                  }}
                  disabled={isSubmitting || isRecoverySubmitting}
                  aria-invalid={Boolean(formError || recoveryError)}
                  aria-describedby={
                    formError ? 'login-error' : recoveryError ? 'recovery-error' : undefined
                  }
                  placeholder="shopkeeper@example.com"
                  className="pl-10 pr-3"
                />
              </div>
            </div>
            )}

            {!isResetMode && !forgotPasswordMode && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="ui-field-label"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setForgotPasswordMode(true);
                    setFormError('');
                    setRecoveryError('');
                    setRecoveryMessage('');
                  }}
                  disabled={isSubmitting || isRecoverySubmitting}
                  className="min-h-[44px] px-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setSelectedDemoRole('');
                    if (formError) setFormError('');
                  }}
                  disabled={isSubmitting || isRecoverySubmitting}
                  aria-invalid={Boolean(formError)}
                  aria-describedby={formError ? 'login-error' : undefined}
                  placeholder="Enter your password"
                  className="pl-10 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isSubmitting || isRecoverySubmitting}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-r-lg text-slate-500 transition hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
            )}

            {isResetMode && (
              <>
                <div>
                  <label
                    htmlFor="new-password"
                    className="ui-field-label mb-2 block"
                  >
                    New Password
                  </label>
                  <Input
                    id="new-password"
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    disabled={isRecoverySubmitting}
                  />
                </div>
                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="ui-field-label mb-2 block"
                  >
                    Confirm New Password
                  </label>
                  <Input
                    id="confirm-new-password"
                    name="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    disabled={isRecoverySubmitting}
                  />
                </div>
              </>
            )}

            <div>
              <Button
                variant="primary"
                type="submit"
                disabled={isSubmitting || isRecoverySubmitting}
                className="w-full shadow-sm"
              >
                {isSubmitting || isRecoverySubmitting ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    {isResetMode
                      ? 'Resetting password...'
                      : forgotPasswordMode
                        ? 'Sending reset link...'
                        : 'Signing in...'}
                  </span>
                ) : (
                  <>
                    {isResetMode
                      ? 'Reset Password'
                      : forgotPasswordMode
                        ? 'Send Reset Link'
                        : 'Sign In to Shop'}
                    {!isResetMode && !forgotPasswordMode && <ArrowRight className="w-4 h-4" />}
                  </>
                )}
              </Button>
            </div>
            {(isResetMode || forgotPasswordMode) && (
              <button
                type="button"
                onClick={() => {
                  setForgotPasswordMode(false);
                  setFormError('');
                  setRecoveryError('');
                  setRecoveryMessage('');
                  if (isResetMode) navigate('/login', { replace: true });
                }}
                disabled={isRecoverySubmitting}
                className="ui-button ui-button-ghost w-full text-sm font-semibold"
              >
                Back to sign in
              </button>
            )}
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
            Secure access for your store team
          </div>
        </Card>

        {/* Footer Link */}
        <p className="mt-6 text-center text-sm text-slate-600">
          New shopkeeper on ShopSathi?{' '}
          <Link
            to="/register"
            className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
          >
            Create shop account
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
