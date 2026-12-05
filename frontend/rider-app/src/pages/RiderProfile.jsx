import { useEffect, useState } from "react";

const SESSION_KEY = "swiftride.rider.session";

export default function RiderProfile() {
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    const session = JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}");
    setProfile(session.user || null);
  }, []);

  return (
    <section className="max-w-full rounded-lg border border-[#eaedf2] bg-white p-[18px] shadow-[0_2px_8px_#1a2c4b05]">
      <div className="mb-3 grid h-[46px] w-[46px] place-items-center rounded-full bg-[#dfe6ff] text-[13px] font-bold text-[#344e9d]">{(profile?.name || "Hành khách").split(" ").slice(-1)[0].slice(0, 1).toUpperCase()}</div>
      <div className="flex justify-between gap-3 border-t border-[#eef0f4] py-[13px] text-[10px]"><span className="text-[#8d98a8]">Họ và tên</span><strong className="text-right text-[#435067]">{profile?.name || "-"}</strong></div>
      <div className="flex justify-between gap-3 border-t border-[#eef0f4] py-[13px] text-[10px]"><span className="text-[#8d98a8]">Số điện thoại</span><strong className="text-right text-[#435067]">{profile?.phone || "-"}</strong></div>
      <div className="flex justify-between gap-3 border-t border-[#eef0f4] py-[13px] text-[10px]"><span className="text-[#8d98a8]">Ngày tham gia</span><strong className="text-right text-[#435067]">{profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString("vi-VN") : "-"}</strong></div>
    </section>
  );
}
