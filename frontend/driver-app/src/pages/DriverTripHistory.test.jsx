import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import DriverTripHistory from "./DriverTripHistory";

describe("DriverTripHistory", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    window.sessionStorage.clear();
  });

  it("loads the current driver's completed trips and shows their details", async () => {
    const trip = {
      id: "trip-42",
      status: "PAID",
      price: 72000,
      createdAt: "2026-12-05T03:00:00Z",
      from: { latitude: 10.1, longitude: 106.2 },
      to: { latitude: 10.2, longitude: 106.3 },
    };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify([trip]),
    });
    window.sessionStorage.setItem("swiftride.driver.session", JSON.stringify({ accessToken: "driver-token" }));

    render(<DriverTripHistory />);

    expect(await screen.findByText("72.000đ")).toBeTruthy();
    expect(screen.getByText("Đã thanh toán")).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/trips\/me\/history$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer driver-token",
          "ngrok-skip-browser-warning": "true",
        }),
      }),
    );

    fireEvent.click(screen.getByText("Chi tiết"));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    expect(screen.getByText("trip-42")).toBeTruthy();
    expect(screen.getByText("10.10000, 106.20000 → 10.20000, 106.30000")).toBeTruthy();
  });

  it("shows an empty state when the driver has no completed trips", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "[]",
    });

    render(<DriverTripHistory />);

    expect(await screen.findByText("Bạn chưa có chuyến nào đã hoàn thành.")).toBeTruthy();
  });
});
