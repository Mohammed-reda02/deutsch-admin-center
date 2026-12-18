import {
  getFirebaseAdminAuth,
  getFirebaseAdminFirestore,
} from "./firebase-admin.js";

export async function requireOwner(req) {
  const authorization = req.headers.authorization;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) {
    const error = new Error("missing_bearer_token");
    error.statusCode = 401;
    throw error;
  }

  const token = authorization.slice(7).trim();
  if (!token || token.length > 8192) {
    const error = new Error("invalid_bearer_token");
    error.statusCode = 401;
    throw error;
  }

  let decoded;
  try {
    decoded = await getFirebaseAdminAuth().verifyIdToken(token);
  } catch {
    const error = new Error("invalid_or_expired_id_token");
    error.statusCode = 401;
    throw error;
  }

  const snapshot = await getFirebaseAdminFirestore()
    .collection("admins")
    .doc(decoded.uid)
    .get();

  const admin = snapshot.data();
  if (!snapshot.exists || admin?.role !== "owner" || admin?.status !== "active") {
    const error = new Error("owner_access_required");
    error.statusCode = 403;
    throw error;
  }

  return { uid: decoded.uid, email: decoded.email ?? null };
}
