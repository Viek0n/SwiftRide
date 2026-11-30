import { driverErrorMessage, getDriverUserId, recoverDriverPhase } from "./driverTripState";

test.each([["PICKUP", "pickup"], ["INPROGRESS", "inprogress"], ["COMPLETE", "payment"]])(
  "restores %s after reload instead of offering START", (status, phase) => {
    const trip = { id: "trip-1", status };
    expect(recoverDriverPhase(trip, { activeStage: "IN_MATCH" }, [])).toEqual({ phase, trip, offer: null });
  }
);

test("does not allow START when backend has an unresolved reservation", () => {
  expect(recoverDriverPhase(null, { activeStage: "IN_MATCH" }, []).phase).toBe("recovering");
  expect(recoverDriverPhase(null, { activeStage: "MATCH_FOUND" }, []).phase).toBe("recovering");
});

test("ignores stale offers and resumes backend matching state", () => {
  const now = Date.parse("2026-11-30T05:00:00Z");
  const stale = { status: "PENDING", expiresAt: "2026-11-30T04:59:00Z" };
  const accepted = { status: "ACCEPTED", expiresAt: "2026-11-30T05:01:00Z" };
  expect(recoverDriverPhase(null, { activeStage: "MATCHING" }, [stale, accepted], now).phase).toBe("matching");
  const offer = { status: "PENDING", expiresAt: "2026-11-30T05:01:00Z" };
  expect(recoverDriverPhase(null, { activeStage: "MATCH_FOUND" }, [stale, offer], now).offer).toBe(offer);
});

test("uses authenticated user id rather than profile document id", () => {
  expect(getDriverUserId({ user: { id: "user-1" }, driver: { id: "profile-1", userId: "user-1" } })).toBe("user-1");
  expect(getDriverUserId({ driver: { id: "profile-1", userId: "user-1" } })).toBe("user-1");
});

test("explains auth and stale offer errors", () => {
  expect(driverErrorMessage(401)).toMatch(/đăng nhập/);
  expect(driverErrorMessage(409, "Offer is no longer pending")).toMatch(/thay đổi/);
  expect(driverErrorMessage(500, "Internal Server Error")).not.toContain("Internal Server Error");
});
