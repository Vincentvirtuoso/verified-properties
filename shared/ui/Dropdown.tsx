/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import React, {
  useState,
  useRef,
  useEffect,
  createContext,
  useContext,
  useCallback,
  useLayoutEffect,
} from "react";
import { cn } from "../utils";
import { motion, AnimatePresence } from "framer-motion";
import { Spinner } from "./Spinner";
import { createPortal } from "react-dom";

interface DropdownContextType {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  activeIndex: number;
  setActiveIndex: (index: number) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  placement: DropdownProps["placement"];
  offset: number;
  // NEW
  keepOpenOnInsideClick: boolean;
}

const DropdownContext = createContext<DropdownContextType | undefined>(
  undefined,
);

const useDropdownContext = () => {
  const context = useContext(DropdownContext);
  if (!context) {
    throw new Error("Dropdown components must be used within a Dropdown");
  }
  return context;
};

interface DropdownProps {
  children: React.ReactNode;
  className?: string;
  placement?: "bottom-start" | "bottom-end" | "top-start" | "top-end";
  offset?: number;
  onOpenChange?: (open: boolean) => void;
  /**
   * When true, clicking on items inside the dropdown content will NOT close
   * the dropdown. Clicking outside the content (or pressing Escape) still
   * closes it.
   *
   * @default false
   */
  keepOpenOnInsideClick?: boolean;
}

export function Dropdown({
  children,
  className,
  placement = "bottom-start",
  offset = 8,
  onOpenChange,
  keepOpenOnInsideClick = false, // NEW
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      setIsOpen(open);
      onOpenChange?.(open);
      if (!open) {
        setActiveIndex(-1);
      }
    },
    [onOpenChange],
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        contentRef.current?.contains(target)
      ) {
        return;
      }
      handleOpenChange(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen, handleOpenChange]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleOpenChange(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, handleOpenChange]);

  return (
    <DropdownContext.Provider
      value={{
        isOpen,
        setIsOpen: handleOpenChange,
        activeIndex,
        setActiveIndex,
        triggerRef,
        contentRef,
        placement,
        offset,
        keepOpenOnInsideClick, // NEW
      }}
    >
      <div className={cn("relative inline-block", className)}>{children}</div>
    </DropdownContext.Provider>
  );
}

interface DropdownTriggerProps {
  children: React.ReactNode;
  className?: string;
  asChild?: boolean;
  disabled?: boolean;
}

export function DropdownTrigger({
  children,
  className,
  asChild = false,
  disabled = false,
}: DropdownTriggerProps) {
  const { isOpen, setIsOpen, triggerRef } = useDropdownContext();

  const handleClick = () => {
    setIsOpen(!isOpen);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "Enter":
      case " ":
        e.preventDefault();
        setIsOpen(!isOpen);
        break;
      case "ArrowDown":
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        }
        break;
    }
  };

  if (asChild && React.isValidElement(children)) {
    const childElement = children as React.ReactElement<any>;
    return React.cloneElement(childElement, {
      ref: triggerRef,
      onClick: handleClick,
      onKeyDown: handleKeyDown,
      "aria-haspopup": "menu",
      "aria-expanded": isOpen,
      className: cn(childElement.props.className, className),
      disabled,
    });
  }

  return (
    <button
      ref={triggerRef}
      type="button"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      className={className}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

interface DropdownContentProps {
  children: React.ReactNode;
  className?: string;
}

export function DropdownContent({ children, className }: DropdownContentProps) {
  const { isOpen, contentRef, triggerRef, placement, offset, setActiveIndex } =
    useDropdownContext();

  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [adjustedPlacement, setAdjustedPlacement] = useState(placement);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || !contentRef.current) return;

    const triggerRect = triggerRef.current.getBoundingClientRect();
    const contentRect = contentRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    let currentVertical = placement?.startsWith("top") ? "top" : "bottom";
    let currentHorizontal = placement?.endsWith("end") ? "end" : "start";

    if (
      currentVertical === "bottom" &&
      triggerRect.bottom + contentRect.height > viewportHeight
    ) {
      if (triggerRect.top - contentRect.height > 0) {
        currentVertical = "top";
      }
    } else if (
      currentVertical === "top" &&
      triggerRect.top - contentRect.height < 0
    ) {
      if (triggerRect.bottom + contentRect.height < viewportHeight) {
        currentVertical = "bottom";
      }
    }

    if (
      currentHorizontal === "start" &&
      triggerRect.left + contentRect.width > viewportWidth
    ) {
      currentHorizontal = "end";
    } else if (
      currentHorizontal === "end" &&
      triggerRect.right - contentRect.width < 0
    ) {
      currentHorizontal = "start";
    }

    setAdjustedPlacement(`${currentVertical}-${currentHorizontal}` as any);

    let top = 0;
    let left = 0;

    if (currentVertical === "bottom") {
      top = triggerRect.bottom + offset;
    } else {
      top = triggerRect.top - contentRect.height - offset;
    }

    if (currentHorizontal === "start") {
      left = triggerRect.left;
    } else {
      left = triggerRect.right - contentRect.width;
    }

    setCoords({ top, left });
  }, [placement, offset, triggerRef, contentRef]);

  useLayoutEffect(() => {
    if (!isOpen) return;

    updatePosition();

    window.addEventListener("resize", updatePosition, true);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.removeEventListener("resize", updatePosition, true);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [isOpen, updatePosition]);

  const handleMouseEnter = () => setActiveIndex(-1);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={contentRef}
          initial={{
            opacity: 0,
            scale: 0.95,
            y: placement?.startsWith("top") ? 10 : -10,
          }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{
            opacity: 0,
            scale: 0.95,
            y: placement?.startsWith("top") ? 10 : -10,
          }}
          transition={{ duration: 0.12, ease: "easeOut" }}
          style={{
            position: "fixed",
            zIndex: 50,
            top: coords.top,
            left: coords.left,
          }}
          onMouseEnter={handleMouseEnter}
          className={cn(
            "min-w-30 bg-card rounded-lg shadow-lg border border-border py-1",
            "focus:outline-none",
            className,
          )}
          role="menu"
          aria-orientation="vertical"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

interface DropdownItemProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  icon?: React.ReactNode;
  shortcut?: string;
  destructive?: boolean;
  loading?: boolean;
  /**
   * Per-item override for whether clicking this item should close the
   * dropdown. When omitted, inherits from the parent Dropdown's
   * `keepOpenOnInsideClick` prop.
   */
  closeOnSelect?: boolean;
}

