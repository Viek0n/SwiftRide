import { useState } from "react";
import { loginDriver, registerDriver, registerRider } from "../../api/client";
const SESSION_KEY = "swiftride.driver.session";

export default function AuthPage({ mode, navigate, onSuccess }) {
  const [values, setValues] = useState({
    name: "",
    phone: "",
    password: "",
    driverLicense: "",
    licensePlate: "",
  });
  const [pendingUserId, setPendingUserId] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isRegister = mode === "register";

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
      event.preventDefault();
      setError("");
      setIsSubmitting(true);

      try {
        if (isRegister) {
          let userId = pendingUserId;

          if (!userId) {
            const user = await registerRider({
              name: values.name.trim(),
              phone: values.phone.trim(),
              password: values.password,
            });

            userId = user.id;
            setPendingUserId(userId);
          }

          await registerDriver({
            userId,
            driverLicense: values.driverLicense.trim(),
            licensePlate: values.licensePlate.trim(),
          });
        }

        // Login after registration, or directly login in login mode.
        const result = await loginDriver({
          phone: values.phone.trim(),
          password: values.password,
        });

        if (!result.accessToken || !result.user) {
          throw new Error("Invalid login response");
        }

        window.sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            accessToken: result.accessToken,
            user: result.user,
            driver: result.driver,
          })
        );

        onSuccess();

    } catch (requestError) {
        setError(
            requestError.message ||
            "Unable to connect to server. Please try again."
        );
    } finally {
        setIsSubmitting(false);
    }
  }

  function switchMode(event, nextMode) {
    event.preventDefault();
    navigate(`/driver/${nextMode}`);
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_12%_8%,#dce5ff_0,transparent_35%),radial-gradient(ellipse_at_95%_95%,#dcefe8_0,transparent_30%),#f5f7fb] px-[18px] py-8">
      <section className="w-full max-w-[470px] rounded-[18px] border border-[#e8ecf3] bg-white p-[28px_22px_24px] shadow-[0_24px_70px_#1c2b4a12] min-[481px]:p-[36px_42px_30px]" aria-labelledby="auth-title">
        <div className="flex items-center gap-[10px] font-['Manrope',sans-serif] text-[20px] font-extrabold tracking-[-0.7px] text-[#17243d]">
          <span className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-[#4263eb] text-white shadow-[0_6px_15px_#4263eb38]">S</span>
          <span>SwiftRide</span>
          <span className="ml-auto rounded-[5px] bg-[#eef1ff] px-[7px] py-[5px] font-['DM_Sans',sans-serif] text-[9px] font-bold tracking-[0.8px] text-[#4662d5]">TÀI XẾ</span>
        </div>
        <div className="my-[31px] mb-[22px]">
          <p className="mb-2 text-[9px] font-bold tracking-[1.1px] text-[#5470de]">{isRegister ? "BẮT ĐẦU CÙNG SWIFTRIDE" : "CHÀO MỪNG TRỞ LẠI"}</p>
          <h1 id="auth-title" className="m-0 font-['Manrope',sans-serif] text-[22px] font-extrabold tracking-[-0.8px] text-[#18243b] min-[481px]:text-[25px]">{isRegister ? "Tạo tài khoản tài xế" : "Đăng nhập tài xế"}</h1>
          <p className="mt-2 text-xs leading-[1.6] text-[#8490a5]">{isRegister ? "Đăng ký để nhận chuyến và đồng hành cùng SwiftRide." : "Đăng nhập để tiếp tục hành trình của bạn."}</p>
        </div>

        <div className="mb-[21px] grid grid-cols-2 gap-1 rounded-lg bg-[#f3f5f9] p-1" role="tablist" aria-label="Tài khoản">
          <a
            href="/driver/login"
            className={`rounded-md p-[10px] text-center text-[11px] font-semibold ${!isRegister ? "bg-white text-[#25375c] shadow-[0_2px_6px_#17243d12]" : "text-[#8993a5]"}`}
            aria-selected={!isRegister}
            role="tab"
            onClick={(event) => switchMode(event, "login")}
          >
            Đăng nhập
          </a>
          <a
            href="/driver/register"
            className={`rounded-md p-[10px] text-center text-[11px] font-semibold ${isRegister ? "bg-white text-[#25375c] shadow-[0_2px_6px_#17243d12]" : "text-[#8993a5]"}`}
            aria-selected={isRegister}
            role="tab"
            onClick={(event) => switchMode(event, "register")}
          >
            Đăng ký
          </a>
        </div>

        <form className="flex flex-col gap-[14px]" onSubmit={handleSubmit}>
          {isRegister && (
            <label className="flex min-w-0 flex-1 flex-col gap-[7px] text-[11px] font-semibold text-[#48566c]">
              Họ và tên
              <input className="h-[42px] w-full rounded-[7px] border border-[#e1e6ef] bg-white px-3 text-xs text-[#253148] outline-none transition focus:border-[#7388ed] focus:shadow-[0_0_0_3px_#4263eb18]" name="name" autoComplete="name" value={values.name} onChange={updateField} required minLength={2} />
            </label>
          )}
          <label className="flex min-w-0 flex-1 flex-col gap-[7px] text-[11px] font-semibold text-[#48566c]">
            Số điện thoại
            <input className="h-[42px] w-full rounded-[7px] border border-[#e1e6ef] bg-white px-3 text-xs text-[#253148] outline-none transition focus:border-[#7388ed] focus:shadow-[0_0_0_3px_#4263eb18]" name="phone" type="tel" autoComplete="tel" value={values.phone} onChange={updateField} required />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-[7px] text-[11px] font-semibold text-[#48566c]">
            Mật khẩu
            <input className="h-[42px] w-full rounded-[7px] border border-[#e1e6ef] bg-white px-3 text-xs text-[#253148] outline-none transition focus:border-[#7388ed] focus:shadow-[0_0_0_3px_#4263eb18]" name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} value={values.password} onChange={updateField} required minLength={8} />
          </label>
          {isRegister && (
            <div className="flex flex-col gap-3 min-[481px]:flex-row">
              <label className="flex min-w-0 flex-1 flex-col gap-[7px] text-[11px] font-semibold text-[#48566c]">
                Bằng lái xe
                <input className="h-[42px] w-full rounded-[7px] border border-[#e1e6ef] bg-white px-3 text-xs text-[#253148] outline-none transition focus:border-[#7388ed] focus:shadow-[0_0_0_3px_#4263eb18]" name="driverLicense" autoComplete="off" value={values.driverLicense} onChange={updateField} required />
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-[7px] text-[11px] font-semibold text-[#48566c]">
                Biển số xe
                <input className="h-[42px] w-full rounded-[7px] border border-[#e1e6ef] bg-white px-3 text-xs text-[#253148] outline-none transition focus:border-[#7388ed] focus:shadow-[0_0_0_3px_#4263eb18]" name="licensePlate" autoComplete="off" value={values.licensePlate} onChange={updateField} required />
              </label>
            </div>
          )}
          {error && <p className="m-0 rounded-md border border-[#f4d0d0] bg-[#fff5f5] px-3 py-[10px] text-[11px] leading-[1.5] text-[#a43737]" role="alert">{error}</p>}
          <button className="mt-[3px] flex min-h-11 items-center justify-center gap-3 rounded-[7px] bg-[#4263eb] px-[14px] text-xs font-bold text-white shadow-[0_5px_12px_#4263eb2e] transition hover:enabled:bg-[#3455d1] disabled:cursor-wait disabled:opacity-70" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Đang xử lý..." : isRegister ? "Tạo tài khoản" : "Đăng nhập"}
            {!isSubmitting && <span className="text-base" aria-hidden="true">→</span>}
          </button>
        </form>

        <p className="mt-[21px] text-center text-[11px] text-[#788499]">
          {isRegister ? "Đã có tài khoản?" : "Bạn chưa có tài khoản?"}{" "}
          <a className="font-bold text-[#4263eb]" href={`/driver/${isRegister ? "login" : "register"}`} onClick={(event) => switchMode(event, isRegister ? "login" : "register")}>
            {isRegister ? "Đăng nhập" : "Đăng ký tài xế"}
          </a>
        </p>
        <p className="mt-[17px] border-t border-[#eef0f4] pt-[17px] text-center text-[9px] leading-[1.6] text-[#a0a9b8]">Bằng việc tiếp tục, bạn đồng ý với Điều khoản dịch vụ và Chính sách quyền riêng tư của SwiftRide.</p>
      </section>
    </main>
  );
}
