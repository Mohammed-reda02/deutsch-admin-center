import { FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import { requireOwner } from "../../server/owner-auth.js";
import { getFirebaseAdminFirestore } from "../../server/firebase-admin.js";

const PROJECTS = new Set(["A1", "A2", "B1"]);
const CONTENT_TYPES = new Set(["lessons", "quizzes", "shortcuts", "dictionary", "design"]);
const MAX_PAYLOAD_BYTES = 1_000_000;
const MAX_LIST_LIMIT = 50;

function sendError(res, status, error) {
  return res.status(status).json({ error });
}

function normalizeText(value, maxLength) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) return null;
  return normalized;
}

function validatePayload(payload) {
  if (!payload || typeof payload !== "object") return false;
  if (!Array.isArray(payload) && Object.getPrototypeOf(payload) !== Object.prototype) {
    return false;
  }

  try {
    const serialized = JSON.stringify(payload);
    return typeof serialized === "string" &&
      Buffer.byteLength(serialized, "utf8") <= MAX_PAYLOAD_BYTES;
  } catch {
    return false;
  }
}

function serializeDraft(snapshot) {
  const data = snapshot.data();
  const iso = (value) =>
    value && typeof value.toDate === "function"
      ? value.toDate().toISOString()
      : null;

  return {
    id: snapshot.id,
    project: data.project,
    contentType: data.contentType,
    targetId: data.targetId ?? "k1",
    title: data.title,
    reason: data.reason ?? "",
    payload: data.payload,
    status: data.status,
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
  };
}

function isPlainBody(body) {
  return body !== null && typeof body === "object" && !Array.isArray(body);
}

