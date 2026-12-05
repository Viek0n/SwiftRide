import { useCallback, useEffect, useState } from "react";
import RiderHistory from "../../pages/RiderHistory";
import RiderProfile from "../../pages/RiderProfile";
import RiderTripMap from "../../pages/RiderTripMap";
import AuthPage from "../../pages/auth/AuthPage";
import PaymentResult from "../../pages/PaymentResult";

const SESSION_KEY = "swiftride.rider.session";

const pages = [
  { match: (path) => path === "/rider/map", title: "Đặt chuyến", subtitle: "Chọn điểm đón và điểm đến.", component: RiderTripMap },
  { match: (path) => path === "/rider/history", title: "Lịch sử chuyến", subtitle: "Theo dõi các chuyến đi đã hoàn thành.", component: RiderHistory },
  { match: (path) => path === "/rider/profile", title: "Hồ sơ cá nhân", subtitle: "Thông tin tài khoản của bạn.", component: RiderProfile },
  { match: (path) => path === "/payment-result", title: "Thanh toán", subtitle: "Kiểm tra trạng thái giao dịch VNPay.", component: PaymentResult },
];

function getPath() {
  return window.location.pathname.replace(/\/+$/, "")
    || (window.sessionStorage.getItem(SESSION_KEY) ? "/rider/map" : "/rider/login");
}

