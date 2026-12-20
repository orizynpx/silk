import type {
  ApplicationStatus,
  EventOrganizerRole,
  InterviewFormat,
  OrganizationLevel,
  Role,
  VacancyStatus,
  VerificationStatus,
} from "@prisma/client";
import { AUDIT_ACTION_LABELS, getAuditActionLabel } from "@/lib/domain/audit";

export const ROLE_LABELS: Record<Role, string> = {
  student: "Mahasiswa",
  organization: "Organisasi",
  admin: "Admin",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending: "Menunggu",
  interviewing: "Wawancara",
  accepted: "Diterima",
  rejected: "Ditolak",
};

export const ORGANIZATION_LEVEL_LABELS: Record<OrganizationLevel, string> = {
  study_program: "Himpunan Prodi",
  faculty: "BEM-DPM Fakultas",
  university: "UKM-Ormawa Universitas",
};

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  pending: "Menunggu",
  verified: "Terverifikasi",
  rejected: "Ditolak",
};

export const VACANCY_STATUS_LABELS: Record<VacancyStatus, string> = {
  OPEN: "Dibuka",
  CLOSED: "Ditutup",
};

export const ORGANIZER_ROLE_LABELS: Record<EventOrganizerRole, string> = {
  creator: "Pembuat",
  owner: "Pemilik",
  manager: "Pengelola",
};

export const INTERVIEW_FORMAT_LABELS: Record<InterviewFormat, string> = {
  online: "Daring (Online)",
  offline: "Luring (Offline)",
};

export const COMMON_COPY = {
  forgotPasswordNotice: "Lupa kata sandi? Hubungi admin.",
  noRequiredSkills: "tidak ada skill khusus yang dibutuhkan",
  registrationClosed: "Pendaftaran ditutup",
  academicNotCompleted: "belum dilengkapi",
  pendingOrgBanner:
    "Akun sedang ditinjau admin — kamu belum dapat membuat kegiatan",
  rejectedOrgBanner:
    "Verifikasi organisasi ditolak. Perbarui profil organisasi kamu untuk mengajukan verifikasi ulang atau hubungi admin.",
  needsReviewEmphasis: "perlu ditinjau",
  recommendedBadge: "Direkomendasikan",
  officialBadge: "Resmi",
} as const;

export { AUDIT_ACTION_LABELS, getAuditActionLabel };