async function recordActivity(db, entry) {
  try {
    await db.collection("contentActivity").add({
      ...entry,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    console.error("Activity write failed", error?.message ?? "unknown_error");
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST, PATCH, DELETE");
    return sendError(res, 405, "method_not_allowed");
  }

  let owner;
  try {
    owner = await requireOwner(req);
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    if (status >= 500) {
      console.error("Draft authorization unavailable", error?.message ?? "unknown_error");
    }
    return sendError(
      res,
      status,
      status >= 500 ? "authorization_unavailable" : error.message,
    );
  }

  try {
    const db = getFirebaseAdminFirestore();
    const drafts = db.collection("contentDrafts");

    if (req.method === "GET") {
      const id = typeof req.query?.id === "string" ? req.query.id.trim() : "";

      if (id) {
        if (id.length > 128 || id.includes("/")) {
          return sendError(res, 400, "invalid_draft_id");
        }
        const snapshot = await drafts.doc(id).get();
        if (!snapshot.exists) return sendError(res, 404, "draft_not_found");
        return res.status(200).json({ draft: serializeDraft(snapshot) });
      }

      const requestedLimit = Number.parseInt(String(req.query?.limit ?? "30"), 10);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), MAX_LIST_LIMIT)
        : 30;
      const cursor = typeof req.query?.cursor === "string" ? req.query.cursor.trim() : "";
      let query = drafts
        .orderBy("updatedAt", "desc")
        .orderBy(FieldPath.documentId(), "desc");
      if (cursor) {
        let cursorData;
        try {
          cursorData = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
        } catch {
          return sendError(res, 400, "invalid_cursor");
        }
        if (
          !cursorData ||
          !Number.isSafeInteger(cursorData.timestamp) ||
          typeof cursorData.id !== "string" ||
          !cursorData.id ||
          cursorData.id.length > 128 ||
          cursorData.id.includes("/")
        ) return sendError(res, 400, "invalid_cursor");
        query = query.startAfter(Timestamp.fromMillis(cursorData.timestamp), cursorData.id);
      }
      const snapshot = await query.limit(limit + 1).get();
      const hasMore = snapshot.docs.length > limit;
      const pageDocs = hasMore ? snapshot.docs.slice(0, limit) : snapshot.docs;
      const lastDoc = pageDocs[pageDocs.length - 1];
      const nextCursor = hasMore && lastDoc
        ? Buffer.from(JSON.stringify({
            timestamp: lastDoc.data().updatedAt.toMillis(),
            id: lastDoc.id,
          }), "utf8").toString("base64url")
        : null;

      return res.status(200).json({
        drafts: pageDocs.map(serializeDraft),
        count: pageDocs.length,
        hasMore,
        nextCursor,
      });
    }

    if (req.method === "DELETE") {
      const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
      if (!id || id.length > 128 || id.includes("/")) {
        return sendError(res, 400, "invalid_draft_id");
      }

      const draftRef = drafts.doc(id);
      let deletedDraft = null;
      const deleted = await db.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(draftRef);
        if (!snapshot.exists) return "not_found";
        const data = snapshot.data();
        if (data?.status !== "draft") return "not_deletable";
        deletedDraft = data;
        transaction.delete(draftRef);
        return "deleted";
      });

      if (deleted === "not_found") return sendError(res, 404, "draft_not_found");
      if (deleted === "not_deletable") return sendError(res, 409, "draft_not_deletable");
      await recordActivity(db, {
        action: "draft_deleted", actorUid: owner.uid,
        project: deletedDraft?.project, contentType: deletedDraft?.contentType,
        targetId: deletedDraft?.targetId ?? "k1", title: deletedDraft?.title ?? id,
      });
      return res.status(200).json({ success: true, id });
    }

    if (!isPlainBody(req.body)) {
      return sendError(res, 400, "invalid_request_body");
    }

    if (req.method === "POST") {
      const allowedKeys = new Set(["project", "contentType", "targetId", "title", "reason", "payload"]);
      if (Object.keys(req.body).some((key) => !allowedKeys.has(key))) {
        return sendError(res, 400, "unsupported_draft_field");
      }

      const project = typeof req.body.project === "string"
        ? req.body.project.toUpperCase()
        : "";
      const contentType = req.body.contentType;
      const targetId = typeof req.body.targetId === "string" ? req.body.targetId.trim() : "";
      const validChapter = /^k(?:[1-9]|1[0-2])$/.test(targetId);
      const validTarget = contentType === "shortcuts" ? targetId === "general" || validChapter : contentType === "design" ? targetId === "theme" : validChapter;
      const title = normalizeText(req.body.title, 160);
      const reason = req.body.reason === undefined
        ? ""
        : typeof req.body.reason === "string" && req.body.reason.length <= 1000
          ? req.body.reason.trim()
          : null;

      if (!PROJECTS.has(project)) return sendError(res, 400, "invalid_project");
      if (!CONTENT_TYPES.has(contentType)) return sendError(res, 400, "invalid_content_type");
      if (!validTarget) return sendError(res, 400, "invalid_target_id");
      if (!title) return sendError(res, 400, "invalid_title");
      if (reason === null) return sendError(res, 400, "invalid_reason");
      if (!validatePayload(req.body.payload)) {
        return sendError(res, 400, "invalid_or_oversized_payload");
      }

      const draftRef = drafts.doc();
      await draftRef.create({
        project,
        contentType,
        targetId,
        title,
        reason,
        payload: req.body.payload,
        status: "draft",
        createdBy: owner.uid,
        updatedBy: owner.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const saved = await draftRef.get();
      await recordActivity(db, {
        action: "draft_created", actorUid: owner.uid, project, contentType, targetId, title,
      });
      return res.status(201).json({ draft: serializeDraft(saved) });
    }

    const allowedKeys = new Set(["id", "targetId", "title", "reason", "payload"]);
    if (Object.keys(req.body).some((key) => !allowedKeys.has(key))) {
      return sendError(res, 400, "unsupported_draft_field");
    }

    const id = typeof req.body.id === "string" ? req.body.id.trim() : "";
    if (!id || id.length > 128 || id.includes("/")) {
      return sendError(res, 400, "invalid_draft_id");
    }

    const draftRef = drafts.doc(id);
    const saved = await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(draftRef);
      if (!existing.exists) {
        const error = new Error("draft_not_found");
        error.statusCode = 404;
        throw error;
      }
      const current = existing.data();
      if (current?.status !== "draft") {
        const error = new Error("draft_not_editable");
        error.statusCode = 409;
        throw error;
      }

      const updates = {};
      if (Object.hasOwn(req.body, "targetId")) {
        const targetId = typeof req.body.targetId === "string" ? req.body.targetId.trim() : "";
        const validChapter = /^k(?:[1-9]|1[0-2])$/.test(targetId);
        const validTarget = current.contentType === "shortcuts" ? targetId === "general" || validChapter : current.contentType === "design" ? targetId === "theme" : validChapter;
        if (!validTarget) { const error = new Error("invalid_target_id"); error.statusCode = 400; throw error; }
        updates.targetId = targetId;
      }
      if (Object.hasOwn(req.body, "title")) {
        const title = normalizeText(req.body.title, 160);
        if (!title) { const error = new Error("invalid_title"); error.statusCode = 400; throw error; }
        updates.title = title;
      }
      if (Object.hasOwn(req.body, "reason")) {
        if (typeof req.body.reason !== "string" || req.body.reason.length > 1000) {
          const error = new Error("invalid_reason"); error.statusCode = 400; throw error;
        }
        updates.reason = req.body.reason.trim();
      }
      if (Object.hasOwn(req.body, "payload")) {
        if (!validatePayload(req.body.payload)) {
          const error = new Error("invalid_or_oversized_payload"); error.statusCode = 400; throw error;
        }
        updates.payload = req.body.payload;
      }
      if (Object.keys(updates).length === 0) {
        const error = new Error("no_editable_fields"); error.statusCode = 400; throw error;
      }

      transaction.update(draftRef, {
        ...updates,
        updatedBy: owner.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ...current, ...updates, id: existing.id };
    });

    const fresh = await draftRef.get();
    await recordActivity(db, {
      action: "draft_updated", actorUid: owner.uid,
      project: fresh.data()?.project, contentType: fresh.data()?.contentType,
      targetId: fresh.data()?.targetId ?? "k1", title: fresh.data()?.title ?? id,
    });
    return res.status(200).json({ draft: serializeDraft(fresh) });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    const code = status >= 500 ? "draft_service_unavailable" : error.message;
    if (status >= 500) console.error("Content draft operation failed", error?.message ?? "unknown_error");
    return sendError(res, status, code);
  }
}
