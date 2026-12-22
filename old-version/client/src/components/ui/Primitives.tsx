import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import React from 'react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', children, ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
      primary: 'bg-primary text-white hover:bg-primary-hover shadow-sm disabled:opacity-50',
      secondary: 'bg-primary/10 text-primary hover:bg-primary/20 dark:bg-primary/20 dark:hover:bg-primary/30',
      outline:
        'border border-border bg-surface hover:bg-black/5 dark:hover:bg-white/5 text-current',
      ghost: 'hover:bg-black/5 dark:hover:bg-white/10 text-current',
      danger: 'bg-danger text-white hover:bg-danger/90',
    };
    const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
      sm: 'h-8 px-3.5 text-xs',
      md: 'h-10 px-5 text-sm',
      lg: 'h-12 px-6 text-base',
      icon: 'h-10 w-10 p-0',
    };

    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);
Button.displayName = 'Button';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className, children, ...props }) => (
  <div
    className={cn(
      'rounded-2xl bg-surface border border-border shadow-soft transition-colors',
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

export const Badge: React.FC<{
  variant?: 'orange' | 'success' | 'info' | 'warning' | 'danger' | 'neutral';
  className?: string;
  children: React.ReactNode;
}> = ({ variant = 'orange', className, children }) => {
  const styles = {
    orange: 'bg-primary/12 text-primary border-primary/20',
    success: 'bg-success/12 text-success border-success/20',
    info: 'bg-info/12 text-info border-info/20',
    warning: 'bg-warning/15 text-amber-700 dark:text-warning border-warning/25',
    danger: 'bg-danger/12 text-danger border-danger/20',
    neutral: 'bg-black/5 dark:bg-white/10 text-muted-foreground border-border',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[variant],
        className,
      )}
    >
      {children}
    </span>
  );
};

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm placeholder:text-muted-foreground focus:border-primary focus:outline-none transition-colors',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-xl bg-black/8 dark:bg-white/10', className)} />
);

export const Modal: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ open, onOpenChange, title, description, children, className }) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs" />
      <Dialog.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-surface p-6 shadow-2xl max-h-[90vh] overflow-y-auto',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <Dialog.Title className="font-display text-lg font-bold">{title}</Dialog.Title>
            {description && (
              <Dialog.Description className="text-sm text-muted-foreground mt-0.5">
                {description}
              </Dialog.Description>
            )}
          </div>
          <Dialog.Close asChild>
            <button
              aria-label="Close dialog"
              className="rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10 text-muted-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </Dialog.Close>
        </div>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

export const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useAppStore();

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.variant === 'success' ? CheckCircle2 : t.variant === 'danger' || t.variant === 'warning' ? AlertCircle : Info;
          const iconColor =
            t.variant === 'success'
              ? 'text-success'
              : t.variant === 'danger'
                ? 'text-danger'
                : t.variant === 'warning'
                  ? 'text-warning'
                  : 'text-primary';

          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-xl"
            >
              <Icon className={cn('h-5 w-5 shrink-0 mt-0.5', iconColor)} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold leading-snug">{t.title}</p>
                {t.description && (
                  <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{t.description}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-muted-foreground hover:text-current p-0.5"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
