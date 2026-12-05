import { fireEvent, render, screen } from "@testing-library/react";
import RiderTripMap from "./RiderTripMap";

jest.mock("maplibre-gl", () => {
  class MockMap {
    addControl() {}
    once(event, callback) {
      if (event === "load") callback();
    }
    on() {}
    off() {}
    remove() {}
    flyTo() {}
    isStyleLoaded() { return true; }
    getSource() { return null; }
    getLayer() { return null; }
    addSource() {}
    addLayer() {}
    fitBounds() {}
  }
  class Marker {
    setLngLat() { return this; }
    addTo() { return this; }
  }
  class LngLatBounds {
    extend() {}
  }
  return {
    Map: MockMap,
    Marker,
    LngLatBounds,
    NavigationControl: jest.fn(),
    getVersion: () => "test",
    setWorkerUrl: jest.fn(),
  };
}, { virtual: true });

describe("RiderTripMap pickup address", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("lets a rider search for and select a typed pickup address", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        features: [{
          properties: {
            osm_id: 123,
            name: "Chợ Bến Thành",
            district: "Quận 1",
            city: "Hồ Chí Minh",
          },
          geometry: { coordinates: [106.7009, 10.7725] },
        }],
      }),
    });

    render(<RiderTripMap navigate={() => {}} />);

    fireEvent.change(screen.getByLabelText("ĐIỂM ĐÓN"), {
      target: { value: "Ben Thanh" },
    });

    const address = await screen.findByRole("button", {
      name: "Chợ Bến Thành, Quận 1, Hồ Chí Minh",
    });
    fireEvent.click(address);

    expect(screen.getByLabelText("ĐIỂM ĐÓN").value)
      .toBe("Chợ Bến Thành, Quận 1, Hồ Chí Minh");
  });
});
