import { requireOwner } from "../../server/owner-auth.js";

const PROJECTS = Object.freeze({
  A1: { repository: "spektrum-deutsch-a1", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/spektrum-redesign.css" } },
  A2: { repository: "spektrum-deutsch-a2", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/spektrum-redesign.css" } },
  B1: { repository: "deutsch-spektrum-b1", branch: "website-url", paths: { lessons: "data/book/Kapitel.json", quizzes: "data/quiz/Fragen.json", shortcuts: "data/shortcuts/shortcuts.json", dictionary: "assets/dictionary-data.js", design: "assets/b1-theme.css" } },
});

async function fetchSource(repository, branch, path, type) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = "https://api.github.com/repos/Mohammed-reda02/" + repository + "/contents/" + encodedPath + "?ref=" + encodeURIComponent(branch);
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("source_unavailable");
  const result = await response.json();
  if (result?.type !== "file" || typeof result.sha !== "string" || typeof result.content !== "string") {
    throw new Error("source_unavailable");
  }
  const text = Buffer.from(result.content.replace(/\\s/g, ""), "base64").toString("utf8");
  if (text.length > 5000000) throw new Error("source_too_large");
  if (type === "design") return { data: text, sha: result.sha };
  try {
    let data;
    if (type === "dictionary") {
      const match = text.match(/^\\s*window\\.SPEKTRUM_DICTIONARY\\s*=\\s*([\\s\\S]*?)\\s*;?\\s*$/);
      if (!match) throw new Error("source_invalid_dictionary");
      data = JSON.parse(match[1]);
    } else data = JSON.parse(text);
    return { data, sha: result.sha };
  } catch { throw new Error("source_invalid_json"); }
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "method_not_allowed" }); }
  try {
    await requireOwner(req);
    const projectId = typeof req.query?.project === "string" ? req.query.project.toUpperCase() : "";
    const type = typeof req.query?.type === "string" ? req.query.type : "";
    const id = typeof req.query?.id === "string" ? req.query.id : "";
    const project = PROJECTS[projectId];
    if (!project) return res.status(400).json({ error: "invalid_project" });
    if (!["lessons", "quizzes", "shortcuts", "dictionary", "design"].includes(type)) return res.status(400).json({ error: "invalid_content_type" });
    if (!id || id.length > 80 || !/^[a-zA-Z0-9_-]+$/.test(id)) return res.status(400).json({ error: "invalid_content_id" });
    const source = await fetchSource(project.repository, project.branch, project.paths[type], type);
    const data = source.data;
    let item = null;
    if (type === "design") {
      if (id !== "theme" || typeof data !== "string") throw new Error("invalid_design_source");
      const blocks = [...data.matchAll(/:root\s*\{([^}]*)\}/g)];
      const block = blocks.find((match) => match[1].includes("--site-bg") && match[1].includes("--dark-site-bg"));
      if (!block) throw new Error("invalid_design_source");
      const tokens = Object.fromEntries([...block[1].matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
      const typography = {
        ui: tokens["--sp-font-ui"] || "Inter",
        arabic: tokens["--sp-font-arabic"] || "Cairo",
        german: tokens["--sp-font-german"] || "Inter",
        scale: Number(tokens["--sp-font-scale"] || 1),
      };
      item = { tokens, typography, themeFile: project.paths.design };
    } else if (type === "dictionary") {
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
    return res.status(200).json({ project: projectId, type, id, repository: "Mohammed-reda02/" + project.repository, branch: project.branch, sourceSha: source.sha, item });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    const code = error instanceof Error ? error.message : "content_read_failed";
    if (status >= 500) console.error("Admin content detail read failed", code);
    return res.status(status).json({ error: status >= 500 ? "content_source_unavailable" : code });
  }
}