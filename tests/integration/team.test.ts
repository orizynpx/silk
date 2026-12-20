import { describe, expect, it } from "vitest";
import { EventOrganizerRole, Role } from "@prisma/client";
import {
  TEAM_SEARCH_LIMIT,
  canManageEventTeam,
  isEligibleTeamCandidateRole,
  searchTeamCandidatesSchema,
  validateTeamMemberRemoval,
  validateTeamRoleChange,
} from "@/features/events/team-rules";

describe("Event team management domain rules (US11)", () => {
  it("enforces >=2 char search query and max 5 candidates limit", () => {
    expect(TEAM_SEARCH_LIMIT).toBe(5);
    expect(
      searchTeamCandidatesSchema.safeParse({
        eventId: "11111111-1111-4111-8111-111111111111",
        query: "a",
      }).success
    ).toBe(false);

    expect(
      searchTeamCandidatesSchema.safeParse({
        eventId: "11111111-1111-4111-8111-111111111111",
        query: "an",
      }).success
    ).toBe(true);

    expect(isEligibleTeamCandidateRole(Role.student)).toBe(true);
    expect(isEligibleTeamCandidateRole(Role.organization)).toBe(true);
    expect(isEligibleTeamCandidateRole(Role.admin)).toBe(false);
  });

  it("protects creator and self from removal and refuses manager mutations", () => {
    expect(canManageEventTeam(EventOrganizerRole.creator)).toBe(true);
    expect(canManageEventTeam(EventOrganizerRole.owner)).toBe(true);
    expect(canManageEventTeam(EventOrganizerRole.manager)).toBe(false);

    // Creator cannot be removed
    const removeCreator = validateTeamMemberRemoval({
      actorId: "owner-1",
      actorRole: EventOrganizerRole.owner,
      targetUserId: "creator-1",
      targetRole: EventOrganizerRole.creator,
    });
    expect(removeCreator.ok).toBe(false);

    // Nobody can remove self
    const removeSelf = validateTeamMemberRemoval({
      actorId: "owner-1",
      actorRole: EventOrganizerRole.owner,
      targetUserId: "owner-1",
      targetRole: EventOrganizerRole.owner,
    });
    expect(removeSelf.ok).toBe(false);

    // Manager cannot remove anyone
    const managerRemove = validateTeamMemberRemoval({
      actorId: "mgr-1",
      actorRole: EventOrganizerRole.manager,
      targetUserId: "mgr-2",
      targetRole: EventOrganizerRole.manager,
    });
    expect(managerRemove.ok).toBe(false);

    // Owner can remove another manager
    const ownerRemovesManager = validateTeamMemberRemoval({
      actorId: "owner-1",
      actorRole: EventOrganizerRole.owner,
      targetUserId: "mgr-2",
      targetRole: EventOrganizerRole.manager,
    });
    expect(ownerRemovesManager.ok).toBe(true);
  });

  it("allows owner <-> manager role switching while keeping creator immutable", () => {
    const changeCreator = validateTeamRoleChange({
      actorRole: EventOrganizerRole.owner,
      targetRole: EventOrganizerRole.creator,
      nextRole: EventOrganizerRole.manager,
    });
    expect(changeCreator.ok).toBe(false);

    const managerTriesSwitch = validateTeamRoleChange({
      actorRole: EventOrganizerRole.manager,
      targetRole: EventOrganizerRole.manager,
      nextRole: EventOrganizerRole.owner,
    });
    expect(managerTriesSwitch.ok).toBe(false);

    const validSwitch = validateTeamRoleChange({
      actorRole: EventOrganizerRole.creator,
      targetRole: EventOrganizerRole.manager,
      nextRole: EventOrganizerRole.owner,
    });
    expect(validSwitch.ok).toBe(true);
  });
});
