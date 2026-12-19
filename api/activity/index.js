import { requireOwner } from "../../server/owner-auth.js";
import { getFirebaseAdminFirestore } from "../../server/firebase-admin.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  try {
    await requireOwner(req);
    const requestedLimit = Number.parseInt(String(req.query?.limit ?? "50"), 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;
    const snapshot = await getFirebaseAdminFirestore()
      .collection("contentActivity")
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();

    const events = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        action: data.action ?? "unknown",
        project: data.project ?? null,
        contentType: data.contentType ?? null,
        targetId: data.targetId ?? null,
        title: data.title ?? "",
        actorUid: data.actorUid ?? null,
        createdAt: data.createdAt?.toDate?.().toISOString?.() ?? null,
      };
    });

    return res.status(200).json({ events });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    if (status >= 500) console.error("Activity read failed", error?.message ?? "unknown_error");
    return res.status(status).json({
      error: status >= 500 ? "activity_service_unavailable" : error.message,
    });
  }
}
