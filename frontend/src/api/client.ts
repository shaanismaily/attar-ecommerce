import axios from "axios";

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "");

if (import.meta.env.PROD && !configuredApiUrl) {
  throw new Error("VITE_API_URL must be configured for a production frontend build.");
}

if (configuredApiUrl) {
  let parsedApiUrl: URL;

  try {
    parsedApiUrl = new URL(configuredApiUrl);
  } catch {
    throw new Error("VITE_API_URL must be an absolute HTTP(S) API URL.");
  }

  if (!["http:", "https:"].includes(parsedApiUrl.protocol)) {
    throw new Error("VITE_API_URL must use HTTP or HTTPS.");
  }

  if (!parsedApiUrl.pathname.endsWith("/api/v1")) {
    throw new Error("VITE_API_URL must include the /api/v1 path.");
  }

  if (parsedApiUrl.search || parsedApiUrl.hash) {
    throw new Error("VITE_API_URL must not include query parameters or a fragment.");
  }

  if (import.meta.env.PROD && parsedApiUrl.protocol !== "https:") {
    throw new Error("VITE_API_URL must use HTTPS in production.");
  }
}

const client = axios.create({
  baseURL: configuredApiUrl ?? "http://localhost:8000/api/v1",
  withCredentials: true,
});

export default client;
