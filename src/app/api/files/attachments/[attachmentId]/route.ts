import { NextResponse, type NextRequest } from "next/server";
import { getActionUser } from "@/lib/auth/dal";
import { STORAGE_BUCKETS, downloadStorageObject } from "@/lib/storage";
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  authorizeAttachmentAccess,
  buildContentDispositionAttachment,
} from "@/features/files/authorization";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ attachmentId: string }> }
) {
  const auth = await getActionUser();
  if (!auth.ok) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl, 302);
  }

  const { attachmentId } = await context.params;
  const access = await authorizeAttachmentAccess(attachmentId, {
    id: auth.user.id,
    role: auth.user.role,
  });

  if (access.status === "not_found") {
    return new NextResponse("Dokumen tidak ditemukan.", {
      status: 404,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  if (access.status === "forbidden") {
    return new NextResponse("Akses ditolak.", {
      status: 403,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  const bytes = await downloadStorageObject(
    STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
    access.attachment.storageKey
  );

  if (!bytes) {
    return new NextResponse("File tidak ditemukan di penyimpanan.", {
      status: 404,
      headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
    });
  }

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": buildContentDispositionAttachment(
        access.attachment.originalFilename
      ),
      "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
