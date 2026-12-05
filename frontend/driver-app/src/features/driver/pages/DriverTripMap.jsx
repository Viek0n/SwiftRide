import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { driverErrorMessage, getDriverUserId, recoverDriverPhase } from "./driverTripState";

maplibregl.setWorkerUrl(`${process.env.PUBLIC_URL || ""}/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);
const API = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const SESSION_KEY = "swiftride.driver.session";
const DEFAULT_CENTER = [106.70098, 10.77653];
const rasterStyle = {
  version: 8,
  sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
  layers: [{ id: "osm", type: "raster", source: "osm" }],
};
function getSession() {
  try { return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}"); }
  catch { return {}; }
}
async function api(path, options = {}) {
  const session = getSession();
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
        ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        ...options.headers,
      },
    });
  } catch (cause) {
    if (cause.name === "AbortError") throw cause;
    throw new Error("Không kết nối được máy chủ. Hãy kiểm tra backend và kết nối mạng.");
  }
  if (response.status === 204) return null;
  const text = await response.text();
  let body = {};
  if (text) { try { body = JSON.parse(text); } catch { body = { message: text }; } }
  if (!response.ok) {
    const error = new Error(driverErrorMessage(response.status, body.message || body.detail || body.error));
    error.status = response.status;
    throw error;
  }
  return body;
}
function formatDistance(meters) {
  if (meters == null || !Number.isFinite(Number(meters))) return "";
  return Number(meters) >= 1000 ? `${(Number(meters) / 1000).toFixed(1)} km` : `${Math.round(Number(meters))} m`;
}
function formatPrice(price) {
  return price == null ? "Đang tính" : `${Number(price).toLocaleString("vi-VN")}đ`;
}
function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Trình duyệt không hỗ trợ định vị."));
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      () => reject(new Error("Không thể truy cập vị trí. Hãy cấp quyền định vị rồi thử lại.")),
      { enableHighAccuracy: true, timeout: 10000 });
  });
}

export default function DriverTripMap() {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const driverMarkerRef = useRef(null);
  const riderMarkerRef = useRef(null);
  const mountedRef = useRef(false);
  const actionRef = useRef(false);
  const revisionRef = useRef(0);
  const [driverPosition, setDriverPosition] = useState(null);
  const [view, setView] = useState({ phase: "loading", trip: null, offer: null });
  const { phase, trip, offer } = view;
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");

  const syncState = useCallback(async (signal) => {
    const revision = ++revisionRef.current;
    const driverId = getDriverUserId(getSession());
    if (!driverId) throw new Error("Phiên tài xế không hợp lệ. Hãy đăng nhập lại.");
    const activeTrip = await api("/trips/me/active", { signal });
    let state = null;
    try { state = await api("/active-drivers/me", { signal }); }
    catch (failure) { if (failure.status !== 404) throw failure; }
    const offers = activeTrip ? [] : await api("/trips/me/offers", { signal });
    const next = recoverDriverPhase(activeTrip, state, offers);
    if (mountedRef.current && !signal?.aborted && revision === revisionRef.current) {
      setView(next);
      if (state?.activePosition) setDriverPosition(state.activePosition);
      setError("");
    }
    return next;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const map = new maplibregl.Map({ container: containerRef.current, style: rasterStyle, center: DEFAULT_CENTER, zoom: 13 });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;
    return () => {
      mountedRef.current = false;
      map.remove();
      mapRef.current = null;
      driverMarkerRef.current = null;
      riderMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    const poll = async () => {
      if (controller.signal.aborted) return;
      if (!actionRef.current) {
        try { await syncState(controller.signal); }
        catch (failure) {
          if (!controller.signal.aborted) {
            setError(failure.message);
            setView((current) => current.phase === "loading" ? { ...current, phase: "recovering" } : current);
          }
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(poll, 3000);
    };
    poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [syncState]);

  useEffect(() => {
    if (!driverPosition || !mapRef.current) return;
    const point = [driverPosition.longitude, driverPosition.latitude];
    if (!driverMarkerRef.current) {
      driverMarkerRef.current = new maplibregl.Marker({ color: "#2563eb" }).setLngLat(point).addTo(mapRef.current);
      mapRef.current.jumpTo({ center: point, zoom: 15 });
    } else driverMarkerRef.current.setLngLat(point);
  }, [driverPosition]);

  useEffect(() => {
    const point = phase === "inprogress" ? trip?.to : trip?.from;
    if (!["pickup", "inprogress"].includes(phase) || !point) {
      riderMarkerRef.current?.remove();
      riderMarkerRef.current = null;
      return;
    }
    if (!mapRef.current) return;
    const lngLat = [point.longitude, point.latitude];
    if (!riderMarkerRef.current) riderMarkerRef.current = new maplibregl.Marker({ color: "#ef4444" }).setLngLat(lngLat).addTo(mapRef.current);
    else riderMarkerRef.current.setLngLat(lngLat);
  }, [trip, phase]);

  useEffect(() => {
    if (phase !== "offer" || !offer?.expiresAt) return;
    const update = () => setCountdown(Math.max(0, Math.ceil((Date.parse(offer.expiresAt) - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [phase, offer?.expiresAt]);

  async function runAction(action) {
    if (actionRef.current) return;
    actionRef.current = true;
    revisionRef.current++;
    setBusy(true);
    setError("");
    try { await action(); await syncState(); }
    catch (failure) {
      // The request may have succeeded before its response was lost. Read state before retrying.
      try { await syncState(); } catch {}
      if (mountedRef.current) setError(failure.message);
    } finally {
      actionRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      updateLocation(position);
      try {
        await api("/active-drivers/me", {
          method: "PUT",
          body: JSON.stringify(position),
        });
        await api("/active-drivers/me/matching", {
          method: "PUT",
        });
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
      await api("/active-drivers/me/matching/stop", { method: "PUT" });
      setPhase("idle");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  useEffect(() => {
    if (!["matching", "pickup", "inprogress"].includes(phase) || !navigator.geolocation) return;
    let stopped = false;
    let pending = false;
    const watcher = navigator.geolocation.watchPosition(async ({ coords }) => {
      if (stopped || pending) return;
      pending = true;
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      setDriverPosition(position);
      const driverId = getDriverId();
      if (driverId) {
        try {
          await api("/active-drivers/me", {
            method: "PUT",
            body: JSON.stringify(position),
          });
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
      await api(`/trips/${offer.tripId}/driver-reject`, { method: "POST" });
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
      await api(`/trips/${offer.tripId}/driver-accept`, { method: "POST" });
      const current = await api(`/trips/${offer.tripId}`);
      setTrip(current);
      setOffer(null);
      setPhase("pickup");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function pickedUp() {
    if (!trip?.id) return;
    try {
      const current = await api(`/trips/${trip.id}/pickedup`, { method: "POST" });
      setTrip(current);
      setPhase("inprogress");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function completeTrip() {
    if (!trip?.id) return;
    try {
      const current = await api(`/trips/${trip.id}/complete`, { method: "PATCH" });
      setTrip(current);
      setPhase("payment");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <section className="driver-map-fullscreen">
      <div ref={containerRef} className="full-map maplibre-container" />
      <button className="map-location-button" aria-label="Vị trí của tôi" onClick={() => runAction(async () => {
        const position = await locate();
        setDriverPosition(position);
        mapRef.current?.flyTo({ center: [position.longitude, position.latitude], zoom: 15 });
      })} disabled={busy}>◎</button>
      {error && <div className="map-error map-error-floating" role="alert">{error}</div>}
      {phase === "idle" && <div className="map-start-panel">
        <div><strong>Sẵn sàng nhận chuyến?</strong><small>Bật để tìm chuyến gần bạn</small></div>
        <button className="map-start-button" disabled={busy} onClick={startMatching}>{busy ? "ĐANG CẬP NHẬT…" : "START"}</button>
      </div>}
      {phase === "matching" && <div className="map-start-panel">
        <div><strong>Đang tìm chuyến</strong><small>Vị trí của bạn đang được cập nhật</small></div>
        <button className="map-start-button is-receiving" disabled={busy} onClick={stopMatching}>{busy ? "ĐANG CẬP NHẬT…" : "DỪNG"}</button>
      </div>}
      {["loading", "recovering"].includes(phase) && <div className="map-action-card" role="status">
        <strong>{phase === "loading" ? "Đang tải trạng thái tài xế…" : "Đang đồng bộ chuyến đã ghép"}</strong>
        <p>{phase === "loading" ? "Vui lòng chờ trước khi bật nhận chuyến." : "Đang kiểm tra chuyến hiện tại. Nếu tình trạng kéo dài, hãy liên hệ nhóm kiểm tra trạng thái chuyến."}</p>
        <button className="button button-outline button-full" disabled={busy} onClick={refresh}>Cập nhật trạng thái</button>
      </div>}
      {phase === "offer" && offer && <div className="map-action-card offer-card">
        <div className="offer-head"><strong>Chuyến mới</strong><span>{countdown}s</span></div>
        <p>Chuyến: {offer.tripId}</p>
        {countdown === 0 && <p role="status">Lời mời đã hết hạn. Đang cập nhật lại.</p>}
        <div className="button-row">
          <button className="button button-outline" disabled={busy || countdown === 0} onClick={() => decideOffer(false)}>Từ chối</button>
          <button className="button button-primary" disabled={busy || countdown === 0} onClick={() => decideOffer(true)}>Xác nhận</button>
        </div>
      </div>}
      {["pickup", "inprogress"].includes(phase) && trip && <div className="map-action-card trip-card">
        <strong>{phase === "pickup" ? "Đang đến điểm đón" : "Chuyến đang thực hiện"}</strong>
        <p>Chuyến {trip.id}</p>
        <div className="trip-summary-line"><span>{formatDistance(trip.distance)}</span><strong>{formatPrice(trip.price)}</strong></div>
        <button className="button button-primary button-full" disabled={busy} onClick={() => runAction(async () => {
          await api(`/trips/${encodeURIComponent(trip.id)}/${phase === "pickup" ? "pickedup" : "complete"}`, { method: phase === "pickup" ? "POST" : "PATCH" });
        })}>{busy ? "ĐANG CẬP NHẬT…" : phase === "pickup" ? "ĐÃ ĐÓN KHÁCH" : "HOÀN THÀNH"}</button>
      </div>}
      {phase === "payment" && trip && <div className="map-action-card">
        <strong>Chờ thanh toán</strong><p>Chuyến {trip.id} đang chờ hành khách thanh toán.</p>
        <button className="button button-outline button-full" disabled={busy} onClick={refresh}>Cập nhật thanh toán</button>
      </div>}
    </section>
  );
}
