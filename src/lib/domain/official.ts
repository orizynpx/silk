import { Role, VerificationStatus } from "@prisma/client";

export interface OrganizationOfficialFields {
  verificationStatus: VerificationStatus;
  official: boolean;
}

export interface EventCreatorOfficialContext {
  role?: Role | null;
  organizationProfile?: OrganizationOfficialFields | null;
}

/**
 * Returns true only when an organization profile is currently verified AND flagged official.
 */
export function isOrganizationOfficial(
  profile: OrganizationOfficialFields | null | undefined
): boolean {
  if (!profile) return false;
  return (
    profile.verificationStatus === VerificationStatus.verified &&
    profile.official === true
  );
}

/**
 * Derives event official status at read time from the event creator's organization profile.
 * Student-created (or non-organization) events are never official.
 */
export function isEventOfficial(
  creator: EventCreatorOfficialContext | null | undefined
): boolean {
  if (!creator) return false;
  if (creator.role !== undefined && creator.role !== Role.organization) {
    return false;
  }
  return isOrganizationOfficial(creator.organizationProfile);
}
