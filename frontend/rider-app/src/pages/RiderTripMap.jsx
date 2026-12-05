import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

maplibregl.setWorkerUrl(`${process.env.PUBLIC_URL || ""}/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);

const API = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const SESSION_KEY = "swiftride.rider.session";
const DEFAULT_CENTER = [106.70098, 10.77653];

const rasterStyle = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};

function getSession() {
  try { return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}"); }
  catch { return {}; }
}

async function api(path, options = {}) {
  const session = getSession();
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return null;
  const text = await response.text();
  let body = {};
  if (text) {
    try { body = JSON.parse(text); } catch { body = { message: text }; }
  }
  if (!response.ok) throw new Error(body.message || body.error || `Yêu cầu thất bại (${response.status})`);
  return body;
}

function photonAddress(properties = {}) {
  return [...new Set([
    properties.name,
    [properties.housenumber, properties.street]
      .filter(Boolean).join(" "),
    properties.district,
    properties.city,
    properties.state,
    properties.country,
  ].filter(Boolean))].join(", ");
}

async function geocode(query) {
  const params = new URLSearchParams({
    q: query,
    limit: "5",
    lat: "10.7769",
    lon: "106.7009",
  });

  const response = await fetch(
    `https://photon.komoot.io/api/?${params}`
  );

  if (!response.ok) {
    throw new Error("Không tìm được địa chỉ.");
  }

  const data = await response.json();

  return (data.features || []).map((feature, index) => ({
    place_id: `${feature.properties.osm_id}-${index}`,
    lat: feature.geometry.coordinates[1],
    lon: feature.geometry.coordinates[0],
    display_name: photonAddress(feature.properties),
  }));
}

async function reverseGeocode(lng, lat) {
  const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
    });

    const response = await fetch(
      `https://photon.komoot.io/reverse?${params}`
    );

    if (!response.ok) return fallback;

    const data = await response.json();
    return photonAddress(data.features?.[0]?.properties) || fallback;
  } catch {
    return fallback;
  }
}
function formatTripDistance(distanceMeters) {
  if (distanceMeters == null) return "Chưa có dữ liệu";
  const distance = Number(distanceMeters);
  if (!Number.isFinite(distance)) return "Chưa có dữ liệu";
  return distance >= 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
}

function formatTripFare(fare) {
  if (fare == null) return "Chưa có dữ liệu";
  const amount = Number(fare);
  return Number.isFinite(amount) ? `${amount.toLocaleString("vi-VN")}đ` : "Chưa có dữ liệu";
}

function drawRoute(map, coordinates) {
  if (!map.isStyleLoaded() || !Array.isArray(coordinates) || coordinates.length < 2) return false;
  const validCoordinates = coordinates.filter((point) =>
    Array.isArray(point) && point.length >= 2 && point.every(Number.isFinite)
  );
  if (validCoordinates.length < 2) return false;

  const feature = {
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates: validCoordinates },
  };
  if (map.getSource("trip-route")) {
    map.getSource("trip-route").setData(feature);
  } else {
    map.addSource("trip-route", { type: "geojson", data: feature });
  }
  if (!map.getLayer("trip-route")) {
    map.addLayer({
      id: "trip-route",
      type: "line",
      source: "trip-route",
      paint: { "line-color": "#2563eb", "line-width": 5 },
      layout: { "line-cap": "round", "line-join": "round" },
    });
  }

  const bounds = new maplibregl.LngLatBounds();
  validCoordinates.forEach((coordinate) => bounds.extend(coordinate));
  map.fitBounds(bounds, { padding: 100, duration: 500 });
  return true;
}

