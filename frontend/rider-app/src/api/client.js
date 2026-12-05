const API_BASE_URL = (process.env.REACT_APP_API_GATEWAY_URL || "http://localhost:8080").replace(/\/+$/, "");
const PHOTON_BASE_URL = "https://photon.komoot.io";
const SESSION_KEY = "swiftride.rider.session";

function getSession() {
  try {
    return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) || "{}");
  } catch {
    return {};
  }
}

async function parseResponse(response) {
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

async function request(path, options = {}) {
  const session = getSession();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
      ...(options.headers || {}),
    },
  });
  return parseResponse(response);
}

async function requestPhoton(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Không tìm được địa chỉ.");
  return response.json();
}

function photonAddress(properties = {}) {
  return [...new Set([
    properties.name,
    [properties.housenumber, properties.street].filter(Boolean).join(" "),
    properties.district,
    properties.city,
    properties.state,
    properties.country,
  ].filter(Boolean))].join(", ");
}

export function registerRider(body) {
  return request("/auth/register/rider", { method: "POST", body: JSON.stringify(body) });
}

export function loginRider(body) {
  return request("/auth/login/rider", { method: "POST", body: JSON.stringify(body) });
}

export function getRiderTrips() {
  return request("/trips");
}

export function getPaymentStatus(tripId) {
  return request(`/payments/${encodeURIComponent(tripId)}`);
}

export function getTripRoute(origin, destination) {
  return request("/matching/route", {
    method: "POST",
    body: JSON.stringify({ origin, destination }),
  });
}

export function waitForTrip(tripId, status) {
  const params = new URLSearchParams({ sinceStatus: status || "" });
  return request(`/trips/${encodeURIComponent(tripId)}/wait?${params}`);
}

export function waitForPayment(tripId) {
  return request(`/payments/${encodeURIComponent(tripId)}/wait`);
}

export function createTrip(from, to) {
  return request("/trips", { method: "POST", body: JSON.stringify({ from, to }) });
}

export function acceptTrip(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/rider-accept`, { method: "PATCH" });
}

export function rejectTrip(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/rider-reject`, { method: "POST" });
}

export function cancelTrip(tripId) {
  return request(`/trips/${encodeURIComponent(tripId)}/rider-cancel`, { method: "PATCH" });
}

export function createCheckout(tripId, idempotencyKey) {
  return request(`/payments/${encodeURIComponent(tripId)}/checkout`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export async function searchAddresses(query) {
  const params = new URLSearchParams({
    q: query,
    limit: "5",
    lat: "10.7769",
    lon: "106.7009",
  });
  const data = await requestPhoton(`${PHOTON_BASE_URL}/api/?${params}`);
  return (data.features || []).map((feature, index) => ({
    place_id: `${feature.properties.osm_id}-${index}`,
    lat: feature.geometry.coordinates[1],
    lon: feature.geometry.coordinates[0],
    display_name: photonAddress(feature.properties),
  }));
}

export async function reverseGeocode(longitude, latitude) {
  const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude) });
  const fallback = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  try {
    const data = await requestPhoton(`${PHOTON_BASE_URL}/reverse?${params}`);
    return photonAddress(data.features?.[0]?.properties) || fallback;
  } catch {
    return fallback;
  }
}
