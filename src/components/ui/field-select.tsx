"use client";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldSelectProps {
  id?: string;
  label?: string;
  name: string;
  value?: string | null;
  onValueChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function FieldSelect({
  id,
  label,
  name,
  value,
  onValueChange,
  options,
  placeholder,
  disabled,
  className,
}: FieldSelectProps) {
  const items = Object.fromEntries(
    options.map((option) => [option.value, option.label])
  );

  return (
    <div className="space-y-1.5">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <Select
        name={name}
        value={value}
        onValueChange={(next) => {
          if (typeof next === "string") {
            onValueChange(next);
          }
        }}
        items={items}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          className={cn("h-10 w-full", className)}
          aria-label={label}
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
    </div>
  );
}