export function DropdownItem({
  children,
  className,
  onClick,
  disabled = false,
  icon,
  shortcut,
  destructive = false,
  loading = false,
  closeOnSelect, // NEW
}: DropdownItemProps) {
  const { setIsOpen, keepOpenOnInsideClick } = useDropdownContext();

  // Effective: per-item override wins, otherwise the dropdown's default.
  const shouldCloseOnSelect = closeOnSelect ?? !keepOpenOnInsideClick;

  const handleClick = () => {
    if (disabled) return;
    onClick?.();
    if (shouldCloseOnSelect) {
      setIsOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleClick();
    }
  };

  return (
    <div
      role="menuitem"
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "flex items-center justify-between px-3 py-2 mx-1 rounded-md",
        "cursor-pointer select-none outline-none",
        "transition-colors duration-150",
        disabled && "opacity-50 cursor-not-allowed",
        destructive
          ? "text-destructive hover:bg-destructive/30 focus:bg-destructive/30"
          : "text-foreground hover:text-primary hover:bg-card-foreground/10 focus:bg-card-foreground/20",
        className,
      )}
      aria-disabled={disabled}
    >
      <div className="flex items-center gap-2">
        {icon && !loading && <span className="w-4 h-4 shrink-0">{icon}</span>}
        {loading && <Spinner size="sm" />}
        <div className="text-sm">{children}</div>
      </div>
      {shortcut && (
        <span className="text-xs text-gray-400 ml-4">{shortcut}</span>
      )}
    </div>
  );
}

interface DropdownSeparatorProps {
  className?: string;
}

export function DropdownSeparator({ className }: DropdownSeparatorProps) {
  return (
    <div role="separator" className={cn("h-px bg-border my-1", className)} />
  );
}

export function DropdownLabel({ children, className }: DropdownLabelProps) {
  return (
    <div
      className={cn(
        "px-3 py-1.5 text-xs font-medium text-gray-500 uppercase tracking-wider",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface DropdownLabelProps {
  children: React.ReactNode;
  className?: string;
}

interface DropdownSubmenuProps {
  children: React.ReactNode;
  label: React.ReactNode;
  icon?: React.ReactNode;
}

export function DropdownSubmenu({
  children,
  label,
  icon,
}: DropdownSubmenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout>(null);

  const handleMouseEnter = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150);
  };

  return (
    <div
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className="flex items-center justify-between px-3 py-2 mx-1 rounded-md hover:bg-gray-100 cursor-pointer">
        <div className="flex items-center gap-2">
          {icon && <span className="w-4 h-4">{icon}</span>}
          <span className="text-sm text-gray-700">{label}</span>
        </div>
        <svg
          className="w-4 h-4 text-gray-400"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5l7 7-7 7"
          />
        </svg>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.1 }}
            className="absolute left-full top-0 ml-1 min-w-50 bg-white rounded-lg shadow-lg border border-gray-200 py-1"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
