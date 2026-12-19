import { createHash, randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminAuth, getFirebaseAdminFirestore } from "../../server/firebase-admin.js";

const PROJECTS = new Set(["A1", "A2", "B1"]);
const EVENT_TYPES = new Set(["page_view", "login", "print_requested", "exam_started", "exam_completed"]);

function setHeaders(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
}

export default async function handler(req, res) {
  setHeaders(res);

  // Browser-origin allowlist protects anonymous page/print events from arbitrary sites.
  const allowedOrigins = (process.env.ANALYTICS_ALLOWED_ORIGINS || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins.includes(origin)) {
    return res.status(403).json({ error: "origin_not_allowed" });
  }

  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Vary", "Origin");

  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const body = req.body && typeof req.body === "object" ? req.body : {};
  const project = typeof body.project === "string" ? body.project.toUpperCase() : "";
  const type = typeof body.type === "string" ? body.type : "";
  const visitorId = typeof body.visitorId === "string" ? body.visitorId : "";

  if (!PROJECTS.has(project) || !EVENT_TYPES.has(type)) {
    return res.status(400).json({ error: "invalid_event" });
  }
  if (!visitorId || visitorId.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(visitorId)) {
    return res.status(400).json({ error: "invalid_visitor_id" });
  }

  let identity = { uid: null, email: null, name: null };
  const authorization = req.headers.authorization;
  if (typeof authorization === "string" && authorization.startsWith("Bearer ")) {
    try {
      const decoded = await getFirebaseAdminAuth().verifyIdToken(authorization.slice(7).trim());
      identity = {
        uid: decoded.uid,
        email: decoded.email ?? null,
        name: typeof decoded.name === "string" ? decoded.name.slice(0, 120) : null,
      };
    } catch {
      return res.status(401).json({ error: "invalid_or_expired_id_token" });
    }
  }

  if (type === "login" && !identity.uid) {
    return res.status(401).json({ error: "authentication_required" });
  }

  const ip = req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || "unknown";
  const rateKey = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  const db = getFirebaseAdminFirestore();
  const rateRef = db.collection("analyticsRateLimits").doc(rateKey);
  const now = Date.now();

  try {
    await db.runTransaction(async (tx) => {
      const rate = await tx.get(rateRef);
      const previous = rate.exists ? rate.data() : {};
      const windowStart = Number(previous.windowStart || 0);
      const count = windowStart > now - 60_000 ? Number(previous.count || 0) : 0;
      if (count >= 120) {
        const error = new Error("rate_limited");
        error.statusCode = 429;
        throw error;
      }
      tx.set(rateRef, { windowStart: count ? windowStart : now, count: count + 1, updatedAt: FieldValue.serverTimestamp() });
    });

    const event = {
      project,
      type,
      visitorId,
      uid: identity.uid,
      email: identity.email,
      displayName: identity.name,
      createdAt: FieldValue.serverTimestamp(),
      eventId: randomUUID(),
      metadata: {
        path: typeof body.path === "string" ? body.path.slice(0, 300) : null,
        examId: typeof body.examId === "string" ? body.examId.slice(0, 100) : null,
        score: Number.isFinite(body.score) ? Math.max(0, Math.min(100, body.score)) : null,
      },
    };
    await db.collection("analyticsEvents").add(event);
    return res.status(202).json({ accepted: true });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    if (status >= 500) console.error("Analytics event write failed", error?.message ?? "unknown_error");
    return res.status(status).json({ error: status === 429 ? "rate_limited" : "analytics_unavailable" });
  }
}
