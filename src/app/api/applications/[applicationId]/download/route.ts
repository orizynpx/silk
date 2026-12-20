import { NextResponse, type NextRequest } from "next/server";
import { getActionUser } from "@/lib/auth/dal";
import { STORAGE_BUCKETS, downloadStorageObject } from "@/lib/storage";
import {
  PRIVATE_NO_STORE_CACHE_CONTROL,
  authorizeApplicationZipAccess,
  buildContentDispositionAttachment,
} from "@/features/files/authorization";
import { buildZipArchive, type ZipInputEntry } from "@/features/files/zip";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ applicationId: string }> }
) {
  const auth = await getActionUser();
  if (!auth.ok) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl, 302);
  }

  const { applicationId } = await context.params;
  const access = await authorizeApplicationZipAccess(applicationId, {
    id: auth.user.id,
    role: auth.user.role,
  });

  if (access.status === "not_found") {
    return new NextResponse("Lamaran atau lampiran tidak ditemukan.", {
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

  const entries: ZipInputEntry[] = [];
  for (const att of access.attachments) {
    const bytes = await downloadStorageObject(
      STORAGE_BUCKETS.APPLICATION_ATTACHMENTS,
      att.storageKey
    );
    if (!bytes) {
      return new NextResponse("Sebagian file lampiran tidak ditemukan.", {
        status: 404,
        headers: { "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL },
      });
    }
    entries.push({
      filename: att.originalFilename,
      data: bytes,
    });
  }

  const zipBytes = buildZipArchive(entries);

  return new NextResponse(Buffer.from(zipBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": buildContentDispositionAttachment(
        `lamaran-${access.applicationId}.zip`
      ),
      "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
