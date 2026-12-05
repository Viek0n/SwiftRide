import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  acceptTrip,
  cancelTrip as cancelTripRequest,
  createCheckout,
  createTrip as createTripRequest,
  getTripRoute,
  rejectTrip,
  reverseGeocode,
  searchAddresses,
  waitForPayment,
  waitForTrip,
} from "../api/client";

maplibregl.setWorkerUrl(`${process.env.PUBLIC_URL || ""}/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);

const DEFAULT_CENTER = [106.70098, 10.77653];
const ADDRESS_SEARCH_DEBOUNCE_MS = 300;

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
  const destinationSearchRequestRef = useRef(0);
  const pickupSearchTimerRef = useRef(null);
  const destinationSearchTimerRef = useRef(null);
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
      destinationSearchRequestRef.current += 1;
      window.clearTimeout(destinationSearchTimerRef.current);
      setSearchResults([]);
      const point = [event.lngLat.lng, event.lngLat.lat];
      setDestination({ latitude: event.lngLat.lat, longitude: event.lngLat.lng });
      setDestinationText(await reverseGeocode(point[0], point[1]));
    });
    return () => map.remove();
  }, []);

  useEffect(() => () => {
    window.clearTimeout(pickupSearchTimerRef.current);
    window.clearTimeout(destinationSearchTimerRef.current);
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
        const route = await getTripRoute(pickup, destination);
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
        const current = await waitForTrip(tripId, trip?.status);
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
        const currentBill = await waitForPayment(trip.id);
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
    window.clearTimeout(pickupSearchTimerRef.current);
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

  function searchPickup(value) {
    const requestId = ++pickupSearchRequestRef.current;
    window.clearTimeout(pickupSearchTimerRef.current);
    setPickupText(value);
    setPickup(null);
    setPickupSearchResults([]);
    setError("");

    if (value.trim().length < 3) {
      return;
    }

    pickupSearchTimerRef.current = window.setTimeout(async () => {
      try {
        const results = await searchAddresses(value.trim());
        if (requestId === pickupSearchRequestRef.current) setPickupSearchResults(results);
      } catch {
        if (requestId === pickupSearchRequestRef.current) {
          setPickupSearchResults([]);
          setError("Không kết nối được dịch vụ tìm địa chỉ. Hãy thử dùng vị trí hiện tại.");
        }
      }
    }, ADDRESS_SEARCH_DEBOUNCE_MS);
  }

  function searchDestination(value) {
    const requestId = ++destinationSearchRequestRef.current;
    window.clearTimeout(destinationSearchTimerRef.current);
    setDestinationText(value);
    setDestination(null);
    setError("");

    if (value.trim().length < 3) {
      setSearchResults([]);
      return;
    }

    destinationSearchTimerRef.current = window.setTimeout(async () => {
      try {
        const results = await searchAddresses(value.trim());
        if (requestId === destinationSearchRequestRef.current) setSearchResults(results);
      } catch {
        if (requestId === destinationSearchRequestRef.current) {
          setSearchResults([]);
          setError("Không kết nối được dịch vụ tìm địa chỉ. Hãy nhấp bản đồ để chọn điểm đến.");
        }
      }
    }, ADDRESS_SEARCH_DEBOUNCE_MS);
  }

  async function createTrip() {
    if (!pickup || !destination) {
      setError("Hãy chọn điểm đón và điểm đến.");
      return;
    }
    setError("");
    setIsCreatingTrip(true);
    try {
      const requestedTrip = await createTripRequest(pickup, destination);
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
      const matchingTrip = await acceptTrip(trip.id);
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
      await rejectTrip(trip.id);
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
      await cancelTripRequest(trip.id);
      setTrip(null);
      setPhase("form");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function openPayment() {
    if (!bill) return;
    try {
      const result = await createCheckout(trip.id, `${trip.id}-${Date.now()}`);
      const url = result.paymentUrl || result.payUrl || result.url;
      setPaymentUrl(url || "");
      if (url) window.location.assign(url);
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const actionCardClass = "absolute bottom-24 left-1/2 z-[12] w-[min(420px,calc(100%-32px))] -translate-x-1/2 rounded-[14px] border border-[#e7eaf0] bg-white p-4 shadow-[0_12px_36px_#1a2c4b26] [&>p]:mt-[6px] [&>p]:mb-3 [&>p]:text-[11px] [&>p]:text-[#69758a] [&>strong]:block [&>strong]:text-[15px] [&>strong]:text-[#17233a]";
  const primaryButtonClass = "inline-flex min-h-[34px] items-center justify-center gap-[7px] rounded-md border border-[#4263eb] bg-[#4263eb] px-[13px] text-[10px] font-semibold text-white shadow-[0_3px_7px_#4263eb26] transition hover:border-[#3455d1] hover:bg-[#3455d1]";
  const outlineButtonClass = "inline-flex min-h-[34px] items-center justify-center gap-[7px] rounded-md border border-[#e2e7ef] bg-white px-[13px] text-[10px] font-semibold text-[#5f6b7e] transition hover:border-[#bbc7fa] hover:bg-[#fafbff] hover:text-[#405ed8]";

  return (
    <section className="relative min-h-[calc(100dvh-124px)] flex-1 overflow-hidden bg-[#e8ecdf]">
      <div ref={containerRef} className="relative h-full min-h-[310px] w-full flex-1 overflow-hidden rounded-[7px] bg-[#eef1e8] [&_canvas]:outline-none" />
      <button
        className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-md border border-[#e2e5e9] bg-white text-lg text-[#5c6879] shadow-sm transition hover:border-[#b9c6f7] hover:text-[#405ed8]"
        aria-label="Vị trí của tôi"
        onClick={locateSelf}
      >
        ◎
      </button>
      {phase === "form" && (
        <div className="absolute inset-x-3 bottom-[13px] z-[5] grid grid-cols-[minmax(0,1fr)_auto] items-end gap-[9px] rounded-[13px] border border-[#e7eaf0] bg-[#fffffff2] p-3 shadow-[0_5px_22px_#24364e1b] max-[430px]:grid-cols-[minmax(0,1fr)] max-[430px]:items-stretch">
          <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-[9px] border border-[#e8ebf0] bg-white px-[10px] py-1">
            <div className="relative">
              <label className="flex min-h-[43px] min-w-0 items-center gap-[9px]" htmlFor="pickup-address">
                <span className="h-2 w-2 shrink-0 rounded-full border-2 border-[#4d69e9]" />
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <small className="text-[7px] font-bold tracking-[0.55px] text-[#9ba5b3]">ĐIỂM ĐÓN</small>
                  <input className="w-full min-w-0 border-0 bg-transparent py-px text-[9px] text-[#455269] outline-none placeholder:text-[#9ba5b3]" id="pickup-address" value={pickupText} placeholder="Nhập địa chỉ đón" disabled={isLocating} onChange={(event) => searchPickup(event.target.value)} />
                </span>
              </label>
              <button
                type="button"
                className="flex min-h-7 w-full items-center gap-[5px] border-0 bg-transparent pl-[17px] text-left text-[9px] font-semibold text-[#4263eb] hover:text-[#3559dc] focus-visible:rounded-[5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4263eb] focus-visible:outline-offset-2 disabled:cursor-progress disabled:opacity-70"
                onClick={locateSelf}
                disabled={isLocating}
                aria-label="Dùng vị trí hiện tại làm điểm đón"
                aria-busy={isLocating}
              >
                <span className="text-[17px] leading-none text-[#4263eb]" aria-hidden="true">◎</span>
                {isLocating ? "Đang xác định vị trí..." : "Dùng vị trí hiện tại"}
              </button>
              {pickupSearchResults.length > 0 && (
                <div className="absolute inset-x-0 bottom-[calc(100%+4px)] z-[8] max-h-[190px] overflow-y-auto rounded-[9px] border border-[#e7eaf0] bg-white p-[5px] shadow-[0_8px_24px_#1a2c4b20]">
                  {pickupSearchResults.map((result) => (
                    <button className="flex min-h-[35px] w-full items-center gap-2 rounded-[5px] border-0 bg-white px-[7px] text-left text-[9px] text-[#526077] hover:bg-[#f2f4ff] hover:text-[#405ed8]" key={result.place_id} type="button" onClick={() => {
                      pickupSearchRequestRef.current += 1;
                      window.clearTimeout(pickupSearchTimerRef.current);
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
            <div className="h-px ml-[17px] bg-[#eef0f4]" />
            <div className="relative">
              <label className="flex min-h-[43px] min-w-0 items-center gap-[9px]" htmlFor="destination-address">
                <span className="h-2 w-2 shrink-0 rounded-full border-2 border-[#ef846f] bg-[#ef846f]" />
                <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                  <small className="text-[7px] font-bold tracking-[0.55px] text-[#9ba5b3]">ĐIỂM ĐẾN</small>
                  <input className="w-full min-w-0 border-0 bg-transparent py-px text-[9px] text-[#455269] outline-none placeholder:text-[#9ba5b3]" id="destination-address" value={destinationText} placeholder="Nhập địa chỉ hoặc nhấp bản đồ" onChange={(event) => searchDestination(event.target.value)} />
                </span>
              </label>
              {searchResults.length > 0 && (
                <div className="absolute inset-x-0 bottom-[calc(100%+4px)] z-[8] max-h-[190px] overflow-y-auto rounded-[9px] border border-[#e7eaf0] bg-white p-[5px] shadow-[0_8px_24px_#1a2c4b20]">
                  {searchResults.map((result) => (
                    <button className="flex min-h-[35px] w-full items-center gap-2 rounded-[5px] border-0 bg-white px-[7px] text-left text-[9px] text-[#526077] hover:bg-[#f2f4ff] hover:text-[#405ed8]" key={result.place_id} type="button" onClick={() => {
                      destinationSearchRequestRef.current += 1;
                      window.clearTimeout(destinationSearchTimerRef.current);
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
          {error && <p className="mt-[6px] text-[10px] text-[#b42318]" role="alert">{error}</p>}
          <button className="min-w-[105px] min-h-[42px] rounded-lg bg-[#20a96d] px-[13px] text-[10px] font-extrabold tracking-[0.45px] text-white shadow-[0_4px_11px_#20a96d40] transition hover:bg-[#188c58] disabled:cursor-not-allowed disabled:bg-[#e4e8ef] disabled:text-[#a2aab6] disabled:shadow-none max-[430px]:w-full" disabled={!pickup || !destination || isCreatingTrip} onClick={createTrip}>
            {isCreatingTrip ? "ĐANG TẢI CHUYẾN..." : "HIỂN THỊ CHUYẾN"}
          </button>
        </div>
      )}
      {phase === "confirm" && (
        <div className={actionCardClass}>
          <strong>Xác nhận chuyến đi</strong>
          <p>{pickupText} → {destinationText}</p>
          <div className="grid grid-cols-2 gap-[10px] py-[10px] pb-3">
            <div className="flex flex-col gap-1 rounded-lg bg-[#f5f7fb] p-[9px]"><span className="text-[9px] text-[#7d899b]">Khoảng cách</span><strong className="text-[13px] text-[#253652]">{formatTripDistance(trip?.distance)}</strong></div>
            <div className="flex flex-col gap-1 rounded-lg bg-[#f5f7fb] p-[9px]"><span className="text-[9px] text-[#7d899b]">Giá chuyến</span><strong className="text-[13px] text-[#253652]">{formatTripFare(trip?.price)}</strong></div>
          </div>
          {error && <p className="mt-[6px] mb-3 text-[11px] text-[#69758a]" role="alert">{error}</p>}
          <div className="grid grid-cols-2 gap-2 border-t border-[#eef0f4] pt-[13px]">
            <button className={outlineButtonClass} onClick={rejectRequestedTrip} disabled={isRejectingTrip || isConfirmingTrip}>
              {isRejectingTrip ? "Đang từ chối..." : "Từ chối"}
            </button>
            <button className={primaryButtonClass} onClick={confirmTrip} disabled={isRejectingTrip || isConfirmingTrip}>
              {isConfirmingTrip ? "Đang xác nhận..." : "Xác nhận"}
            </button>
          </div>
        </div>
      )}
      {(phase === "waiting" || phase === "assigned" || phase === "inprogress" || phase === "payment" || phase === "failed" || phase === "paid") && (
        <div className={actionCardClass}>
          {phase === "waiting" && <><strong>Đang tìm tài xế</strong><p>Chuyến {trip?.id} đang được ghép...</p><button className={outlineButtonClass} onClick={cancelTrip}>Hủy chuyến</button></>}
          {phase === "failed" && <><strong>Không tìm được tài xế</strong><p>Chuyến đi thất bại hoặc hết hạn.</p><button className={primaryButtonClass} onClick={() => { setTrip(null); setPhase("form"); }}>Quay lại bản đồ</button></>}
          {phase === "assigned" && <><strong>Tài xế đang đến đón</strong><p>Chuyến {trip?.id} · Trạng thái {trip?.status}</p></>}
          {phase === "inprogress" && <><strong>Chuyến đi đang diễn ra</strong><p>Đang di chuyển đến điểm đến.</p></>}
          {phase === "payment" && <><strong>{bill ? "Chuyến đi đã hoàn thành" : "Đang chuẩn bị hóa đơn"}</strong><p>{bill ? "Thanh toán để hoàn tất chuyến." : "Hệ thống thanh toán đang tạo hóa đơn..."}</p><button className={`${primaryButtonClass} disabled:cursor-not-allowed disabled:opacity-60`} disabled={!bill} onClick={openPayment}>{paymentUrl ? "Mở lại thanh toán" : "Thanh toán"}</button></>}
          {phase === "paid" && <><strong>Thanh toán thành công</strong><p>Cảm ơn bạn đã sử dụng SwiftRide.</p><button className={primaryButtonClass} onClick={() => { setTrip(null); setBill(null); setPaymentUrl(""); setPhase("form"); }}>Đặt chuyến mới</button></>}
        </div>
      )}
    </section>
  );
}
