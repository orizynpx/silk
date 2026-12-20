"use client";

import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface FilterSelectOption {
  value: string;
  label: string;
}

interface FilterSelectProps {
  name: string;
  defaultValue?: string;
  options: readonly FilterSelectOption[];
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

export function FilterSelect({
  name,
  defaultValue = "",
  options,
  ariaLabel,
  placeholder,
  className,
}: FilterSelectProps) {
  const items = Object.fromEntries(
    options.map((option) => [option.value, option.label])
  );

  return (
    <Select name={name} defaultValue={defaultValue} items={items}>
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn("h-9 min-w-36", className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
