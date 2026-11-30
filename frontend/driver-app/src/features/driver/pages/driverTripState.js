export function getDriverUserId(session) {
  return session.user?.id || session.driver?.userId;
}

export function recoverDriverPhase(activeTrip, state, offers, now = Date.now()) {
  const phases = { PICKUP: "pickup", INPROGRESS: "inprogress", COMPLETE: "payment" };
  if (activeTrip && phases[activeTrip.status]) {
    return { phase: phases[activeTrip.status], trip: activeTrip, offer: null };
  }
  const pending = (Array.isArray(offers) ? offers : []).find((item) =>
    item.status === "PENDING" && Date.parse(item.expiresAt) > now
  );
  if (pending) return { phase: "offer", trip: null, offer: pending };
  const stage = state?.activeStage || state?.stage?.stage;
  if (stage === "MATCHING") return { phase: "matching", trip: null, offer: null };
  if (stage === "IN_MATCH" || stage === "MATCH_FOUND") {
    return { phase: "recovering", trip: null, offer: null };
  }
  if (!state || stage === "ONLINE" || stage === "OFFLINE") {
    return { phase: "idle", trip: null, offer: null };
  }
  return { phase: "recovering", trip: null, offer: null };
}

export function driverErrorMessage(status, message) {
  if (status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng xuất và đăng nhập lại.";
  if (status === 403) return "Tài khoản không có quyền thực hiện thao tác này.";
  if (status === 409 || /no longer pending|expired/i.test(message || "")) {
    return "Lời mời hoặc trạng thái chuyến đã thay đổi. Đang cập nhật lại.";
  }
  if (status === 503) return "Dịch vụ đang tạm thời không sẵn sàng. Hãy thử lại sau.";
  if (status >= 500) return "Máy chủ chưa xử lý được yêu cầu. Hãy thử cập nhật trạng thái.";
  return message || `Yêu cầu thất bại (${status}).`;
}
