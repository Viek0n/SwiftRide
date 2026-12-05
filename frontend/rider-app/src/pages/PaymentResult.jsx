import { useEffect, useState } from "react";

const API = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const SESSION_KEY = "swiftride.rider.session";
const POLL_INTERVAL_MS = 2000;
const TERMINAL_STATUSES = new Set(["SUCCEEDED", "FAILED", "REQUIRES_REVIEW"]);

export default function PaymentResult({ navigate }) {
  const tripId = new URLSearchParams(window.location.search).get("tripId");
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!tripId) {
      setError("Không tìm thấy mã chuyến đi trong kết quả thanh toán.");
      return undefined;
    }

    let cancelled = false;
    let timeoutId;

    const checkPayment = async () => {
      try {
        const session = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}");
        const response = await fetch(`${API}/payments/${encodeURIComponent(tripId)}`, {
          headers: {
            "ngrok-skip-browser-warning": "true",
            ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
          },
        });
        const text = await response.text();
        let body = {};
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

        if (cancelled) return;
        setPayment(body);
        setError("");
        if (!TERMINAL_STATUSES.has(body.status)) {
          timeoutId = window.setTimeout(checkPayment, POLL_INTERVAL_MS);
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      }
    };

    checkPayment();
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [tripId]);

  const status = payment?.status;
  const title = status === "SUCCEEDED"
    ? "Thanh toán thành công"
    : status === "FAILED"
      ? "Thanh toán chưa thành công"
      : status === "REQUIRES_REVIEW"
        ? "Giao dịch cần được kiểm tra"
        : "Đang xác nhận thanh toán";
  const message = status === "SUCCEEDED"
    ? "Giao dịch đã được VNPay xác nhận."
    : status === "FAILED"
      ? "VNPay không hoàn tất giao dịch. Bạn có thể quay lại ứng dụng để thử lại."
      : status === "REQUIRES_REVIEW"
        ? "Giao dịch cần được bộ phận hỗ trợ kiểm tra trước khi tiếp tục."
        : "SwiftRide đang chờ thông báo xác nhận từ VNPay. Trang này sẽ tự cập nhật.";

  return (
    <section className="panel" aria-live="polite">
      <div className="section-title">
        <div>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      </div>
      {tripId && <p>Mã chuyến: {tripId}</p>}
      {error && <p role="alert" className="map-error">{error}</p>}
      <button className="button button-primary" onClick={() => navigate("/rider/map")}>
        Quay lại SwiftRide
      </button>
    </section>
  );
}
