import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

const Toast = ({ type, message, onDismiss }) => {
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!message || type !== 'success') return undefined;

    const timer = window.setTimeout(() => dismissRef.current(), 4500);
    return () => window.clearTimeout(timer);
  }, [message, type]);

  if (!message) return null;

  const isSuccess = type === 'success';
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;

  return (
    <div
      className={`ui-toast ${isSuccess ? 'ui-toast-success' : 'ui-toast-danger'}`}
      role={isSuccess ? 'status' : 'alert'}
      aria-live={isSuccess ? 'polite' : 'assertive'}
    >
      <span className={`ui-toast-icon-wrap ${isSuccess ? 'ui-toast-icon-wrap-success' : 'ui-toast-icon-wrap-danger'}`}>
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="ui-toast-title">{isSuccess ? 'Success' : 'Action needed'}</p>
        <p className="ui-toast-message">{message}</p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ui-toast-dismiss"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
};

export default Toast;
