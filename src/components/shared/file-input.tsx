"use client";

import { useId, useRef, type ComponentProps } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

export const FILE_INPUT_BUTTON_LABEL = "Pilih File";
export const FILE_INPUT_EMPTY_LABEL = "Belum ada file dipilih";

interface FileInputProps
  extends Omit<ComponentProps<"input">, "type" | "className" | "ref"> {
  /**
   * Status text owned by the parent's state (file name, "3 file dipilih", …).
   * Falls back to "Belum ada file dipilih". Rendered as plain, non-interactive
   * text — unlike the browser's native "No file chosen", clicking it does
   * nothing and it is always in Indonesian.
   */
  selectedLabel?: string | null;
  className?: string;
}

/**
 * File picker that replaces the native <input type="file"> UI
 * (bug: native-file-input-ux). The real input stays in the DOM, visually
 * hidden, so accept/multiple/disabled and onChange keep their native behavior.
 * The dialog opens from the "Pilih File" button (or a field <Label htmlFor>
 * pointing at the input); the status text next to it is never a trigger.
 */
export function FileInput({
  id,
  selectedLabel,
  disabled,
  className,
  ...inputProps
}: FileInputProps) {
  const generatedId = useId();
  const inputId = id ?? `${generatedId}-input`;
  const statusId = `${generatedId}-status`;
  const ref = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <input
        {...inputProps}
        ref={ref}
        id={inputId}
        type="file"
        disabled={disabled}
        tabIndex={-1}
        className="sr-only"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        aria-describedby={statusId}
        onClick={() => ref.current?.click()}
      >
        {FILE_INPUT_BUTTON_LABEL}
      </Button>
      <span
        id={statusId}
        aria-live="polite"
        className="min-w-0 truncate text-sm text-muted-foreground"
      >
        {selectedLabel || FILE_INPUT_EMPTY_LABEL}
      </span>
    </div>
  );
}
