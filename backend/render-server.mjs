// Render-only, staging-only entry point for SHAAN's existing production build.
// The regular Express entry point and local development workflow are unchanged.
import express from "express";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const origin = new URL(process.env.RENDER_EXTERNAL_URL ?? "");
if (origin.protocol !== "https:" || origin.origin !== process.env.RENDER_EXTERNAL_URL) {
  throw new Error("Render must provide a bare HTTPS RENDER_EXTERNAL_URL");
}
if (
  process.env.NODE_ENV !== "production" ||
  process.env.DEPLOYMENT_ENVIRONMENT !== "staging" ||
  process.env.MONGODB_DATABASE_ENVIRONMENT !== "staging" ||
  process.env.MONGODB_DB_NAME !== "shaan_v1_staging"
) {
  throw new Error("Render staging must use the explicitly isolated shaan_v1_staging database");
}
if (process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== origin.origin) {
  throw new Error("CORS_ORIGIN must match the Render staging origin");
}
process.env.CORS_ORIGIN = origin.origin;

const port = Number(process.env.PORT ?? 10000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT is invalid");
}

const server = express();
server.disable("x-powered-by");
server.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});

const required = [
  "MONGODB_URI", "MONGODB_ALLOWED_HOSTS",
  "ACCESS_TOKEN_SECRET", "REFRESH_TOKEN_SECRET",
  "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
];
const missing = required.filter((key) => !process.env[key]?.trim());

if (missing.length > 0) {
  // Provision a service URL and allowlist before asking the owner to enter
  // secrets in Render. No business app, database, or upload code is loaded.
  console.log("SHAAN staging configuration pending; missing keys:", missing.join(", "));
  server.get("/api/v1/health/live", (_req, res) => res.json({
    success: true, status: "configuration_required",
  }));
  server.use((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (/^\/api(?:\/|$)/i.test(req.path)) {
      return res.status(503).json({
        success: false, message: "Staging configuration required",
      });
    }
    return res.status(503).type("html").send(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SHAAN staging</title><main style="max-width:36rem;margin:15vh auto;padding:1rem;font:system-ui,sans-serif"><h1>SHAAN staging</h1><p>Configuration is pending. This is not a live store.</p></main></html>'
    );
  });
} else {
  // The original backend validates all production-grade configuration.
  // Only import it after required credentials have been supplied.
  const { default: api } = await import("./dist/app.js");
  const frontendDist = fileURLToPath(new URL("../frontend/dist/", import.meta.url));
  const indexPath = join(frontendDist, "index.html");
  if (!existsSync(indexPath)) throw new Error("Frontend build is missing");

  // Keep the original /api/v1 paths intact, not mounted under a second prefix.
  // A nonexistent API route must not fall back to React's index.html.
  server.use((req, res, next) => {
    if (!/^\/api(?:\/|$)/i.test(req.path)) return next();
    return api(req, res, (err) => {
      if (err) return next(err);
      return res.status(404).json({ success: false, message: "API route not found" });
    });
  });
  server.use(express.static(frontendDist, { index: false, redirect: false, dotfiles: "ignore" }));
  server.get(/.*/, (req, res, next) => {
    if (!req.accepts("html") || extname(req.path) || /^\/assets(?:\/|$)/i.test(req.path)) {
      return next();
    }
    res.setHeader("Cache-Control", "no-store");
    return res.sendFile(indexPath);
  });
  server.use((_req, res) => res.status(404).type("text").send("Not found"));
  server.use((_err, _req, res, next) => {
    if (res.headersSent) return next(_err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  });
}
const httpServer = server.listen(port, "0.0.0.0", () => console.log("SHAAN staging HTTP server listening"));

// Keep connections open longer than the Render proxy's idle timeout.
httpServer.keepAliveTimeout = 120_000;
httpServer.headersTimeout = 121_000;
