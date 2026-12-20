import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <Card className="max-w-md p-8 gap-4">
        <p className="text-sm font-medium text-destructive">403</p>
        <h1 className="text-2xl font-semibold tracking-tight text-card-foreground">
          Akses Ditolak
        </h1>
        <p className="text-sm text-muted-foreground">
          Kamu tidak memiliki izin untuk mengakses halaman ini.
        </p>
        <div className="pt-2">
          <Button render={<Link
            href="/" />}>
            Kembali ke Beranda
          </Button>
        </div>
      </Card>
    </main>
  );
}
