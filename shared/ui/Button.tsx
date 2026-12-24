import Link from "next/link";
import { Slot } from "@radix-ui/react-slot";
import { ButtonHTMLAttributes, forwardRef, ReactNode } from "react";
import { LuArrowRight } from "react-icons/lu";
import { cn } from "../utils";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type Size = "xs" | "sm" | "md" | "lg" | "xl" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  /** Render the child element instead of a button, merging props and classes into it. */
  asChild?: boolean;
  /** Render as a Next.js Link. */
  href?: string;
  showArrow?: boolean;
  disableFocus?: boolean;
}

const base =
  "group inline-flex select-none items-center justify-center rounded-xl font-medium " +
  "transition-[background-color,box-shadow,transform,opacity] duration-200 " +
  "cursor-pointer active:scale-95 " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

const variantStyles: Record<Variant, string> = {
  primary:
    "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:shadow",
  secondary: "bg-neutral-600 text-secondary-foreground hover:bg-neutral-600/80",
  outline:
    "border border-border bg-background text-foreground hover:bg-muted/20",
  ghost: "text-foreground hover:bg-muted/20",
  danger:
    "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
};

const sizeStyles: Record<Size, string> = {
  xs: "gap-1.5 px-3 py-1.5 text-xs",
  sm: "gap-2 px-4 py-2 text-sm",
  md: "gap-2 px-6 py-2.5 text-base",
  lg: "gap-2.5 px-8 py-3 text-lg",
  xl: "gap-3 px-10 py-4 text-xl",
  icon: "aspect-square p-2.5",
};

const focusStyles: Record<Variant, string> = {
  primary:
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
  secondary:
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
  outline:
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
  ghost:
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0",
  danger:
    "focus-visible:ring-2 focus-visible:ring-destructive/40 focus-visible:ring-offset-0",
};

function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

interface ContentProps extends Pick<
  ButtonProps,
  | "isLoading"
  | "loadingText"
  | "leftIcon"
  | "rightIcon"
  | "showArrow"
  | "children"
> {}

function ButtonContent({
  isLoading,
  loadingText,
  leftIcon,
  rightIcon,
  showArrow,
  children,
}: ContentProps) {
  return (
    <>
      {isLoading ? (
        <Spinner />
      ) : leftIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}

      {isLoading && loadingText ? loadingText : children}

      {!isLoading && rightIcon ? (
        <span className="inline-flex shrink-0" aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}

      {!isLoading && showArrow ? (
        <span
          className="inline-flex shrink-0 transition-transform duration-300 group-hover:translate-x-0.5"
          aria-hidden="true"
        >
          <LuArrowRight />
        </span>
      ) : null}
    </>
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      isLoading = false,
      loadingText,
      leftIcon,
      rightIcon,
      fullWidth = false,
      asChild = false,
      href,
      showArrow = false,
      disableFocus = false,
      className,
      children,
      disabled,
      type = "button",
      ...props
    },
    ref,
  ) {
    const isDisabled = disabled || isLoading;

    const classes = cn(
      base,
      variantStyles[variant],
      sizeStyles[size],
      disableFocus === false && focusStyles[variant],
      fullWidth && "w-full",
      className,
    );

    const content = (
      <ButtonContent
        isLoading={isLoading}
        loadingText={loadingText}
        leftIcon={leftIcon}
        rightIcon={rightIcon}
        showArrow={showArrow}
      >
        {children}
      </ButtonContent>
    );

    if (asChild) {
      return (
        <Slot
          ref={ref}
          className={classes}
          aria-busy={isLoading || undefined}
          aria-disabled={isDisabled || undefined}
          {...props}
        >
          {children}
        </Slot>
      );
    }

    if (href) {
      // Links can't be disabled, so render a non-interactive span instead.
      if (isDisabled) {
        return (
          <span
            className={cn(classes, "pointer-events-none")}
            aria-disabled="true"
          >
            {content}
          </span>
        );
      }

      return (
        <Link
          href={href}
          className={classes}
          aria-busy={isLoading || undefined}
          {...(props as object)}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        ref={ref}
        type={type}
        className={classes}
        disabled={isDisabled}
        aria-busy={isLoading || undefined}
        {...props}
      >
        {content}
      </button>
    );
  },
);

Button.displayName = "Button";

export interface IconButtonProps extends Omit<
  ButtonProps,
  "children" | "size"
> {
  icon: ReactNode;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton({ icon, label, variant = "ghost", ...props }, ref) {
    return (
      <Button
        ref={ref}
        variant={variant}
        size="icon"
        aria-label={label}
        title={label}
        {...props}
      >
        {icon}
      </Button>
    );
  },
);

IconButton.displayName = "IconButton";