export default function AppRouter() {
  const [path, setPath] = useState(getPath);
  const page = pages.find((item) => item.match(path)) || pages[0];
  const Page = page.component;
  const isMapPage = path === "/rider/map";
  const authMode = path.match(/^\/rider\/(login|register)$/)?.[1];
  const isAuthenticated = Boolean(window.sessionStorage.getItem(SESSION_KEY));

  useEffect(() => {
    const handlePopState = () => setPath(getPath());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = useCallback((nextPath) => {
    if (nextPath === path) return;
    window.history.pushState({}, "", nextPath);
    setPath(nextPath);
    window.scrollTo(0, 0);
  }, [path]);

  useEffect(() => {
    if (!authMode && !isAuthenticated) navigate("/rider/login");
    if (authMode && isAuthenticated) navigate("/rider/map");
    if (isAuthenticated && !authMode && !pages.some((item) => item.match(path))) navigate("/rider/map");
  }, [authMode, isAuthenticated, navigate, path]);

  function handleLink(event, nextPath) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(nextPath);
  }

  function logout() {
    window.sessionStorage.removeItem(SESSION_KEY);
    navigate("/rider/login");
  }

  if (authMode) {
    return <AuthPage mode={authMode} navigate={navigate} onSuccess={() => navigate("/rider/map")} />;
  }
  if (!isAuthenticated) return null;

  return (
    <div className="min-h-screen max-[650px]:flex max-[650px]:min-h-[100dvh] max-[650px]:justify-center">
      <div className="ml-[252px] min-h-screen max-[650px]:mx-auto max-[650px]:ml-0 max-[650px]:flex max-[650px]:w-full max-[650px]:max-w-[520px] max-[650px]:min-h-[100dvh] max-[650px]:flex-col max-[650px]:bg-[#f5f7fb] max-[650px]:shadow-[0_0_34px_#1a2c4b12]">
        <header className="flex h-[68px] items-center justify-between border-b border-[#e8ebf1] bg-white px-9 max-[650px]:sticky max-[650px]:top-0 max-[650px]:z-[15] max-[650px]:h-[58px] max-[650px]:gap-3 max-[650px]:px-[15px]">
          <a className="hidden items-center gap-2 whitespace-nowrap font-['Manrope',sans-serif] text-sm font-extrabold tracking-[-0.3px] text-[#233149] max-[650px]:inline-flex" href="/rider/map" onClick={(event) => handleLink(event, "/rider/map")}>
            <span className="grid h-[29px] w-[29px] place-items-center rounded-[9px] bg-[#5273fa] text-base text-white">S</span>
            <span>SwiftRide</span>
          </a>
          <div className="flex items-center gap-[19px] max-[650px]:gap-[10px]"><button className="rounded-md border border-[#e1e6ef] bg-white px-[10px] py-[7px] text-[10px] text-[#657187] transition hover:border-[#b9c6f7] hover:text-[#405ed8]" onClick={logout}>Đăng xuất</button></div>
        </header>
        <main className={`mx-auto flex min-h-[calc(100vh-68px)] w-full max-w-[1500px] flex-col px-9 pt-[30px] ${isMapPage ? "max-[650px]:min-h-[calc(100dvh-58px)] max-[650px]:flex max-[650px]:flex-col max-[650px]:px-0 max-[650px]:pb-[calc(66px+env(safe-area-inset-bottom,0px))] max-[650px]:pt-0" : "max-[650px]:min-h-[calc(100dvh-58px)] max-[650px]:px-[14px] max-[650px]:pb-[calc(92px+env(safe-area-inset-bottom,0px))] max-[650px]:pt-[19px]"}`}>
          {!isMapPage && <div className="mb-6 flex items-end justify-between gap-[18px] max-[650px]:mb-[17px] max-[650px]:items-center">
            <div><h1 className="mb-[6px] mt-0 font-['Manrope',sans-serif] text-2xl font-extrabold tracking-[-0.8px] text-[#19243a] max-[650px]:text-xl">{page.title}</h1><p className="m-0 text-[11px] text-[#8b95a7] max-[650px]:max-w-[340px] max-[650px]:leading-[1.5]">{page.subtitle}</p></div>
            <div className="shrink-0"><span className="flex items-center gap-[7px] whitespace-nowrap rounded-md border border-[#e6eaf0] bg-white px-[10px] py-2 text-[10px] text-[#6b778b]"><span>▦</span> Thứ Sáu, 13 tháng 11, 2026</span></div>
          </div>}
          <Page navigate={navigate} />
          <footer className="mt-auto flex justify-between gap-[15px] py-[21px] text-[9px] text-[#a0a9b8] max-[650px]:hidden"><span>© 2025 SwiftRide. Đồng hành cùng hành khách Việt.</span><span>Trung tâm hỗ trợ&nbsp; · &nbsp;Chính sách quyền riêng tư</span></footer>
        </main>
      </div>
      <nav className="fixed bottom-0 left-1/2 z-40 hidden min-h-[66px] w-full max-w-[520px] -translate-x-1/2 grid-cols-3 items-stretch border-t border-[#e8ebf1] bg-white px-3 py-[6px] pb-[calc(6px+env(safe-area-inset-bottom,0px))] shadow-[0_-5px_16px_#1a2c4b0b] max-[650px]:grid" aria-label="Điều hướng chính">
        <button
          className={`flex min-w-0 flex-col items-center justify-center gap-[3px] rounded-[9px] border-0 bg-transparent px-[6px] py-[2px] text-[9px] font-semibold text-[#929cad] transition ${path === "/rider/history" ? "bg-[#f0f3ff] text-[#4563df]" : ""}`}
          onClick={() => navigate("/rider/history")}
        >
          <span className="grid h-[23px] place-items-center text-[19px] leading-none">◷</span><span>Lịch sử chuyến</span>
        </button>
        <button
          className={`flex min-w-0 flex-col items-center justify-center gap-[3px] rounded-[9px] border-0 bg-transparent px-[6px] py-[2px] text-[9px] font-semibold text-[#929cad] transition ${path === "/rider/map" ? "bg-[#f0f3ff] text-[#4563df]" : ""}`}
          onClick={() => navigate("/rider/map")}
        >
          <span className="mt-[-10px] mb-[-2px] grid h-[30px] w-[30px] place-items-center rounded-full border-[3px] border-white bg-[#4c68e8] text-[17px] text-white shadow-[0_2px_8px_#2c4dcc45]">⌖</span><span> Bản đồ</span>
        </button>
        <button
          className={`flex min-w-0 flex-col items-center justify-center gap-[3px] rounded-[9px] border-0 bg-transparent px-[6px] py-[2px] text-[9px] font-semibold text-[#929cad] transition ${path === "/rider/profile" ? "bg-[#f0f3ff] text-[#4563df]" : ""}`}
          onClick={() => navigate("/rider/profile")}
        >
          <span className="grid h-[23px] place-items-center text-[19px] leading-none">♙</span><span>Hồ sơ</span>
        </button>
      </nav>
    </div>
  );
}
