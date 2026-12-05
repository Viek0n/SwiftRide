import { getDriverHistory } from "./client";

describe("driver API client", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    window.sessionStorage.clear();
    global.fetch = originalFetch;
  });

  it("adds the driver token and ngrok bypass header to gateway requests", async () => {
    window.sessionStorage.setItem("swiftride.driver.session", JSON.stringify({
      accessToken: "driver-token",
    }));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "[]",
    });

    await expect(getDriverHistory()).resolves.toEqual([]);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/trips\/me\/history$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer driver-token",
          "ngrok-skip-browser-warning": "true",
        }),
      }),
    );
  });
});
