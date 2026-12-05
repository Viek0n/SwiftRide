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
    <div className="app-shell">
      <div className="main-column">
        <header className="topbar">
          <a className="mobile-brand" href="/rider/map" onClick={(event) => handleLink(event, "/rider/map")}>
            <span className="brand-mark">S</span>
            <span>SwiftRide</span>
          </a>
          <div className="topbar-actions"><button className="auth-logout" onClick={logout}>Đăng xuất</button></div>
        </header>
        <main className={`page-main ${isMapPage ? "map-screen-main" : ""}`}>
          {!isMapPage && <div className="page-heading">
            <div><h1>{page.title}</h1><p>{page.subtitle}</p></div>
            <div className="page-heading-right"><span className="date-chip"><span>▦</span> Thứ Sáu, 13 tháng 11, 2026</span></div>
          </div>}
          <Page navigate={navigate} />
          <footer className="page-footer"><span>© 2025 SwiftRide. Đồng hành cùng hành khách Việt.</span><span>Trung tâm hỗ trợ&nbsp; · &nbsp;Chính sách quyền riêng tư</span></footer>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Điều hướng chính">
        <button
          className={`bottom-nav-item ${path === "/rider/history" ? "active" : ""}`}
          onClick={() => navigate("/rider/history")}
        >
          <span className="bottom-nav-icon">◷</span><span>Lịch sử chuyến</span>
        </button>
        <button
          className={`bottom-nav-item ${path === "/rider/map" ? "active" : ""}`}
          onClick={() => navigate("/rider/map")}
        >
          <span className="bottom-nav-icon map-nav-icon">⌖</span><span>Bản đồ</span>
        </button>
        <button
          className={`bottom-nav-item ${path === "/rider/profile" ? "active" : ""}`}
          onClick={() => navigate("/rider/profile")}
        >
          <span className="bottom-nav-icon">♙</span><span>Hồ sơ</span>
        </button>
      </nav>
    </div>
  );
}
