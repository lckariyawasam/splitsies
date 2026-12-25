import { describe, expect, it } from "vitest";
import { creationCodeProblem, needsCreationCode } from "@/lib/creation-code";

const online = { TRIP_CREATION_CODE: "Purple otter 42", VERCEL: "1" };

describe("trip creation code", () => {
  it("accepts the right code, ignoring capitals and outer spaces", () => {
    expect(creationCodeProblem("Purple otter 42", online)).toBeNull();
    expect(creationCodeProblem("  purple OTTER 42 ", online)).toBeNull();
  });
  it.each(["", "purple otter", "purple otter 421", undefined, null, 42, {}])("refuses %j", (given) => {
    expect(creationCodeProblem(given, online)).toContain("isn't right");
  });
  it("stays closed online when no code is set", () => {
    for (const env of [{ VERCEL: "1" }, { VERCEL: "1", TRIP_CREATION_CODE: "  " }]) {
      expect(needsCreationCode(env)).toBe(true);
      expect(creationCodeProblem("", env)).toContain("New trips are off");
    }
  });
  it("isn't needed in local development unless one is set", () => {
    expect(needsCreationCode({})).toBe(false);
    expect(creationCodeProblem("", {})).toBeNull();
    expect(creationCodeProblem("", { TRIP_CREATION_CODE: "x" })).toContain("isn't right");
  });
});
