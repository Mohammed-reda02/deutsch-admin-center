import { requireOwner } from "../../server/owner-auth.js";

const PROJECTS = Object.freeze({
  A1: {
    repository: "spektrum-deutsch-a1",
    branch: "website-url",
    paths: {
      lessons: "data/book/Kapitel.json",
      quizzes: "data/quiz/Fragen.json",
      shortcuts: "data/shortcuts/shortcuts.json",
      dictionary: "assets/dictionary-data.js",
    },
  },
  A2: {
    repository: "spektrum-deutsch-a2",
    branch: "website-url",
    paths: {
      lessons: "data/book/Kapitel.json",
      quizzes: "data/quiz/Fragen.json",
      shortcuts: "data/shortcuts/shortcuts.json",
      dictionary: "assets/dictionary-data.js",
    },
  },
  B1: {
    repository: "deutsch-spektrum-b1",
    branch: "website-url",
    paths: {
      lessons: "data/book/Kapitel.json",
      quizzes: "data/quiz/Fragen.json",
      shortcuts: "data/shortcuts/shortcuts.json",
      dictionary: "assets/dictionary-data.js",
    },
  },
});

function summarize(type, data) {
  if (type === "dictionary") {
    if (!data || typeof data !== "object" || !Array.isArray(data.chapters)) throw new Error("invalid_dictionary_schema");
    const chapters = data.chapters.map((chapter) => {
      if (!chapter || typeof chapter.id !== "string" || !Array.isArray(chapter.words)) throw new Error("invalid_dictionary_schema");
      return { id: chapter.id, title: String(chapter.title ?? chapter.code ?? chapter.id), count: chapter.words.length };
    });
    return { level: String(data.level ?? ""), count: chapters.reduce((total, chapter) => total + chapter.count, 0), chapters };
  }
  if (type === "lessons") {
    if (!Array.isArray(data)) throw new Error("invalid_lessons_schema");
    return {
      count: data.length,
      items: data.map((lesson, index) => ({
        id: String(lesson?.id ?? lesson?.code ?? `lesson-${index + 1}`),
        title: String(lesson?.titleDe ?? lesson?.title ?? `Lesson ${index + 1}`),
        titleAr: typeof lesson?.titleAr === "string" ? lesson.titleAr : null,
      })),
    };
  }

  if (type === "quizzes") {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("invalid_quizzes_schema");
    }
    const chapters = Object.entries(data).map(([chapter, questions]) => {
      if (!Array.isArray(questions)) throw new Error("invalid_quizzes_schema");
      return { chapter, count: questions.length };
    });
    return {
      count: chapters.reduce((total, chapter) => total + chapter.count, 0),
      chapters,
    };
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("invalid_shortcuts_schema");
  }
  const groups = Object.entries(data).map(([group, items]) => {
    if (!Array.isArray(items)) throw new Error("invalid_shortcuts_schema");
    return { group, count: items.length };
  });
  return {
    count: groups.reduce((total, group) => total + group.count, 0),
    groups,
  };
}

async function fetchJson(repository, branch, path, type) {
  const url = `https://raw.githubusercontent.com/Mohammed-reda02/${repository}/${branch}/${path}?t=${Date.now()}`;
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("source_unavailable");
  const text = await response.text();
  if (text.length > 5_000_000) throw new Error("source_too_large");
  try {
    if (type === "dictionary") {
      const match = text.match(/^\s*window\.SPEKTRUM_DICTIONARY\s*=\s*([\s\S]*?)\s*;?\s*$/);
      if (!match) throw new Error("source_invalid_dictionary");
      return JSON.parse(match[1]);
    }
    return JSON.parse(text);
  } catch {
    throw new Error("source_invalid_json");
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "method_not_allowed" });
  }

  try {
    const owner = await requireOwner(req);
    const projectId = typeof req.query?.project === "string" ? req.query.project.toUpperCase() : "";
    const project = PROJECTS[projectId];
    if (!project) return res.status(400).json({ error: "invalid_project" });

    const types = ["lessons", "quizzes", "shortcuts", "dictionary"];
    const entries = await Promise.all(types.map(async (type) => {
      const data = await fetchJson(project.repository, project.branch, project.paths[type], type);
      return [type, summarize(type, data)];
    }));

    return res.status(200).json({
      project: projectId,
      repository: `Mohammed-reda02/${project.repository}`,
      branch: project.branch,
      source: "github",
      fetchedAt: new Date().toISOString(),
      requestedBy: owner.uid,
      content: Object.fromEntries(entries),
    });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    const code = error instanceof Error ? error.message : "content_read_failed";
    if (status >= 500) console.error("Admin content read failed", code);
    return res.status(status).json({
      error: status >= 500 ? "content_source_unavailable" : code,
    });
  }
}
