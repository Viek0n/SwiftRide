import { render, screen, waitFor } from "@testing-library/react";
import AppRouter from "./AppRouter";

jest.mock("../../pages/RiderTripMap", () => () => <div>Rider trip map</div>);

describe("rider app routes", () => {
  const originalScrollTo = window.scrollTo;

  afterEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState({}, "", "/");
    window.scrollTo = originalScrollTo;
  });

  it("sends removed driver-only routes to the rider map", async () => {
    window.sessionStorage.setItem("swiftride.rider.session", JSON.stringify({ accessToken: "token" }));
    window.history.replaceState({}, "", "/rider/orders/demo");
    window.scrollTo = jest.fn();

    render(<AppRouter />);

    expect(await screen.findByText("Rider trip map")).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe("/rider/map"));
  });
});
