import { describe, expect, it, vi } from "vitest";
import {
  AUDIT_ACTIONS,
  AUDIT_TARGET_TYPES,
  buildAuditEntryData,
  getAuditActionLabel,
  writeAuditEntry,
  type AuditDbClient,
} from "@/lib/domain/audit";
import {
  validateImageBytes,
  validatePdfBytes,
} from "@/lib/storage";

describe("audit metadata and storage magic-byte validation", () => {
  it("builds normalized audit entry snapshots and writes via transaction client", async () => {
    const data = buildAuditEntryData({
      actorId: "admin-1",
      actorName: "  Admin SILK  ",
      action: AUDIT_ACTIONS.APPLICATION_UPDATED,
      targetType: AUDIT_TARGET_TYPES.APPLICATION,
      targetId: "app-123",
      metadata: {
        previousStatus: "pending",
        newStatus: "interviewing",
        feedbackPresence: true,
      },
    });

    expect(data.actorName).toBe("Admin SILK");
    expect(data.action).toBe("application.updated");
    expect(data.targetType).toBe("application");
    expect(data.targetId).toBe("app-123");
    expect(getAuditActionLabel(AUDIT_ACTIONS.APPLICATION_UPDATED)).toBe(
      "Status/evaluasi lamaran diperbarui"
    );

    const createMock = vi.fn(async () => ({ id: "audit-1" }));
    const tx = {
      auditLogEntry: { create: createMock },
    } as unknown as AuditDbClient;

    const created = await writeAuditEntry(tx, {
      actorId: "admin-1",
      actorName: "Admin SILK",
      action: AUDIT_ACTIONS.ORGANIZATION_APPROVED,
      targetType: AUDIT_TARGET_TYPES.ORGANIZATION,
      targetId: "org-1",
    });

    expect(created.id).toBe("audit-1");
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it("validates PDF and image magic bytes accurately", () => {
    const validPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    expect(validatePdfBytes(validPdf).valid).toBe(true);

    const fakePdf = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f]);
    expect(validatePdfBytes(fakePdf).valid).toBe(false);

    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00,
    ]);
    const pngRes = validateImageBytes(validPng);
    expect(pngRes.valid).toBe(true);
    if (pngRes.valid) {
      expect(pngRes.mimeType).toBe("image/png");
    }

    const fakeImg = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    expect(validateImageBytes(fakeImg).valid).toBe(false);
  });
});
