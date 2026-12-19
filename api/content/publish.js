import { FieldValue } from "firebase-admin/firestore";
import { requireOwner } from "../../server/owner-auth.js";
import { getFirebaseAdminFirestore } from "../../server/firebase-admin.js";

const PROJECTS = Object.freeze({
  A1: { repository: "spektrum-deutsch-a1", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/spektrum-redesign.css" } },
  A2: { repository: "spektrum-deutsch-a2", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/spektrum-redesign.css" } },
  B1: { repository: "deutsch-spektrum-b1", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/b1-theme.css" } },
});
const API_BASE = "https://api.github.com";
const BRANCH = "website-url";

function fail(status, code) {
  const error = new Error(code);
  error.statusCode = status;
  throw error;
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

function validChapterId(value) {
  return typeof value === "string" && /^k(?:[1-9]|1[0-2])$/.test(value);
}

function validateLesson(payload, targetId) {
  return payload && typeof payload === "object" && !Array.isArray(payload) &&
    payload.id === targetId && typeof payload.titleDe === "string" &&
    typeof payload.titleAr === "string" && Array.isArray(payload.rules);
}

function validateQuestions(payload) {
  return Array.isArray(payload) && payload.every((question) =>
    question && typeof question === "object" && !Array.isArray(question) &&
    typeof question.q === "string" && Array.isArray(question.options) &&
    question.options.length > 0 && question.options.every((option) => typeof option === "string") &&
    Number.isInteger(question.correct) && question.correct >= 0 &&
    question.correct < question.options.length &&
    (question.explain === undefined || typeof question.explain === "string")
  );
}

function validateShortcuts(payload) {
  return Array.isArray(payload) && payload.every((item) =>
    item && typeof item === "object" && !Array.isArray(item) &&
    typeof item.title === "string" && typeof item.type === "string" &&
    (item.grammarRuleNum === undefined || item.grammarRuleNum === null ||
      (Number.isInteger(item.grammarRuleNum) && item.grammarRuleNum > 0))
  );
}

function validateShortcutRuleLinks(shortcuts, lessons, targetId) {
  if (targetId === "general") {
    return shortcuts.every((item) => item.grammarRuleNum == null);
  }
  if (!Array.isArray(lessons)) return false;
  const lesson = lessons.find((item) => item?.id === targetId);
  if (!lesson || !Array.isArray(lesson.rules)) return false;
  const ruleNumbers = new Set(lesson.rules
    .map((rule) => Number(rule?.num))
    .filter((num) => Number.isInteger(num) && num > 0));
  return shortcuts.every((item) =>
    item.grammarRuleNum == null || ruleNumbers.has(item.grammarRuleNum)
  );
}

async function githubRequest(path, token, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(response.status === 401 || response.status === 403
      ? "github_token_or_permission_error"
      : response.status === 404 ? "github_content_not_found" : "github_write_failed");
    error.statusCode = response.status === 401 || response.status === 403 ? 502 : response.status === 404 ? 404 : 502;
    throw error;
  }
  return result;
}

async function readTargetFile(repository, path, token, type) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const result = await githubRequest(
    `/repos/Mohammed-reda02/${repository}/contents/${encodedPath}?ref=${BRANCH}`,
    token,
  );
  if (result?.type !== "file" || typeof result.sha !== "string" || typeof result.content !== "string") {
    fail(502, "github_content_unavailable");
  }
  let source;
  try {
    source = Buffer.from(result.content.replace(/\s/g, ""), "base64").toString("utf8");
  } catch {
    fail(502, "github_content_unavailable");
  }
  if (Buffer.byteLength(source, "utf8") > 5_000_000) fail(413, "source_too_large");
  if (type === "design") return { data: source, sha: result.sha };
  let data;
  try {
    if (type === "dictionary") {
      const match = source.match(/^\s*window\.SPEKTRUM_DICTIONARY\s*=\s*([\s\S]*?)\s*;?\s*$/);
      if (!match) fail(502, "source_invalid_dictionary");
      data = JSON.parse(match[1]);
      if (!data || typeof data !== "object" || !Array.isArray(data.chapters)) fail(502, "source_invalid_dictionary");
    } else data = JSON.parse(source);
  } catch { fail(502, "source_invalid_json"); }
  return { data, sha: result.sha };
}

function applyDraft(data, draft) {
  const { contentType, targetId, payload } = draft;
  if (contentType === "design") {
    if (targetId !== "theme" || typeof data !== "string" || !payload || typeof payload !== "object" || Array.isArray(payload)) fail(400, "invalid_design_payload");
    const colorTokens = payload.tokens && typeof payload.tokens === "object" && !Array.isArray(payload.tokens) ? Object.entries(payload.tokens) : [];
    const typography = payload.typography && typeof payload.typography === "object" && !Array.isArray(payload.typography) && Object.keys(payload.typography).length ? payload.typography : null;
    if (!colorTokens.length && !typography) fail(400, "invalid_design_payload");
    if (colorTokens.some(([name, value]) => typeof name !== "string" || !/^--[a-zA-Z0-9_-]+$/.test(name) || typeof value !== "string" || !/^#[0-9a-f]{3,4}([0-9a-f]{3,4})?$/i.test(value))) fail(400, "invalid_design_payload");
    const blocks = [...data.matchAll(/:root\s*\{([^}]*)\}/g)];
    const block = blocks.find((match) => match[1].includes("--site-bg") && match[1].includes("--dark-site-bg"));
    if (!block) fail(502, "invalid_design_source");
    let body = block[1];
    for (const [name, value] of colorTokens) {
      const declaration = new RegExp("(" + name + "\\s*:\\s*)[^;]+;");
      if (!declaration.test(body)) fail(400, "unsupported_design_token");
      body = body.replace(declaration, "$1" + value + ";");
    }
    if (typography) {
      const allowedFonts = new Set(["Inter", "Cairo", "Arial"]);
      const allowedKeys = new Set(["ui", "arabic", "german", "scale"]);
      if (Object.keys(typography).some((key) => !allowedKeys.has(key))) fail(400, "invalid_design_typography");
      for (const key of ["ui", "arabic", "german"]) {
        if (typography[key] !== undefined && !allowedFonts.has(typography[key])) fail(400, "invalid_design_typography");
      }
      if (typography.scale !== undefined && (typeof typography.scale !== "number" || !Number.isFinite(typography.scale) || typography.scale < 0.85 || typography.scale > 1.2)) fail(400, "invalid_design_typography");
      const values = {
        "--sp-font-ui": typography.ui,
        "--sp-font-arabic": typography.arabic,
        "--sp-font-german": typography.german,
        "--sp-font-scale": typography.scale === undefined ? undefined : String(typography.scale),
      };
      for (const [name, value] of Object.entries(values)) {
        if (value === undefined) continue;
        const declaration = new RegExp("(" + name + "\\s*:\\s*)[^;]+;");
        if (declaration.test(body)) body = body.replace(declaration, "$1" + value + ";");
        else body += "\n  " + name + ": " + value + ";";
      }
    }
    const openBrace = data.indexOf("{", block.index);
    const closeBrace = data.indexOf("}", openBrace);
    let updated = data.slice(0, openBrace + 1) + body + data.slice(closeBrace);
    if (typography) {
      const marker = "/* Admin Center Typography Controls */";
      const rules = marker + "\nhtml { font-size: calc(16px * var(--sp-font-scale, 1)); }\nbody { font-family: var(--sp-font-ui, Inter), sans-serif; }\n.de-text, .struktur-highlight { font-family: var(--sp-font-german, Inter), sans-serif; }\n.ar-text { font-family: var(--sp-font-arabic, Cairo), sans-serif; }";
      const markerIndex = updated.indexOf(marker);
      updated = markerIndex >= 0 ? updated.slice(0, markerIndex) + rules + "\n" : updated + "\n\n" + rules + "\n";
    }
    return updated;
  }
  if (contentType === "dictionary") {
    if (!data || typeof data !== "object" || !Array.isArray(data.chapters)) fail(502, "source_invalid_dictionary");
    const index = data.chapters.findIndex((chapter) => chapter?.id === targetId);
    if (index < 0) fail(404, "target_content_not_found");
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || !Array.isArray(payload.words) ||
        !payload.words.every((word) => word && typeof word === "object" && !Array.isArray(word) && typeof word.word === "string" && Array.isArray(word.meanings) && word.meanings.every((meaning) => meaning && typeof meaning === "object" && typeof meaning.de === "string" && typeof meaning.ar === "string"))) {
      fail(400, "invalid_dictionary_payload");
    }
    data.chapters[index] = { ...data.chapters[index], ...payload, id: targetId };
    return data;
  }
  if (contentType === "lessons") {
    if (!Array.isArray(data)) fail(502, "source_invalid_lessons");
    const index = data.findIndex((item) => item?.id === targetId);
    if (index < 0) fail(404, "target_content_not_found");
    if (!validateLesson(payload, targetId)) fail(400, "invalid_lesson_payload");
    data[index] = payload;
    return data;
  }

  if (!data || typeof data !== "object" || Array.isArray(data) ||
      !Object.prototype.hasOwnProperty.call(data, targetId) || !Array.isArray(data[targetId])) {
    fail(404, "target_content_not_found");
  }
  if (contentType === "quizzes") {
    if (!validateQuestions(payload)) fail(400, "invalid_quiz_payload");
  } else if (contentType === "shortcuts") {
    if (!validateShortcuts(payload)) fail(400, "invalid_shortcuts_payload");
  } else {
    fail(400, "invalid_content_type");
  }
  data[targetId] = payload;
  return data;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  let owner;
  try { owner = await requireOwner(req); }
  catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    return res.status(status).json({ error: status >= 500 ? "authorization_unavailable" : error.message });
  }

  const token = process.env.GITHUB_TOKEN;
  if (!token) return res.status(503).json({ error: "github_token_not_configured" });

  const id = typeof req.body?.id === "string" ? req.body.id.trim() : "";
  const expectedSourceSha = typeof req.body?.expectedSourceSha === "string" ? req.body.expectedSourceSha.trim() : "";
  if (!/^[a-f0-9]{40}$/i.test(expectedSourceSha)) return res.status(400).json({ error: "missing_preview_revision" });
  if (!id || id.length > 128 || id.includes("/")) return res.status(400).json({ error: "invalid_draft_id" });

  const db = getFirebaseAdminFirestore();
  const draftRef = db.collection("contentDrafts").doc(id);
  let draft;
  let githubCommitSha = null;
  try {
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(draftRef);
      if (!snapshot.exists) fail(404, "draft_not_found");
      const data = snapshot.data();
      if (data?.status !== "draft") fail(409, "draft_not_editable");
      draft = { ...data, id: snapshot.id, targetId: data.targetId ?? "k1" };
      transaction.update(draftRef, { status: "publishing", updatedAt: FieldValue.serverTimestamp() });
    });

    const project = PROJECTS[draft.project];
    if (!project) fail(400, "invalid_project");
    const targetId = draft.targetId;
    if (
      (draft.contentType === "lessons" || draft.contentType === "quizzes" || draft.contentType === "dictionary") && !validChapterId(targetId) ||
      draft.contentType === "design" && targetId !== "theme" ||
      draft.contentType === "shortcuts" && !(targetId === "general" || validChapterId(targetId))
    ) fail(400, "invalid_target_id");

    const path = project.paths[draft.contentType];
    if (!path) fail(400, "invalid_content_type");
    const current = await readTargetFile(project.repository, path, token, draft.contentType);
    if (current.sha !== expectedSourceSha) fail(409, "source_changed_since_preview");
    if (draft.contentType === "shortcuts") {
      const lessonSource = await readTargetFile(project.repository, project.paths.lessons, token);
      if (!validateShortcutRuleLinks(draft.payload, lessonSource.data, targetId)) {
        fail(400, "invalid_shortcut_grammar_link");
      }
    }
    const updated = applyDraft(current.data, { ...draft, targetId });
    const outputText = draft.contentType === "design"
      ? updated
      : draft.contentType === "dictionary"
        ? `window.SPEKTRUM_DICTIONARY = ${JSON.stringify(updated, null, 2)};\n`
        : `${JSON.stringify(updated, null, 2)}\n`;
    const content = Buffer.from(outputText, "utf8").toString("base64");
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const commit = await githubRequest(
      `/repos/Mohammed-reda02/${project.repository}/contents/${encodedPath}`,
      token,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Update ${draft.contentType} ${targetId} from admin center`,
          content,
          sha: current.sha,
          branch: BRANCH,
        }),
      },
    );

    githubCommitSha = commit?.commit?.sha ?? "committed";
    await draftRef.update({
      status: "published",
      publishedCommit: commit?.commit?.sha ?? null,
      publishedAt: FieldValue.serverTimestamp(),
      updatedBy: owner.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await recordActivity(db, {
      action: "content_published",
      actorUid: owner.uid,
      project: draft.project,
      contentType: draft.contentType,
      targetId,
      title: draft.title ?? "",
      commitSha: commit?.commit?.sha ?? null,
    });
    return res.status(200).json({
      success: true,
      status: "published",
      commitSha: commit?.commit?.sha ?? null,
      branch: BRANCH,
      repository: `Mohammed-reda02/${project.repository}`,
      path,
      targetId,
    });
  } catch (error) {
    try {
      const snapshot = await draftRef.get();
      if (!githubCommitSha && snapshot.exists && snapshot.data()?.status === "publishing") {
        await draftRef.update({ status: "draft", updatedAt: FieldValue.serverTimestamp() });
      }
    } catch (resetError) {
      console.error("Failed to reset publishing draft", resetError?.message ?? "unknown_error");
    }
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    const code = error instanceof Error ? error.message : "publish_failed";
    if (status >= 500) console.error("Content publish failed", code);
    return res.status(status).json({ error: code });
  }
}
