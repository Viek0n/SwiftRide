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
    if (returnStatus === "success" || returnStatus === "review" || !tripId) {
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

  const isReview = returnStatus === "review" || payment?.status === "REQUIRES_REVIEW";
  const isSuccess = isReview || returnStatus === "success" || payment?.status === "SUCCEEDED";
  const title = isReview
    ? "Thanh toán đã nhận, cần rà soát"
    : isSuccess
      ? "Thanh toán thành công"
      : "Thanh toán chưa được xác nhận";
  const message = isReview
    ? "VNPay đã xác nhận giao dịch. SwiftRide đang rà soát thanh toán."
    : isSuccess
      ? "Giao dịch đã được VNPay xác nhận."
      : "SwiftRide chưa thể xác nhận thanh toán. Vui lòng kiểm tra lại sau.";

  return (
    <section className="min-w-0 rounded-lg border border-[#eaedf2] bg-white p-[19px] shadow-[0_2px_8px_#1a2c4b05]" aria-live="polite">
      <div className="flex items-start justify-between gap-[10px]">
        <div>
          <h2>{title}</h2>
          <p>{message}</p>
        </div>
      </div>
      {error && <p role="alert" className="my-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      <button className="inline-flex min-h-[34px] items-center justify-center gap-[7px] rounded-md border border-[#4263eb] bg-[#4263eb] px-[13px] text-[10px] font-semibold text-white shadow-[0_3px_7px_#4263eb26] transition hover:bg-[#3455d1]" onClick={() => navigate("/rider/map")}>
        Quay lại SwiftRide
      </button>
    </section>
  );
}