export default function RiderTripMap({ navigate }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const pickupMarkerRef = useRef(null);
  const destinationMarkerRef = useRef(null);
  const pickupSearchRequestRef = useRef(0);
  const [pickup, setPickup] = useState(null);
  const [destination, setDestination] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [pickupText, setPickupText] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [destinationText, setDestinationText] = useState("");
  const [pickupSearchResults, setPickupSearchResults] = useState([]);
  const [searchResults, setSearchResults] = useState([]);
  const [phase, setPhase] = useState("form");
  const [trip, setTrip] = useState(null);
  const [routeCoordinates, setRouteCoordinates] = useState(null);
  const routeCoordinatesRef = useRef(null);
  const [error, setError] = useState("");
  const [paymentUrl, setPaymentUrl] = useState("");
  const [bill, setBill] = useState(null);
  const [isCreatingTrip, setIsCreatingTrip] = useState(false);
  const [isConfirmingTrip, setIsConfirmingTrip] = useState(false);
  const [isRejectingTrip, setIsRejectingTrip] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: rasterStyle,
      center: DEFAULT_CENTER,
      zoom: 13,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    map.once("load", () => setMapLoaded(true));
    map.on("click", async (event) => {
      const point = [event.lngLat.lng, event.lngLat.lat];
      setDestination({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
      setDestinationText(await reverseGeocode(point[0], point[1]));
    });
    return () => map.remove();
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    if (pickup) {
      if (!pickupMarkerRef.current) pickupMarkerRef.current = new maplibregl.Marker({ color: "#2563eb" }).setLngLat([pickup.longitude, pickup.latitude]).addTo(mapRef.current);
      else pickupMarkerRef.current.setLngLat([pickup.longitude, pickup.latitude]);
    }
    if (destination) {
      if (!destinationMarkerRef.current) destinationMarkerRef.current = new maplibregl.Marker({ color: "#ef4444" }).setLngLat([destination.longitude, destination.latitude]).addTo(mapRef.current);
      else destinationMarkerRef.current.setLngLat([destination.longitude, destination.latitude]);
    }
  }, [pickup, destination]);

  useEffect(() => {
    if (!pickup || !destination || !mapRef.current) return;
    let cancelled = false;
    const straightLine = [[pickup.longitude, pickup.latitude], [destination.longitude, destination.latitude]];
    (async () => {
      let coordinates = straightLine;
      try {
        const route = await api("/matching/route", {
          method: "POST",
          body: JSON.stringify({ origin: pickup, destination }),
        });
        if (route?.geometry?.coordinates?.length > 1) coordinates = route.geometry.coordinates;
      } catch {}
      if (!cancelled) setRouteCoordinates(coordinates);
    })();
    return () => { cancelled = true; };
  }, [pickup, destination]);

  useEffect(() => {
    const map = mapRef.current;
    routeCoordinatesRef.current = routeCoordinates;
    if (!map || !mapLoaded || !routeCoordinates?.length || routeCoordinates.length < 2) return undefined;
    let cancelled = false;
    const renderRoute = () => {
      if (cancelled) return;
      if (!drawRoute(map, routeCoordinatesRef.current)) {
        map.once("idle", renderRoute);
      }
    };
    renderRoute();
    return () => {
      cancelled = true;
      map.off("load", renderRoute);
      map.off("idle", renderRoute);
    };
  }, [mapLoaded, routeCoordinates]);

  useEffect(() => {
    if (phase !== "waiting" && phase !== "assigned" && phase !== "inprogress" && phase !== "payment") return;
    const tripId = trip?.id;
    if (!tripId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const current = await api(`/trips/${tripId}/wait?sinceStatus=${encodeURIComponent(trip?.status || "")}`);
        if (cancelled || !current) {
          if (!cancelled) window.setTimeout(poll, 100);
          return;
        }
        setTrip(current);
        if (["MATCHINGFAIL", "CANCELLED"].includes(current.status)) setPhase("failed");
        if (current.status === "PICKUP") setPhase("assigned");
        if (current.status === "INPROGRESS") setPhase("inprogress");
        if (current.status === "COMPLETE") setPhase("payment");
        if (current.status === "PAID") setPhase("paid");
      } catch (requestError) {
        if (requestError?.message?.includes("204")) return;
        setError(requestError.message);
      }
      if (!cancelled && !["PAID", "CANCELLED", "MATCHINGFAIL"].includes(trip?.status)) poll();
    };
    poll();
    return () => { cancelled = true; };
  }, [phase, trip?.id, trip?.status]);

  useEffect(() => {
    if (phase !== "payment" || !trip?.id) return;
    let cancelled = false;
    const waitForBill = async () => {
      try {
        const currentBill = await api(`/payments/${trip.id}/wait`);
        if (cancelled) return;
        if (currentBill) setBill(currentBill);
        else window.setTimeout(waitForBill, 100);
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      }
    };
    waitForBill();
    return () => { cancelled = true; };
  }, [phase, trip?.id]);

  async function locateSelf() {
    pickupSearchRequestRef.current += 1;
    setError("");
    setPickupSearchResults([]);
    if (!navigator.geolocation) {
      setError("Trình duyệt không hỗ trợ định vị.");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const point = { latitude: coords.latitude, longitude: coords.longitude };
      setPickup(point);
      setPickupText(`${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`);
      mapRef.current?.flyTo({ center: [point.longitude, point.latitude], zoom: 16 });
      try {
        setPickupText(await reverseGeocode(point.longitude, point.latitude));
      } catch {
        // Keep the coordinates visible if address lookup is unavailable.
      } finally {
        setIsLocating(false);
      }
    }, () => {
      setError("Không thể truy cập vị trí. Hãy cho phép trình duyệt sử dụng vị trí của bạn.");
      setIsLocating(false);
    }, { enableHighAccuracy: true, timeout: 10000 });
  }

  async function searchPickup(value) {
    const requestId = ++pickupSearchRequestRef.current;
    setPickupText(value);
    setPickup(null);
    setPickupSearchResults([]);
    setError("");

    if (value.trim().length < 3) {
      return;
    }

    try {
      const results = await geocode(value.trim());
      if (requestId === pickupSearchRequestRef.current) setPickupSearchResults(results);
    } catch {
      if (requestId === pickupSearchRequestRef.current) {
        setPickupSearchResults([]);
        setError("Không kết nối được dịch vụ tìm địa chỉ. Hãy thử dùng vị trí hiện tại.");
      }
    }
  }

  async function searchDestination(value) {
  setDestinationText(value);
  setDestination(null);
  setError("");

  if (value.trim().length < 3) {
    setSearchResults([]);
    return;
  }

  try {
    const results = await geocode(value.trim());
    setSearchResults(results);
  } catch {
    setSearchResults([]);
    setError(
      "Không kết nối được dịch vụ tìm địa chỉ. Hãy nhấp bản đồ để chọn điểm đến."
    );
  }
}

  async function createTrip() {
    if (!pickup || !destination) {
      setError("Hãy chọn điểm đón và điểm đến.");
      return;
    }
    setError("");
    setIsCreatingTrip(true);
    try {
      const requestedTrip = await api("/trips", {
        method: "POST",
        body: JSON.stringify({ from: pickup, to: destination }),
      });
      const persistedRoute = requestedTrip.route?.geometry?.coordinates;
      if (Array.isArray(persistedRoute) && persistedRoute.length > 1) {
        setRouteCoordinates(persistedRoute);
      } else {
        setRouteCoordinates([[pickup.longitude, pickup.latitude], [destination.longitude, destination.latitude]]);
      }
      setTrip(requestedTrip);
      setBill(null);
      setPaymentUrl("");
      setPhase("confirm");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsCreatingTrip(false);
    }
  }

  async function confirmTrip() {
    if (!trip?.id) return;
    setError("");
    setIsConfirmingTrip(true);
    try {
      const matchingTrip = await api(`/trips/${trip.id}/rider-accept`, { method: "PATCH" });
      setTrip(matchingTrip);
      setPhase("waiting");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsConfirmingTrip(false);
    }
  }

  async function rejectRequestedTrip() {
    if (!trip?.id) return;
    setError("");
    setIsRejectingTrip(true);
    try {
      await api(`/trips/${trip.id}/rider-reject`, { method: "POST" });
      setTrip(null);
      setPhase("form");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsRejectingTrip(false);
    }
  }

  async function cancelTrip() {
    if (!trip?.id) return;
    setError("");
    try {
      await api(`/trips/${trip.id}/rider-cancel`, { method: "PATCH" });
      setTrip(null);
      setPhase("form");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function openPayment() {
    if (!bill) return;
    try {
      const result = await api(`/payments/${trip.id}/checkout`, {
        method: "POST",
        headers: {
          "Idempotency-Key": `${trip.id}-${Date.now()}`,
        },
      });
      const url = result.paymentUrl || result.payUrl || result.url;
      setPaymentUrl(url || "");
      if (url) window.location.assign(url);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="driver-map-fullscreen rider-trip-map">
      <div ref={containerRef} className="full-map maplibre-container" />
      <button className="map-location-button" aria-label="Vị trí của tôi" onClick={locateSelf}>◎</button>
      {phase === "form" && (
        <div className="map-start-panel rider-location-panel">
          <div className="ride-location-fields">
            <div className="destination-picker pickup-picker">
              <label className="ride-location-field" htmlFor="pickup-address">
                <span className="ride-location-marker pickup-marker" />
                <span className="ride-location-copy"><small>ĐIỂM ĐÓN</small>
                  <input id="pickup-address" value={pickupText} placeholder="Nhập địa chỉ đón" disabled={isLocating} onChange={(event) => searchPickup(event.target.value)} />
                </span>
              </label>
              <button
                type="button"
                className="pickup-location-button pickup-current-location"
                onClick={locateSelf}
                disabled={isLocating}
                aria-label="Dùng vị trí hiện tại làm điểm đón"
                aria-busy={isLocating}
              >
                <span className="locate-icon" aria-hidden="true">◎</span>
                {isLocating ? "Đang xác định vị trí..." : "Dùng vị trí hiện tại"}
              </button>
              {pickupSearchResults.length > 0 && (
                <div className="destination-options">
                  {pickupSearchResults.map((result) => (
                    <button key={result.place_id} type="button" onClick={() => {
                      pickupSearchRequestRef.current += 1;
                      const point = { latitude: Number(result.lat), longitude: Number(result.lon) };
                      setPickup(point);
                      setPickupText(result.display_name);
                      setPickupSearchResults([]);
                      mapRef.current?.flyTo({ center: [point.longitude, point.latitude], zoom: 16 });
                    }}>{result.display_name}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="ride-location-divider" />
            <div className="destination-picker">
              <label className="ride-location-field" htmlFor="destination-address">
                <span className="ride-location-marker destination-marker" />
                <span className="ride-location-copy"><small>ĐIỂM ĐẾN</small>
                  <input id="destination-address" value={destinationText} placeholder="Nhập địa chỉ hoặc nhấp bản đồ" onChange={(event) => searchDestination(event.target.value)} />
                </span>
              </label>
              {searchResults.length > 0 && (
                <div className="destination-options">
                  {searchResults.map((result) => (
                    <button key={result.place_id} type="button" onClick={() => {
                      const point = { latitude: Number(result.lat), longitude: Number(result.lon) };
                      setDestination(point);
                      setDestinationText(result.display_name);
                      setSearchResults([]);
                      mapRef.current?.flyTo({ center: [point.longitude, point.latitude], zoom: 16 });
                    }}>{result.display_name}</button>
                  ))}
                </div>
              )}
            </div>
          </div>
          {error && <p className="map-error" role="alert">{error}</p>}
          <button className="map-start-button rider-book-button" disabled={!pickup || !destination || isCreatingTrip} onClick={createTrip}>
            {isCreatingTrip ? "ĐANG TẢI CHUYẾN..." : "HIỂN THỊ CHUYẾN"}
          </button>
        </div>
      )}
      {phase === "confirm" && (
        <div className="map-action-card">
          <strong>Xác nhận chuyến đi</strong>
          <p>{pickupText} → {destinationText}</p>
          <div className="trip-quote-details">
            <div><span>Khoảng cách</span><strong>{formatTripDistance(trip?.distance)}</strong></div>
            <div><span>Giá chuyến</span><strong>{formatTripFare(trip?.price)}</strong></div>
          </div>
          {error && <p className="map-error" role="alert">{error}</p>}
          <div className="button-row">
            <button className="button button-outline" onClick={rejectRequestedTrip} disabled={isRejectingTrip || isConfirmingTrip}>
              {isRejectingTrip ? "Đang từ chối..." : "Từ chối"}
            </button>
            <button className="button button-primary" onClick={confirmTrip} disabled={isRejectingTrip || isConfirmingTrip}>
              {isConfirmingTrip ? "Đang xác nhận..." : "Xác nhận"}
            </button>
          </div>
        </div>
      )}
      {(phase === "waiting" || phase === "assigned" || phase === "inprogress" || phase === "payment" || phase === "failed" || phase === "paid") && (
        <div className="map-action-card">
          {phase === "waiting" && <><strong>Đang tìm tài xế</strong><p>Chuyến {trip?.id} đang được ghép...</p><button className="button button-outline" onClick={cancelTrip}>Hủy chuyến</button></>}
          {phase === "failed" && <><strong>Không tìm được tài xế</strong><p>Chuyến đi thất bại hoặc hết hạn.</p><button className="button button-primary" onClick={() => { setTrip(null); setPhase("form"); }}>Quay lại bản đồ</button></>}
          {phase === "assigned" && <><strong>Tài xế đang đến đón</strong><p>Chuyến {trip?.id} · Trạng thái {trip?.status}</p></>}
          {phase === "inprogress" && <><strong>Chuyến đi đang diễn ra</strong><p>Đang di chuyển đến điểm đến.</p></>}
          {phase === "payment" && <><strong>{bill ? "Chuyến đi đã hoàn thành" : "Đang chuẩn bị hóa đơn"}</strong><p>{bill ? "Thanh toán để hoàn tất chuyến." : "Hệ thống thanh toán đang tạo hóa đơn..."}</p><button className="button button-primary" disabled={!bill} onClick={openPayment}>{paymentUrl ? "Mở lại thanh toán" : "Thanh toán"}</button></>}
          {phase === "paid" && <><strong>Thanh toán thành công</strong><p>Cảm ơn bạn đã sử dụng SwiftRide.</p><button className="button button-primary" onClick={() => { setTrip(null); setBill(null); setPaymentUrl(""); setPhase("form"); }}>Đặt chuyến mới</button></>}
        </div>
      )}
    </section>
  );
}
