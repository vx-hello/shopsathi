import React from 'react';

const buttonVariants = {
  primary: 'ui-button-primary',
  secondary: 'ui-button-secondary',
  ghost: 'ui-button-ghost',
  danger: 'ui-button-danger',
};

export const Button = React.forwardRef(
  ({ variant = 'primary', type = 'button', className = '', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={`ui-button ${buttonVariants[variant] || buttonVariants.primary} ${className}`.trim()}
      {...props}
    />
  )
);
Button.displayName = 'Button';

export const Input = React.forwardRef(({ className = '', error = false, ...props }, ref) => (
  <input
    ref={ref}
    {...props}
    aria-invalid={error ? true : props['aria-invalid']}
    className={`ui-input ${className}`.trim()}
  />
));
Input.displayName = 'Input';

export const Card = ({ as: Element = 'div', className = '', children, ...props }) => (
  <Element className={`ui-card ${className}`.trim()} {...props}>
    {children}
  </Element>
);

export const Badge = ({ variant = 'neutral', className = '', children, ...props }) => (
  <span
    className={`ui-badge ui-badge-${variant} ${className}`.trim()}
    {...props}
  >
    {children}
  </span>
);

export const PageContainer = ({ className = '', children, ...props }) => (
  <div className={`ui-page-container ${className}`.trim()} {...props}>
    {children}
  </div>
);

export const Skeleton = ({ as: Element = 'span', className = '', ...props }) => (
  <Element
    className={`ui-skeleton ${className}`.trim()}
    aria-hidden="true"
    {...props}
  />
);
