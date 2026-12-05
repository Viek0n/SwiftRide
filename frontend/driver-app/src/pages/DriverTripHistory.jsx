import { useEffect, useState } from "react";
import { getDriverHistory } from "../api/client";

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
        const body = await getDriverHistory();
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
    <section className="min-w-0 rounded-lg border border-[#eaedf2] bg-white p-[19px] shadow-[0_2px_8px_#1a2c4b05]">
      <div className="mb-4 flex items-center justify-between gap-[10px]">
        <div><h2 className="m-0 font-['Manrope',sans-serif] text-[13px] font-bold tracking-[-0.15px] text-[#273248]">Lịch sử chuyến</h2><p className="mt-[5px] text-[10px] text-[#9aa3b1]">Các chuyến đã hoàn thành của bạn</p></div>
      </div>
      {loading && <p className="text-sm text-[#697589]">Đang tải lịch sử chuyến...</p>}
      {error && <p className="my-[6px] text-[10px] text-[#b42318]" role="alert">{error}</p>}
      {!loading && !error && trips.length === 0 && <p className="text-sm text-[#697589]">Bạn chưa có chuyến nào đã hoàn thành.</p>}
      {!loading && !error && trips.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-left">
            <thead><tr>{["GIÁ", "TRẠNG THÁI", "NGÀY", "CHI TIẾT"].map((heading) => <th className="border-b border-[#eef0f4] px-[5px] py-3 text-[8px] font-bold tracking-[0.55px] text-[#9aa3b2]" key={heading}>{heading}</th>)}</tr></thead>
            <tbody>{trips.map((trip) => (
              <tr key={trip.id}>
                <td className="overflow-hidden border-b border-[#f0f2f5] px-[5px] py-[13px] text-[9px] leading-[1.4] text-[#697589] "><strong className="text-[9px] text-[#49566b]">{formatPrice(trip.price)}</strong></td>
                <td className="overflow-hidden border-b border-[#f0f2f5] px-[5px] py-[13px] text-[9px] leading-[1.4] text-[#697589] "><span className="inline-flex items-center gap-[5px] rounded-[5px] bg-[#e9f7f0] p-1 text-[7px] font-semibold text-[#21865e]"><i className="h-[5px] w-[5px] rounded-full bg-[#28a873]" />{formatStatus(trip.status)}</span></td>
                <td className="overflow-hidden border-b border-[#f0f2f5] px-[5px] py-[13px] text-[9px] leading-[1.4] text-[#697589] ">{formatDate(trip.createdAt)}</td>
                <td className="overflow-hidden border-b border-[#f0f2f5] px-[5px] py-[13px] text-[9px] leading-[1.4] text-[#697589] "><button className="min-h-[27px] whitespace-nowrap rounded-[5px] border border-[#dfe5fa] bg-[#f5f7ff] px-[5px] text-[8px] font-semibold text-[#4a63d1] hover:border-[#9cacef] hover:bg-[#edf0ff]" onClick={() => setSelected(trip)}>Chi tiết</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#15213a70] p-[18px]" onClick={() => setSelected(null)}>
          <section className="w-full max-w-[390px] rounded-[13px] border border-[#e8ebf1] bg-white p-[18px] shadow-[0_18px_50px_#12203a33]" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="mb-1 flex items-center justify-between border-b border-[#edf0f4] pb-3">
              <div><small className="text-[8px] font-bold tracking-[0.6px] text-[#98a2b1]">MÃ CHUYẾN</small><h2 className="mt-1 font-['Manrope',sans-serif] text-base font-extrabold text-[#334159]">{selected.id}</h2></div>
              <button className="relative inline-grid h-[31px] w-[31px] place-items-center rounded-[7px] border border-[#e8ebf0] bg-white text-base text-[#5e6a7e]" onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="flex justify-between gap-3 border-b border-[#f0f2f5] py-[11px] text-[9px] text-[#8a95a6]"><span>Giá</span><strong className="text-right text-[9px] text-[#4a576b]">{formatPrice(selected.price)}</strong></div>
            <div className="flex justify-between gap-3 border-b border-[#f0f2f5] py-[11px] text-[9px] text-[#8a95a6]"><span>Trạng thái</span><strong className="text-right text-[9px] text-[#4a576b]">{formatStatus(selected.status)}</strong></div>
            <div className="flex justify-between gap-3 border-b border-[#f0f2f5] py-[11px] text-[9px] text-[#8a95a6]"><span>Ngày</span><strong className="text-right text-[9px] text-[#4a576b]">{formatDate(selected.createdAt)}</strong></div>
            <div className="flex justify-between gap-3 border-b border-[#f0f2f5] py-[11px] text-[9px] text-[#8a95a6]"><span>Lộ trình</span><strong className="text-right text-[9px] text-[#4a576b]">{formatRoute(selected)}</strong></div>
            <button className="mt-[15px] inline-flex min-h-[34px] w-full items-center justify-center rounded-md border border-[#4263eb] bg-[#4263eb] px-[13px] text-[10px] font-semibold text-white" onClick={() => setSelected(null)}>Đóng</button>
          </section>
        </div>
      )}
    </section>
  );
}
