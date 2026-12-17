import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
} from "../../server/firebase-admin.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  const authorization = req.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({ error: "missing_bearer_token" });
  }

  const idToken = authorization.slice("Bearer ".length).trim();
  if (!idToken || idToken.length > 8192) {
    return res.status(401).json({ error: "invalid_bearer_token" });
  }

  try {
    const decodedToken = await getFirebaseAdminAuth().verifyIdToken(idToken);
    const db = getFirebaseAdminFirestore();
    const adminRef = db.collection("admins").doc(decodedToken.uid);
    const bootstrapRef = db.collection("system").doc("adminBootstrap");
    const [adminSnapshot, bootstrapSnapshot] = await Promise.all([
      adminRef.get(),
      bootstrapRef.get(),
    ]);

    let authorizationState = "denied";
    if (
      adminSnapshot.exists &&
      adminSnapshot.data()?.role === "owner" &&
      adminSnapshot.data()?.status === "active"
    ) {
      authorizationState = "owner";
    } else if (
      !bootstrapSnapshot.exists &&
      !adminSnapshot.exists &&
      process.env.OWNER_BOOTSTRAP_UID &&
      decodedToken.uid === process.env.OWNER_BOOTSTRAP_UID
    ) {
      authorizationState = "bootstrap_required";
    }

    return res.status(200).json({
      authenticated: true,
      authorization: authorizationState,
      identity: {
        uid: decodedToken.uid,
        email: decodedToken.email ?? null,
        emailVerified: decodedToken.email_verified === true,
      },
    });
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : error instanceof Error
          ? error.message
          : "";

    if (
      code === "auth/argument-error" ||
      code === "auth/invalid-id-token" ||
      code === "auth/id-token-expired"
    ) {
      return res.status(401).json({ error: "invalid_or_expired_id_token" });
    }

    console.error("Firebase identity or authorization check unavailable", code || "unknown_error");
    return res.status(503).json({ error: "identity_verification_unavailable" });
  }
}
