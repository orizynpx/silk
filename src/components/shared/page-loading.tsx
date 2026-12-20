import { Loader2 } from "lucide-react";

interface PageLoadingProps {
  label?: string;
}

export function PageLoading({ label = "Memuat halaman..." }: PageLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] items-center justify-center p-6"
    >
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
