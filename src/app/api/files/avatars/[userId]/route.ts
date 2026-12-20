import { NextResponse, type NextRequest } from "next/server";
import { getActionUser } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import {
  STORAGE_BUCKETS,
  detectImageMimeType,
  downloadStorageObject,
} from "@/lib/storage";
import { uuidSchema } from "@/lib/validation";
import { PRIVATE_NO_STORE_CACHE_CONTROL } from "@/features/files/authorization";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await getActionUser();
  if (!auth.ok) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl, 302);
  }

  const { userId } = await context.params;
  if (!uuidSchema.safeParse(userId).success) {
    return new NextResponse("Foto profil tidak ditemukan.", {
      status: 404,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarStorageKey: true },
  });

  if (!targetUser?.avatarStorageKey) {
    return new NextResponse("Foto profil tidak ditemukan.", {
      status: 404,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  const bytes = await downloadStorageObject(
    STORAGE_BUCKETS.AVATARS,
    targetUser.avatarStorageKey
  );

  if (!bytes) {
    return new NextResponse("Foto profil tidak ditemukan.", {
      status: 404,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  const contentType = detectImageMimeType(bytes) ?? "application/octet-stream";

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
