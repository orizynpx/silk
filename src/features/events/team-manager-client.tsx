"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EventOrganizerRole, Role } from "@prisma/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EVENT_ORGANIZER_ROLE_LABELS } from "@/features/events/schemas";
import {
  addTeamMember,
  changeTeamMemberRole,
  removeTeamMember,
  searchTeamCandidates,
  type TeamCandidateDto,
} from "@/features/events/team";
import { TEAM_SEARCH_MIN_CHARS } from "@/features/events/team-rules";

export interface TeamMemberRow {
  id: string;
  userId: string;
  name: string;
  userRole: Role;
  nim: string | null;
  organizerRole: EventOrganizerRole;
}

interface TeamManagerClientProps {
  eventId: string;
  currentUserId: string;
  canManage: boolean;
  members: readonly TeamMemberRow[];
}

export function TeamManagerClient({
  eventId,
  currentUserId,
  canManage,
  members,
}: TeamManagerClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<TeamCandidateDto[]>([]);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < TEAM_SEARCH_MIN_CHARS) {
      setSearchMessage(
        `Masukkan minimal ${TEAM_SEARCH_MIN_CHARS} karakter untuk mencari.`
      );
      setCandidates([]);
      return;
    }

    setSearchMessage(null);
    startTransition(async () => {
      const res = await searchTeamCandidates({ eventId, query: trimmed });
      if (!res.success) {
        setSearchMessage(res.error);
        setCandidates([]);
        return;
      }
      setCandidates(res.data);
      if (res.data.length === 0) {
        setSearchMessage("Tidak ada kandidat yang cocok.");
      }
    });
  }

  function handleAdd(
    userId: string,
    role: "owner" | "manager"
  ) {
    startTransition(async () => {
      const res = await addTeamMember({ eventId, userId, role });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Anggota berhasil ditambahkan ke tim.");
      setCandidates((prev) => prev.filter((c) => c.id !== userId));
      router.refresh();
    });
  }

  function handleRoleSwitch(
    userId: string,
    currentRole: EventOrganizerRole
  ) {
    const nextRole =
      currentRole === EventOrganizerRole.owner ? "manager" : "owner";
    startTransition(async () => {
      const res = await changeTeamMemberRole({
        eventId,
        userId,
        role: nextRole,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Peran anggota tim diperbarui.");
      router.refresh();
    });
  }

  function handleRemove(userId: string) {
    startTransition(async () => {
      const res = await removeTeamMember({ eventId, userId });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Anggota berhasil dihapus dari tim.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {canManage ? (
        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Tambah Anggota Tim</h2>
            <p className="text-xs text-muted-foreground">
              Cari mahasiswa atau organisasi berdasarkan nama atau NIM (minimal
              2 karakter, maksimal 5 hasil).
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={isPending}
              placeholder="Cari nama atau NIM..."
              className="flex h-9 flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
            />
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Mencari..." : "Cari"}
            </Button>
          </form>

          {searchMessage ? (
            <p className="text-xs text-muted-foreground">{searchMessage}</p>
          ) : null}

          {candidates.length > 0 ? (
            <ul className="divide-y divide-border rounded-md border border-border">
              {candidates.map((candidate) => (
                <li
                  key={candidate.id}
                  className="flex flex-col justify-between gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-medium text-foreground">
                      {candidate.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {candidate.role === Role.student
                        ? `Mahasiswa${candidate.nim ? ` · NIM ${candidate.nim}` : ""}`
                        : "Organisasi"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      disabled={isPending}
                      onClick={() => handleAdd(candidate.id, "owner")}
                    >
                      Tambah Pemilik
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleAdd(candidate.id, "manager")}
                    >
                      Tambah Pengelola
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : (
        <div
          role="status"
          className="rounded-md border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground"
        >
          Kamu masuk sebagai Pengelola (hanya baca). Hanya Pembuat atau Pemilik
          kegiatan yang dapat menambah, mengubah peran, atau menghapus anggota
          tim.
        </div>
      )}

      <section className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Nama</th>
              <th className="px-4 py-3">Akun</th>
              <th className="px-4 py-3">Peran Tim</th>
              {canManage ? <th className="px-4 py-3 text-right">Aksi</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((member) => {
              const isCreator =
                member.organizerRole === EventOrganizerRole.creator;
              const isSelf = member.userId === currentUserId;

              return (
                <tr key={member.id}>
                  <td className="px-4 py-3 font-medium">
                    {member.name}
                    {isSelf ? (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        (Kamu)
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {member.userRole === Role.student
                      ? `Mahasiswa${member.nim ? ` · ${member.nim}` : ""}`
                      : "Organisasi"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                      {EVENT_ORGANIZER_ROLE_LABELS[member.organizerRole]}
                    </span>
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3 text-right">
                      {isCreator ? (
                        <span className="text-xs text-muted-foreground">
                          Tetap
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={isPending}
                            onClick={() =>
                              handleRoleSwitch(
                                member.userId,
                                member.organizerRole
                              )
                            }
                          >
                            {member.organizerRole === EventOrganizerRole.owner
                              ? "Jadikan Pengelola"
                              : "Jadikan Pemilik"}
                          </Button>
                          {!isSelf ? (
                            <Button
                              type="button"
                              size="xs"
                              variant="destructive"
                              disabled={isPending}
                              onClick={() => handleRemove(member.userId)}
                            >
                              Hapus
                            </Button>
                          ) : null}
                        </div>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
