import { describe, expect, it } from "vitest";
import { Role, VerificationStatus } from "@prisma/client";
import {
  isEventOfficial,
  isOrganizationOfficial,
} from "@/lib/domain/official";

describe("official status derivation", () => {
  it("returns true only for verified organizations with official=true", () => {
    expect(
      isOrganizationOfficial({
        verificationStatus: VerificationStatus.verified,
        official: true,
      })
    ).toBe(true);

    expect(
      isOrganizationOfficial({
        verificationStatus: VerificationStatus.verified,
        official: false,
      })
    ).toBe(false);

    expect(
      isOrganizationOfficial({
        verificationStatus: VerificationStatus.pending,
        official: true,
      })
    ).toBe(false);

    expect(
      isOrganizationOfficial({
        verificationStatus: VerificationStatus.rejected,
        official: true,
      })
    ).toBe(false);
  });

  it("never marks student-created events as official", () => {
    expect(
      isEventOfficial({
        role: Role.student,
        organizationProfile: {
          verificationStatus: VerificationStatus.verified,
          official: true,
        },
      })
    ).toBe(false);

    expect(
      isEventOfficial({
        role: Role.organization,
        organizationProfile: {
          verificationStatus: VerificationStatus.verified,
          official: true,
        },
      })
    ).toBe(true);
  });
});
