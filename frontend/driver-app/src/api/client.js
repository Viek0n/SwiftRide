const API_BASE_URL = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const SESSION_KEY = "swiftride.driver.session";

export function getDriverSession() {
  try {
    return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}");
  } catch {
    return {};
  }
}

export function getDriverId() {
  const session = getDriverSession();
  return session.driver?.id || session.driver?.userId || session.user?.id;
}

async function request(path, options = {}) {
  const session = getDriverSession();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return null;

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
    throw new Error(body.message || body.detail || body.error || `Yêu cầu thất bại (${response.status})`);
  }
  return body;
}

export function registerRider(body) {
  return request("/auth/register/rider", { method: "POST", body: JSON.stringify(body) });
}

export function registerDriver(body) {
  return request("/auth/register/driver", { method: "POST", body: JSON.stringify(body) });
}

export function loginDriver(body) {
  return request("/auth/login/driver", { method: "POST", body: JSON.stringify(body) });
}

export function getDriverHistory() {
  return request("/trips/me/history");
}

export function getWaitingOffers() {
  return request("/trips/me/offers/wait");
}

export function waitForTrip(tripId, status) {
  const params = new URLSearchParams({ sinceStatus: status || "" });
  return request(`/trips/${encodeURIComponent(tripId)}/wait?${params}`);
}

export function updateDriverPosition(position) {
  return request("/active-drivers/me", { method: "PUT", body: JSON.stringify(position) });
}

export function startDriverMatching() {
  return request("/active-drivers/me/matching", { method: "PUT" });
}

export function stopDriverMatching() {
  return request("/active-drivers/me/matching/stop", { method: "PUT" });
}

export function rejectTripOffer(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/driver-reject`, { method: "POST" });
}

export function acceptTripOffer(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/driver-accept`, { method: "POST" });
}

export function getTrip(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}`);
}

export function markTripPickedUp(tripId, driverId) {
  return request(`/trips/${encodeURIComponent(tripId)}/pickedup`, {
    method: "POST",
    body: JSON.stringify({ driverId }),
  });
}

export function completeTrip(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/complete`, { method: "PATCH" });
}
