interface PageLoadingProps {
  label?: string;
}

export function PageLoading({ label = "Memuat halaman..." }: PageLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] items-center justify-center p-6 text-sm text-muted-foreground"
    >
      {label}
    </div>
  );
}
