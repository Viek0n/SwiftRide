import { getRiderTrips } from "./client";

describe("rider API client", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    window.sessionStorage.clear();
    global.fetch = originalFetch;
  });

  it("adds the rider token and ngrok bypass header to gateway requests", async () => {
    window.sessionStorage.setItem("swiftride.rider.session", JSON.stringify({
      accessToken: "rider-token",
    }));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "[]",
    });

    await expect(getRiderTrips()).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/trips$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer rider-token",
          "ngrok-skip-browser-warning": "true",
        }),
      }),
    );
  });
});
