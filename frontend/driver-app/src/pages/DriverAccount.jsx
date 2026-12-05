import { useEffect, useState } from "react";

const SESSION_KEY = "swiftride.driver.session";

export default function DriverAccount() {
  const [data, setData] = useState({ user: null, driver: null });

  useEffect(() => {
    try { setData(JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}")); }
    catch { setData({ user: null, driver: null }); }
  }, []);

  const initials = (data.user?.name || "Tài xế").split(" ").filter(Boolean).slice(-1)[0]?.[0]?.toUpperCase() || "T";

  return (
    <div className="profile-layout [display:grid] [grid-template-columns:minmax(0,_1fr)] [gap:11px] [align-items:start] max-[930px]:[grid-template-columns:1fr] max-[650px]:[gap:10px] ">
      <section className="panel [min-width:0] [padding:19px] [border:1px_solid_#eaedf2] [border-radius:9px] [background:var(--surface)] [box-shadow:0_2px_8px_#1a2c4b05] max-[650px]:[padding:14px] max-[650px]:[border-radius:8px] profile-card [padding:0] [overflow:hidden] ">
        <div className="profile-cover [height:116px] [display:flex] [align-items:flex-start] [justify-content:flex-end] [padding:16px] [background:radial-gradient(circle_at_75%_20%,_#5f7cf4_0,_transparent_33%),_linear-gradient(115deg,_#1d315d,_#344d8d_55%,_#5069b1)] [&_span]:[color:#ffffffa1] [&_span]:[font-size:8px] [&_span]:[font-weight:700] [&_span]:[letter-spacing:1.1px] "><span>ĐỐI TÁC TÀI XẾ SWIFTRIDE</span></div>
        <div className="profile-overview [display:flex] [align-items:center] [gap:13px] [padding:0_20px] [margin-top:-28px] [&>div:nth-child(2)]:[flex:1] [&>div:nth-child(2)]:[padding-top:11px] [&_h2]:[margin:0_0_4px] [&_h2]:[color:#354158] [&_h2]:[font:800_14px_Manrope,_sans-serif] [&_p]:[margin:0] [&_p]:[color:#9aa4b2] [&_p]:[font-size:9px] max-[650px]:[padding:0_13px] max-[650px]:[gap:9px] max-[650px]:[&_h2]:[font-size:12px] max-[650px]:[&_.verified-tag]:[font-size:7px] ">
          <div className="profile-avatar [position:relative] [width:62px] [height:62px] [display:grid] [place-items:center] [border:4px_solid_white] [border-radius:50%] [color:#344e9d] [background:#dfe6ff] [font-size:15px] [font-weight:700] [&_span]:[position:absolute] [&_span]:[right:0] [&_span]:[bottom:0] [&_span]:[width:16px] [&_span]:[height:16px] [&_span]:[display:grid] [&_span]:[place-items:center] [&_span]:[border:2px_solid_white] [&_span]:[border-radius:50%] [&_span]:[color:white] [&_span]:[background:#27a776] [&_span]:[font-size:8px] ">{initials}<span>✓</span></div>
          <div><h2>{data.user?.name || "-"}</h2><p>Tài xế SwiftRide</p></div>
        </div>
        <div className="profile-form [padding:19px_20px] [&_.section-title]:[margin-bottom:16px] max-[650px]:[padding:15px_13px] ">
          <div className="form-grid [display:grid] [grid-template-columns:repeat(2,_1fr)] [gap:13px] [&_label]:[display:flex] [&_label]:[flex-direction:column] [&_label]:[gap:6px] [&_label]:[color:#778397] [&_label]:[font-size:9px] [&_label]:[font-weight:600] [&_input]:[width:100%] [&_input]:[height:34px] [&_input]:[padding:0_9px] [&_input]:[border:1px_solid_#e6eaf0] [&_input]:[border-radius:5px] [&_input]:[outline:none] [&_input]:[color:#4b586c] [&_input]:[background:#fff] [&_input]:[font-size:9px] [&_input:focus]:[border-color:#91a4f6] [&_input:focus]:[box-shadow:0_0_0_2px_#edf0ff] max-[650px]:[gap:11px_8px] max-[650px]:[&_input]:[padding:0_7px] max-[650px]:[&_input]:[font-size:8px] ">
            <label>Họ và tên<input value={data.user?.name || ""} readOnly /></label>
            <label>Số điện thoại<input value={data.user?.phone || ""} readOnly /></label>
          </div>
        </div>
      </section>
      <aside className="profile-side [display:flex] [flex-direction:column] [gap:13px] max-[930px]:[display:grid] max-[930px]:[grid-template-columns:1fr_1fr] max-[650px]:[display:flex] ">
        <section className="panel [min-width:0] [padding:19px] [border:1px_solid_#eaedf2] [border-radius:9px] [background:var(--surface)] [box-shadow:0_2px_8px_#1a2c4b05] max-[650px]:[padding:14px] max-[650px]:[border-radius:8px] account-panel [padding:16px] [&_.section-title]:[margin-bottom:10px] [&>button]:[width:100%] [&>button]:[display:flex] [&>button]:[align-items:center] [&>button]:[gap:9px] [&>button]:[padding:11px_0] [&>button]:[border:0] [&>button]:[border-top:1px_solid_#f0f2f5] [&>button]:[color:#617087] [&>button]:[background:transparent] [&>button]:[text-align:left] [&>button>span]:[width:27px] [&>button>span]:[height:27px] [&>button>span]:[display:grid] [&>button>span]:[place-items:center] [&>button>span]:[border-radius:7px] [&>button>span]:[color:#5e72cd] [&>button>span]:[background:#eff1ff] [&>button>span]:[font-size:12px] [&>button_div]:[display:flex] [&>button_div]:[flex:1] [&>button_div]:[flex-direction:column] [&>button_div]:[gap:4px] [&>button_strong]:[color:#556176] [&>button_strong]:[font-size:9px] [&>button_small]:[color:#9aa4b1] [&>button_small]:[font-size:8px] [&>button_b]:[color:#9da7b5] [&>button_b]:[font-size:17px] [&>button_b]:[font-weight:400] ">
          <div className="section-title [display:flex] [justify-content:space-between] [align-items:flex-start] [gap:10px] [&_h2]:[margin:0] [&_h2]:[color:#273248] [&_h2]:[font:700_13px_Manrope,_sans-serif] [&_h2]:[letter-spacing:-.15px] [&_p]:[margin:5px_0_0] [&_p]:[color:#9aa3b1] [&_p]:[font-size:10px] "><div><h2>Phương tiện</h2></div></div>
          <div className="vehicle-info [display:grid] [grid-template-columns:repeat(4,_1fr)] [padding:17px_20px] [border-bottom:1px_solid_#eef0f4] [&>div]:[display:flex] [&>div]:[flex-direction:column] [&>div]:[gap:7px] [&>div]:[padding:0_9px] [&>div]:[border-right:1px_solid_#eff1f4] [&>div:first-child]:[padding-left:0] [&>div:last-child]:[border:0] [&_span]:[color:#a0a8b4] [&_span]:[font-size:7px] [&_span]:[font-weight:700] [&_span]:[letter-spacing:.45px] [&_strong]:[color:#4a576c] [&_strong]:[font-size:9px] max-[650px]:[grid-template-columns:repeat(2,_1fr)] max-[650px]:[gap:12px_0] max-[650px]:[padding:14px] max-[650px]:[&>div:nth-child(2)]:[border-right:0] max-[650px]:[&>div:nth-child(3)]:[padding-left:0] max-[650px]:[&>div]:[padding-left:10px] ">
            <div><span>BẰNG LÁI XE</span><strong>{data.driver?.driverLicense || "-"}</strong></div>
            <div><span>BIỂN SỐ XE</span><strong>{data.driver?.licensePlate || "-"}</strong></div>
          </div>
        </section>
      </aside>
    </div>
  );
}
