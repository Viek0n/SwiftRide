import { useEffect, useState } from "react";

const API = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const SESSION_KEY = "swiftride.driver.session";
const STATUS_LABELS = {
  COMPLETE: "Hoàn thành",
  PAID: "Đã thanh toán",
};

function formatPrice(price) {
  const amount = Number(price);
  return Number.isFinite(amount) ? `${amount.toLocaleString("vi-VN")}đ` : "—";
}

function formatDate(createdAt) {
  if (!createdAt) return "—";
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN");
}

function formatPosition(position) {
  if (!position || !Number.isFinite(Number(position.latitude)) || !Number.isFinite(Number(position.longitude))) {
    return "—";
  }
  return `${Number(position.latitude).toFixed(5)}, ${Number(position.longitude).toFixed(5)}`;
}

function formatRoute(trip) {
  return `${formatPosition(trip.from)} → ${formatPosition(trip.to)}`;
}

function formatStatus(status) {
  return STATUS_LABELS[status] || status || "Không xác định";
}

export default function DriverTripHistory() {
  const [trips, setTrips] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadTrips() {
      try {
        const session = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}");
        const response = await fetch(`${API}/trips/me/history`, {
          headers: {
            "ngrok-skip-browser-warning": "true",
            ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
          },
        });
        const text = await response.text();
        let body = [];
        if (text) {
          try {
            body = JSON.parse(text);
          } catch {
            body = { message: text };
          }
        }
        if (!response.ok) {
          throw new Error(body.message || body.error || `Yêu cầu thất bại (${response.status})`);
        }
        if (active) setTrips(Array.isArray(body) ? body : []);
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadTrips();
    return () => { active = false; };
  }, []);

  return (
    <section className="panel history-panel">
      <div className="section-title">
        <div><h2>Lịch sử chuyến</h2><p>Các chuyến đã hoàn thành của bạn</p></div>
      </div>
      {loading && <p>Đang tải lịch sử chuyến...</p>}
      {error && <p className="map-error" role="alert">{error}</p>}
      {!loading && !error && trips.length === 0 && <p>Bạn chưa có chuyến nào đã hoàn thành.</p>}
      {!loading && !error && trips.length > 0 && (
        <div className="table-scroll">
          <table className="data-table history-data-table">
            <thead><tr><th>GIÁ</th><th>TRẠNG THÁI</th><th>NGÀY</th><th>CHI TIẾT</th></tr></thead>
            <tbody>{trips.map((trip) => (
              <tr key={trip.id}>
                <td><strong>{formatPrice(trip.price)}</strong></td>
                <td><span className="complete-tag"><i />{formatStatus(trip.status)}</span></td>
                <td>{formatDate(trip.createdAt)}</td>
                <td><button className="table-detail-button" onClick={() => setSelected(trip)}>Chi tiết</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {selected && (
        <div className="trip-detail-backdrop" onClick={() => setSelected(null)}>
          <section className="trip-detail-dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="trip-detail-heading">
              <div><small>MÃ CHUYẾN</small><h2>{selected.id}</h2></div>
              <button className="icon-button" onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="trip-detail-row"><span>Giá</span><strong>{formatPrice(selected.price)}</strong></div>
            <div className="trip-detail-row"><span>Trạng thái</span><strong>{formatStatus(selected.status)}</strong></div>
            <div className="trip-detail-row"><span>Ngày</span><strong>{formatDate(selected.createdAt)}</strong></div>
            <div className="trip-detail-row"><span>Lộ trình</span><strong>{formatRoute(selected)}</strong></div>
            <button className="button button-primary button-full" onClick={() => setSelected(null)}>Đóng</button>
          </section>
        </div>
      )}
    </section>
  );
}
