import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  acceptTripOffer,
  completeTrip as completeTripRequest,
  getDriverId,
  getTrip,
  getWaitingOffers,
  markTripPickedUp,
  rejectTripOffer,
  startDriverMatching,
  stopDriverMatching,
  updateDriverPosition,
  waitForTrip,
} from "../api/client";

maplibregl.setWorkerUrl(`${process.env.PUBLIC_URL || ""}/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);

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

function formatDistance(meters) {
  if (!Number.isFinite(Number(meters))) return "";
  return Number(meters) >= 1000 ? `${(Number(meters) / 1000).toFixed(1)} km` : `${Math.round(Number(meters))} m`;
}

function formatPrice(price) {
  if (price == null) return "Đang tính";
  return `${Number(price).toLocaleString("vi-VN")}đ`;
}

export default function DriverTripMap() {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const driverMarkerRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const [driverPosition, setDriverPosition] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [offer, setOffer] = useState(null);
  const [trip, setTrip] = useState(null);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: rasterStyle,
      center: DEFAULT_CENTER,
      zoom: 13,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => map.remove();
  }, []);

  useEffect(() => {
    if (!driverPosition || !mapRef.current) return;
    const lngLat = [driverPosition.longitude, driverPosition.latitude];
    if (!driverMarkerRef.current) driverMarkerRef.current = new maplibregl.Marker({ color: "#2563eb" }).setLngLat(lngLat).addTo(mapRef.current);
    else driverMarkerRef.current.setLngLat(lngLat);
  }, [driverPosition]);

  useEffect(() => {
    if (phase !== "matched" && phase !== "pickup" && phase !== "inprogress") return;
    if (!trip?.from || !mapRef.current) return;
    const point = trip.status === "INPROGRESS" ? trip.to : trip.from;
    if (!point) return;
    if (!riderMarkerRef.current) riderMarkerRef.current = new maplibregl.Marker({ color: "#ef4444" }).setLngLat([point.longitude, point.latitude]).addTo(mapRef.current);
    else riderMarkerRef.current.setLngLat([point.longitude, point.latitude]);
  }, [trip, phase]);

  useEffect(() => {
    if (phase !== "offer" || !offer?.expiresAt) return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - Date.now()) / 1000));
      setCountdown(remaining);
      if (remaining === 0) setPhase("idle");
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [phase, offer]);

  useEffect(() => {
    if (!["matching", "offer", "matched", "pickup", "inprogress", "payment"].includes(phase)) return;
    let cancelled = false;
    const poll = async () => {
      const driverId = getDriverId();
      if (!driverId || cancelled) return;
      try {
        if (phase === "matching") {
          const offers = await getWaitingOffers();
          if (Array.isArray(offers) && offers.length) {
            setOffer(offers[0]);
            setPhase("offer");
          }
        }
        if (phase === "matched" || phase === "pickup" || phase === "inprogress" || phase === "payment") {
          if (!trip?.id) return;
          const current = await waitForTrip(trip.id, trip.status);
          if (!current) {
            if (!cancelled) window.setTimeout(poll, 100);
            return;
          }
          setTrip(current);
          if (current.status === "PICKUP") setPhase("pickup");
          if (current.status === "INPROGRESS") setPhase("inprogress");
          if (current.status === "COMPLETE") setPhase("payment");
          if (current.status === "PAID") setPhase("idle");
        }
      } catch (requestError) {
        setError(requestError.message);
      }
      if (!cancelled && phase !== "offer") poll();
    };
    poll();
    return () => { cancelled = true; };
  }, [phase, trip?.id, trip?.status]);

  function updateLocation(position) {
    setDriverPosition(position);
    mapRef.current?.flyTo({ center: [position.longitude, position.latitude], zoom: 15 });
  }

  async function startMatching() {
    setError("");
    const driverId = getDriverId();
    if (!driverId) {
      setError("Phiên tài xế không hợp lệ.");
      return;
    }
    if (!navigator.geolocation) {
      setError("Trình duyệt không hỗ trợ định vị.");
      return;
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      updateLocation(position);
      try {
        await updateDriverPosition(position);
        await startDriverMatching();
        setPhase("matching");
      } catch (requestError) {
        setError(requestError.message);
      }
    }, () => setError("Không thể truy cập vị trí hiện tại."), {
      enableHighAccuracy: true,
      timeout: 10000,
    });
  }

  async function stopMatching() {
    setError("");
    const driverId = getDriverId();
    if (!driverId) {
      setError("Phiên tài xế không hợp lệ.");
      return;
    }

    try {
      await stopDriverMatching();
      setPhase("idle");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    if (phase !== "matching") return;
    if (!navigator.geolocation) return;
    const watcher = navigator.geolocation.watchPosition(async ({ coords }) => {
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      setDriverPosition(position);
      const driverId = getDriverId();
      if (driverId) {
        try {
          await updateDriverPosition(position);
        } catch (requestError) {
          setError(requestError.message);
        }
      }
    });
    return () => navigator.geolocation.clearWatch(watcher);
  }, [phase]);

  async function rejectOffer() {
    if (!offer) return;
    try {
      await rejectTripOffer(offer.tripId);
    } catch (requestError) {
      setError(requestError.message);
    }
    setOffer(null);
    setPhase("idle");
  }

  async function confirmOffer() {
    if (!offer) return;
    setError("");
    try {
      await acceptTripOffer(offer.tripId);
      const current = await getTrip(offer.tripId);
      setTrip(current);
      setOffer(null);
      setPhase("pickup");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function pickedUp() {
    if (!trip?.id) return;
    const driverId = getDriverId();
    try {
      const current = await markTripPickedUp(trip.id, driverId);
      setTrip(current);
      setPhase("inprogress");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function completeTrip() {
    if (!trip?.id) return;
    try {
      const current = await completeTripRequest(trip.id);
      setTrip(current);
      setPhase("payment");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="driver-map-fullscreen [position:relative] [flex:1] [min-height:calc(100dvh_-_124px)] [overflow:hidden] [background:#e8ecdf] ">
      <div ref={containerRef} className="full-map [min-height:310px] [flex:1] [position:relative] [overflow:hidden] [border-radius:7px] [background:#eef1e8] [&_.map-road]:[height:11px] [&_.map-road]:[background:#fafbf7] [&_.map-road]:[box-shadow:0_0_0_1px_#e0e5d8] [&_.map-route]:[width:41%] [&_.map-route]:[height:37%] [&_.map-route]:[left:24%] [&_.map-route]:[top:30%] [&_.map-route]:[border-width:3px] [&_.map-route]:[transform:rotate(-16deg)] [&_.map-pin-a]:[left:21%] [&_.map-pin-a]:[top:62%] [&_.map-pin-a]:[width:21px] [&_.map-pin-a]:[height:21px] [&_.map-pin-b]:[left:64%] [&_.map-pin-b]:[top:28%] [&_.map-pin-b]:[width:21px] [&_.map-pin-b]:[height:21px] [&_.map-car]:[left:46%] [&_.map-car]:[top:43%] max-[930px]:[min-height:390px] max-[650px]:[min-height:350px] maplibre-container [width:100%] [height:100%] [&_canvas]:[outline:none] " />
      <button className="absolute right-[13px] top-[13px] z-[3] h-9 w-9 rounded-[9px] border border-[#e7eaf0] bg-white text-[17px] text-[#4b64d8] shadow-[0_3px_12px_#24364e15] transition hover:border-[#b9c6f7] hover:text-[#405ed8]" aria-label="Vị trí của tôi" onClick={() => {
        navigator.geolocation?.getCurrentPosition(({ coords }) => updateLocation({ latitude: coords.latitude, longitude: coords.longitude }));
      }}>◎</button>
      {error && <div className="map-error [color:#b42318] [font-size:10px] map-error-floating [position:absolute] [z-index:20] [top:12px] [left:12px] [max-width:calc(100%_-_24px)] [margin:0] [padding:8px_10px] [border-radius:8px] [background:#fff1f0] " role="alert">{error}</div>}
      {phase === "idle" && (
        <div className="map-start-panel [position:absolute] [z-index:5] [right:12px] [bottom:13px] [left:12px] [display:flex] [align-items:center] [gap:12px] [padding:12px] [border:1px_solid_#e7eaf0] [border-radius:13px] [background:#fffffff2] [box-shadow:0_5px_22px_#24364e1b] [&>div]:[min-width:0] [&>div]:[flex:1] [&>div]:[display:flex] [&>div]:[flex-direction:column] [&>div]:[gap:4px] [&_strong]:[color:#344159] [&_strong]:[font-size:11px] [&_small]:[color:#929cad] [&_small]:[font-size:9px] ">
          <div><strong>Sẵn sàng nhận chuyến?</strong><small>Bật để tìm chuyến gần bạn</small></div>
          <button className="map-start-button [min-width:124px] [min-height:42px] [padding:0_13px] [border:0] [border-radius:8px] [color:#fff] [background:#20a96d] [box-shadow:0_4px_11px_#20a96d40] [font-size:10px] [font-weight:800] [letter-spacing:.45px] [transition:background_.2s,_box-shadow_.2s] [&:hover]:[background:#188c58] [&.is-receiving]:[background:#4667e9] [&.is-receiving]:[box-shadow:0_4px_11px_#4667e940] [&.is-receiving:hover]:[background:#3455d1] " onClick={startMatching}>START</button>
        </div>
      )}
      {phase === "matching" && (
        <div className="map-start-panel [position:absolute] [z-index:5] [right:12px] [bottom:13px] [left:12px] [display:flex] [align-items:center] [gap:12px] [padding:12px] [border:1px_solid_#e7eaf0] [border-radius:13px] [background:#fffffff2] [box-shadow:0_5px_22px_#24364e1b] [&>div]:[min-width:0] [&>div]:[flex:1] [&>div]:[display:flex] [&>div]:[flex-direction:column] [&>div]:[gap:4px] [&_strong]:[color:#344159] [&_strong]:[font-size:11px] [&_small]:[color:#929cad] [&_small]:[font-size:9px] ">
          <div><strong>Đang tìm chuyến</strong><small>Vị trí của bạn đang được cập nhật</small></div>
          <button className="map-start-button [min-width:124px] [min-height:42px] [padding:0_13px] [border:0] [border-radius:8px] [color:#fff] [background:#20a96d] [box-shadow:0_4px_11px_#20a96d40] [font-size:10px] [font-weight:800] [letter-spacing:.45px] [transition:background_.2s,_box-shadow_.2s] [&:hover]:[background:#188c58] [&.is-receiving]:[background:#4667e9] [&.is-receiving]:[box-shadow:0_4px_11px_#4667e940] [&.is-receiving:hover]:[background:#3455d1] is-receiving" onClick={stopMatching}>DỪNG</button>
        </div>
      )}
      {phase === "offer" && offer && (
        <div className="map-action-card [position:absolute] [z-index:12] [left:50%] [bottom:96px] [width:min(420px,_calc(100%_-_32px))] [transform:translateX(-50%)] [padding:16px] [border:1px_solid_#e7eaf0] [border-radius:14px] [background:#fff] [box-shadow:0_12px_36px_#1a2c4b26] [&>strong]:[display:block] [&>strong]:[color:#17233a] [&>strong]:[font-size:15px] [&>p]:[margin:6px_0_12px] [&>p]:[color:#69758a] [&>p]:[font-size:11px] [&_.button-row]:[display:grid] [&_.button-row]:[grid-template-columns:1fr_1fr] [&_.button-row]:[gap:8px] offer-card">
          <div className="offer-head [display:flex] [align-items:center] [justify-content:space-between] [&_span]:[min-width:42px] [&_span]:[padding:5px_8px] [&_span]:[border-radius:999px] [&_span]:[color:#fff] [&_span]:[background:#ef4444] [&_span]:[text-align:center] [&_span]:[font-size:12px] [&_span]:[font-weight:700] "><strong>Chuyến mới</strong><span>{countdown}s</span></div>
          <p>Chuyến: {offer.tripId}</p>
          <div className="button-row [display:flex] [gap:9px] [padding-top:13px] [border-top:1px_solid_#eef0f4] ">
            <button className="button [min-height:34px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:7px] [padding:0_13px] [border:1px_solid_transparent] [border-radius:6px] [font-size:10px] [font-weight:600] [transition:.15s_ease] button-outline [border-color:#e2e7ef] [color:#5f6b7e] [background:#fff] [&:hover]:[border-color:#bbc7fa] [&:hover]:[color:#405ed8] [&:hover]:[background:#fafbff] " onClick={rejectOffer}>Từ chối</button>
            <button className="button [min-height:34px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:7px] [padding:0_13px] [border:1px_solid_transparent] [border-radius:6px] [font-size:10px] [font-weight:600] [transition:.15s_ease] button-primary [border-color:var(--blue)] [color:#fff] [background:var(--blue)] [box-shadow:0_3px_7px_#4263eb26] [&:hover]:[border-color:var(--blue-dark)] [&:hover]:[background:var(--blue-dark)] " onClick={confirmOffer}>Xác nhận</button>
          </div>
        </div>
      )}
      {(phase === "pickup" || phase === "inprogress") && trip && (
        <div className="map-action-card [position:absolute] [z-index:12] [left:50%] [bottom:96px] [width:min(420px,_calc(100%_-_32px))] [transform:translateX(-50%)] [padding:16px] [border:1px_solid_#e7eaf0] [border-radius:14px] [background:#fff] [box-shadow:0_12px_36px_#1a2c4b26] [&>strong]:[display:block] [&>strong]:[color:#17233a] [&>strong]:[font-size:15px] [&>p]:[margin:6px_0_12px] [&>p]:[color:#69758a] [&>p]:[font-size:11px] [&_.button-row]:[display:grid] [&_.button-row]:[grid-template-columns:1fr_1fr] [&_.button-row]:[gap:8px] trip-card">
          <strong>{phase === "pickup" ? "Đang đến điểm đón" : "Chuyến đang thực hiện"}</strong>
          <p>Chuyến {trip.id}</p>
          <div className="trip-summary-line [display:flex] [align-items:center] [justify-content:space-between] [margin:8px_0_12px] "><span>{formatDistance(trip.distance)}</span><strong>{formatPrice(trip.price)}</strong></div>
          {phase === "pickup" ? (
            <button className="button [min-height:34px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:7px] [padding:0_13px] [border:1px_solid_transparent] [border-radius:6px] [font-size:10px] [font-weight:600] [transition:.15s_ease] button-primary [border-color:var(--blue)] [color:#fff] [background:var(--blue)] [box-shadow:0_3px_7px_#4263eb26] [&:hover]:[border-color:var(--blue-dark)] [&:hover]:[background:var(--blue-dark)] button-full [width:100%] [&_span]:[margin-left:auto] " onClick={pickedUp}>ĐÃ ĐÓN KHÁCH</button>
          ) : (
            <button className="button [min-height:34px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:7px] [padding:0_13px] [border:1px_solid_transparent] [border-radius:6px] [font-size:10px] [font-weight:600] [transition:.15s_ease] button-primary [border-color:var(--blue)] [color:#fff] [background:var(--blue)] [box-shadow:0_3px_7px_#4263eb26] [&:hover]:[border-color:var(--blue-dark)] [&:hover]:[background:var(--blue-dark)] button-full [width:100%] [&_span]:[margin-left:auto] " onClick={completeTrip}>HOÀN THÀNH</button>
          )}
        </div>
      )}
      {phase === "payment" && trip && (
        <div className="map-action-card [position:absolute] [z-index:12] [left:50%] [bottom:96px] [width:min(420px,_calc(100%_-_32px))] [transform:translateX(-50%)] [padding:16px] [border:1px_solid_#e7eaf0] [border-radius:14px] [background:#fff] [box-shadow:0_12px_36px_#1a2c4b26] [&>strong]:[display:block] [&>strong]:[color:#17233a] [&>strong]:[font-size:15px] [&>p]:[margin:6px_0_12px] [&>p]:[color:#69758a] [&>p]:[font-size:11px] [&_.button-row]:[display:grid] [&_.button-row]:[grid-template-columns:1fr_1fr] [&_.button-row]:[gap:8px] ">
          <strong>Chờ thanh toán</strong>
          <p>Chuyến {trip.id} đang chờ hành khách thanh toán.</p>
          <button className="button [min-height:34px] [display:inline-flex] [align-items:center] [justify-content:center] [gap:7px] [padding:0_13px] [border:1px_solid_transparent] [border-radius:6px] [font-size:10px] [font-weight:600] [transition:.15s_ease] button-outline [border-color:#e2e7ef] [color:#5f6b7e] [background:#fff] [&:hover]:[border-color:#bbc7fa] [&:hover]:[color:#405ed8] [&:hover]:[background:#fafbff] button-full [width:100%] [&_span]:[margin-left:auto] " onClick={() => setPhase("idle")}>Quay lại trang chủ</button>
        </div>
      )}
    </section>
  );
}
