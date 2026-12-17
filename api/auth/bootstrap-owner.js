import { timingSafeEqual } from "node:crypto";
import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
} from "../../server/firebase-admin.js";
import { FieldValue } from "firebase-admin/firestore";

function safeSecretMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (
    providedBuffer.length === 0 ||
    providedBuffer.length !== expectedBuffer.length
  ) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Vary", "Authorization, X-Owner-Bootstrap-Secret");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const authorization = req.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({ error: "missing_bearer_token" });
  }

  const idToken = authorization.slice("Bearer ".length).trim();
  const providedSecret = req.headers["x-owner-bootstrap-secret"];
  const expectedSecret = process.env.OWNER_BOOTSTRAP_SECRET;
  const expectedUid = process.env.OWNER_BOOTSTRAP_UID;

  if (!idToken || idToken.length > 8192) {
    return res.status(401).json({ error: "invalid_bearer_token" });
  }
  if (!expectedSecret || !expectedUid) {
    return res.status(503).json({ error: "bootstrap_not_configured" });
  }
  if (!safeSecretMatch(providedSecret, expectedSecret)) {
    return res.status(403).json({ error: "bootstrap_not_allowed" });
  }

  try {
    const decodedToken = await getFirebaseAdminAuth().verifyIdToken(idToken);
    if (decodedToken.uid !== expectedUid) {
      return res.status(403).json({ error: "bootstrap_not_allowed" });
    }

    const db = getFirebaseAdminFirestore();
    const adminRef = db.collection("admins").doc(decodedToken.uid);
    const bootstrapRef = db.collection("system").doc("adminBootstrap");

    await db.runTransaction(async (transaction) => {
      const [adminSnapshot, bootstrapSnapshot] = await Promise.all([
        transaction.get(adminRef),
        transaction.get(bootstrapRef),
      ]);

      if (adminSnapshot.exists || bootstrapSnapshot.exists) {
        const conflict = new Error("bootstrap_already_used");
        conflict.code = "bootstrap_already_used";
        throw conflict;
      }

      transaction.create(adminRef, {
        uid: decodedToken.uid,
        email: decodedToken.email ?? null,
        role: "owner",
        status: "active",
        createdAt: FieldValue.serverTimestamp(),
        createdBy: "one_time_owner_bootstrap",
      });

      transaction.create(bootstrapRef, {
        completed: true,
        ownerUid: decodedToken.uid,
        completedAt: FieldValue.serverTimestamp(),
      });
    });

    return res.status(200).json({
      success: true,
      authorization: "owner",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "bootstrap_already_used") {
      return res.status(409).json({ error: "bootstrap_already_used" });
    }

    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : error instanceof Error
          ? error.message
          : "";
    console.error("Owner bootstrap failed", code || "unknown_error");
    return res.status(503).json({ error: "owner_bootstrap_unavailable" });
  }
}
