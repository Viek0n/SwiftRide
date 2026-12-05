import { useEffect, useState } from "react";
import { getPaymentStatus } from "../api/client";
const POLL_INTERVAL_MS = 2000;
const TERMINAL_STATUSES = new Set(["SUCCEEDED", "FAILED", "REQUIRES_REVIEW"]);

export default function PaymentResult({ navigate }) {
  const searchParams = new URLSearchParams(window.location.search);
  const tripId = searchParams.get("tripId");
  const returnStatus = searchParams.get("status");
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (returnStatus === "success" || !tripId) {
      return undefined;
    }

    let cancelled = false;
    let timeoutId;

    const checkPayment = async () => {
      try {
        const body = await getPaymentStatus(tripId);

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
  }, [tripId, returnStatus]);

  const isSuccess = returnStatus === "success" || payment?.status === "SUCCEEDED";
  const title = isSuccess
    ? "Thanh toán thành công"
    : "Thanh toán chưa được xác nhận";
  const message = isSuccess
    ? "Giao dịch đã được VNPay xác nhận."
    : "SwiftRide chưa thể xác nhận thanh toán. Vui lòng kiểm tra lại sau.";

  return (
    <section className="panel" aria-live="polite">
      <div className="section-title">
        <div>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      </div>
      {error && <p role="alert" className="map-error">{error}</p>}
      <button className="button button-primary" onClick={() => navigate("/rider/map")}>
        Quay lại SwiftRide
      </button>
    </section>
  );
}
