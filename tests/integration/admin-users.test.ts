import { describe, expect, it, vi } from "vitest";
import { Role, type PrismaClient } from "@prisma/client";
import { deleteNonAdminUserWithCascade } from "@/features/admin/delete-user";

describe("Admin user lifecycle & single-admin protections (US17)", () => {
  it("refuses permanently deleting the single admin account", async () => {
    const tx = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "admin-1",
          authUserId: "auth-admin-1",
          username: "admin",
          name: "Admin SILK",
          role: Role.admin,
          avatarStorageKey: null,
          applications: [],
          createdEvents: [],
        })),
        delete: vi.fn(),
      },
      auditLogEntry: {
        create: vi.fn(),
      },
    };

    const db = {
      $transaction: vi.fn(async <T>(fn: (c: typeof tx) => Promise<T>) => fn(tx)),
    } as unknown as PrismaClient;

    await expect(
      deleteNonAdminUserWithCascade({
        userId: "admin-1",
        actor: { id: "admin-1", name: "Admin SILK" },
        prismaClient: db,
      })
    ).rejects.toThrow(/admin tidak dapat dihapus/i);

    expect(tx.user.delete).not.toHaveBeenCalled();
  });

  it("cascades non-admin user deletion, collects avatar + own & created-event attachments, writes user.deleted audit, and cleans up Storage + Auth", async () => {
    const audits: Array<Record<string, unknown>> = [];
    const removedAvatars: string[] = [];
    const removedAttachments: string[] = [];
    const deletedAuthUsers: string[] = [];

    const tx = {
      user: {
        findUnique: vi.fn(async () => ({
          id: "student-1",
          authUserId: "auth-student-1",
          username: "2410817110001",
          name: "Budi",
          role: Role.student,
          avatarStorageKey: "avatars/student-1/pic.png",
          applications: [
            {
              attachments: [
                { storageKey: "application-attachments/student-1/cv.pdf" },
              ],
            },
          ],
          createdEvents: [
            {
              vacancies: [
                {
                  applications: [
                    {
                      attachments: [
                        {
                          storageKey:
                            "application-attachments/other-student/doc.pdf",
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        })),
        delete: vi.fn(async () => ({ id: "student-1" })),
      },
      auditLogEntry: {
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
          audits.push(data);
          return { id: "audit-1" };
        }),
      },
    };

    const db = {
      $transaction: vi.fn(async <T>(fn: (c: typeof tx) => Promise<T>) => fn(tx)),
    } as unknown as PrismaClient;

    const result = await deleteNonAdminUserWithCascade({
      userId: "student-1",
      actor: { id: "admin-1", name: "Admin SILK" },
      prismaClient: db,
      removeAvatar: async (keys) => {
        removedAvatars.push(...keys);
      },
      removeAttachments: async (keys) => {
        removedAttachments.push(...keys);
      },
      deleteAuthUser: async (authId) => {
        deletedAuthUsers.push(authId);
      },
    });

    expect(result.userId).toBe("student-1");
    expect(audits[0]?.action).toBe("user.deleted");
    expect(removedAvatars).toEqual(["avatars/student-1/pic.png"]);
    expect(removedAttachments).toEqual([
      "application-attachments/student-1/cv.pdf",
      "application-attachments/other-student/doc.pdf",
    ]);
    expect(deletedAuthUsers).toEqual(["auth-student-1"]);
  });
});
