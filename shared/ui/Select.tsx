import React from "react";
import { FieldLabel } from "./FieldLabel";
import { cn } from "../utils";
import { LuChevronDown } from "react-icons/lu";

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectProps = {
  id?: string;
  label?: string;
  "aria-label"?: string;
  options: SelectOption[];
  required?: boolean;
  className?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  name?: string;
  showPlaceholder?: boolean;
  startPlaceholder?: string;
  disabled?: boolean;
};
const Select = ({
  label,
  options,
  required,
  className,
  value,
  id,
  "aria-label": ariaLabel,
  error,
  onChange,
  showPlaceholder = true,
  startPlaceholder = "Select",
  disabled,
  ...props
}: SelectProps) => {
  const selectId = id
    ? id
    : label
      ? `select-${label.replace(/\s+/g, "-").toLowerCase()}`
      : undefined;

  return (
    <div>
      {label && selectId && (
        <FieldLabel htmlFor={selectId}>
          {label}
          {required && <span className="text-destructive ml-1">*</span>}
        </FieldLabel>
      )}
      <div className="relative">
        <select
          id={selectId}
          aria-label={label ?? ariaLabel}
          value={value ?? ""}
          className={cn(
            "bg-background border border-border rounded-xl px-5 py-2.5 text-sm w-full appearance-none pr-10 cursor-pointer text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent hover:border-border/80 disabled:cursor-not-allowed disabled:opacity-90 transition-colors",
            className,
          )}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          {...props}
        >
          {showPlaceholder && (label || ariaLabel) && (
            <option value="">
              {startPlaceholder} {label || ariaLabel}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-muted">
          <LuChevronDown className="h-4 w-4" />
        </div>
      </div>
      {error && <p className="text-destructive text-xs mt-1.5">{error}</p>}
    </div>
  );
};

export default Select;
