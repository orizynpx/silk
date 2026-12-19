import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <div className="max-w-md space-y-4 rounded-xl border border-border bg-card p-8 shadow-xs">
        <p className="text-sm font-medium text-destructive">403</p>
        <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
          Akses Ditolak
        </h1>
        <p className="text-sm text-muted-foreground">
          Kamu tidak memiliki izin untuk mengakses halaman ini.
        </p>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
