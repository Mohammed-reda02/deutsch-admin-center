import { requireOwner } from "../../server/owner-auth.js";

const PROJECTS = Object.freeze({
  A1: { repository: "spektrum-deutsch-a1", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js" } },
  A2: { repository: "spektrum-deutsch-a2", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js" } },
  B1: { repository: "deutsch-spektrum-b1", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js" } },
});

async function fetchJson(repository, branch, path, type) {
  const url = \`https://raw.githubusercontent.com/Mohammed-reda02/\${repository}/\${branch}/\${path}?t=\${Date.now()}\`;
  const response = await fetch(url, { cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("source_unavailable");
  const text = await response.text();
  if (text.length > 5_000_000) throw new Error("source_too_large");
  try {
    if (type === "dictionary") {
      if (!data || typeof data !== "object" || !Array.isArray(data.chapters)) throw new Error("invalid_dictionary_schema");
      item = data.chapters.find((chapter) => chapter?.id === id) ?? null;
    } else if (type === "lessons") {
      if (!Array.isArray(data)) throw new Error("invalid_lessons_schema");
      item = data.find((lesson) => String(lesson?.id ?? lesson?.code ?? "") === id) ?? null;
    } else {
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid_content_schema");
      item = Object.prototype.hasOwnProperty.call(data, id) ? data[id] : null;
      if (item !== null && !Array.isArray(item)) throw new Error("invalid_content_schema");
    }
    if (item === null) return res.status(404).json({ error: "content_item_not_found" });
    return res.status(200).json({ project: projectId, type, id, repository: `Mohammed-reda02/${project.repository}`, branch: project.branch, item });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    const code = error instanceof Error ? error.message : "content_read_failed";
    if (status >= 500) console.error("Admin content detail read failed", code);
    return res.status(status).json({ error: status >= 500 ? "content_source_unavailable" : code });
  }
}
