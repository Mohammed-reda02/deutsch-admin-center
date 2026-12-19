import { useEffect, useMemo, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { auth } from "./firebase";

type ServerIdentity = {
  uid: string;
  email: string | null;
  emailVerified: boolean;
};

type ServerVerification =
  | { status: "idle" | "checking" }
  | { status: "verified"; identity: ServerIdentity }
  | { status: "bootstrap_required"; identity: ServerIdentity }
  | { status: "denied"; identity: ServerIdentity }
  | { status: "failed"; message: string };

type ProjectId = "A1" | "A2" | "B1";
type ContentType = "all" | "lessons" | "quizzes" | "shortcuts" | "dictionary" | "design";
type DraftContentType = Exclude<ContentType, "all">;
type ContentItem = { id: string; title: string; type: DraftContentType; project: ProjectId; updated: string };
type DraftRecord = {
  id: string;
  project: ProjectId;
  contentType: DraftContentType;
  targetId: string;
  title: string;
  reason: string;
  payload: Record<string, unknown> | unknown[];
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
};

type Project = {
  id: ProjectId;
  name: string;
  level: string;
  description: string;
  lessons: number;
  quizzes: number;
  shortcuts: number;
  color: string;
  initials: string;
};

const projects: Project[] = [
  { id: "A1", name: "Spektrum Deutsch A1", level: "مستوى مبتدئ", description: "أساسيات اللغة الألمانية وبناء القواعد الأولى.", lessons: 12, quizzes: 8, shortcuts: 34, color: "mint", initials: "A1" },
  { id: "A2", name: "Spektrum Deutsch A2", level: "مستوى ما قبل المتوسط", description: "توسيع المفردات والتراكيب والتواصل اليومي.", lessons: 10, quizzes: 10, shortcuts: 46, color: "violet", initials: "A2" },
  { id: "B1", name: "Deutsch Spektrum B1", level: "مستوى متوسط", description: "تطوير الفهم والتعبير والاستعداد للمستوى B1.", lessons: 12, quizzes: 9, shortcuts: 52, color: "amber", initials: "B1" },
];

const contentLabels: Record<ContentType, string> = {
  all: "كل المحتوى",
  lessons: "الدروس",
  quizzes: "الاختبارات",
  shortcuts: "الشورتكات",
  dictionary: "القاموس",
  design: "التصميم",
};

const designFieldsByProject: Record<ProjectId, { label: string; token: string; group: string }[]> = {
  A1: [
    { label: "اللون الأساسي", token: "--primary-ocean", group: "الوضع الفاتح" },
    { label: "اللون الثانوي", token: "--secondary-sky", group: "الوضع الفاتح" },
    { label: "لون التمييز", token: "--accent-gold", group: "الوضع الفاتح" },
    { label: "خلفية الموقع", token: "--site-bg", group: "الوضع الفاتح" },
    { label: "خلفية البطاقات", token: "--card-bg", group: "الوضع الفاتح" },
    { label: "لون النص", token: "--text-main", group: "الوضع الفاتح" },
    { label: "الحدود", token: "--ui-border", group: "الوضع الفاتح" },
    { label: "اللون الأساسي", token: "--dark-primary-ocean", group: "الوضع الداكن" },
    { label: "خلفية الموقع", token: "--dark-site-bg", group: "الوضع الداكن" },
    { label: "خلفية البطاقات", token: "--dark-card-bg", group: "الوضع الداكن" },
    { label: "لون النص", token: "--dark-text-main", group: "الوضع الداكن" },
    { label: "الحدود", token: "--dark-ui-border", group: "الوضع الداكن" },
  ],
  A2: [
    { label: "اللون الأساسي", token: "--header-bg", group: "الوضع الفاتح" },
    { label: "اللون الثانوي", token: "--sp-secondary", group: "الوضع الفاتح" },
    { label: "لون التمييز", token: "--accent-gold", group: "الوضع الفاتح" },
    { label: "اللون الذهبي", token: "--sp-premium", group: "الوضع الفاتح" },
    { label: "خلفية الموقع", token: "--site-bg", group: "الوضع الفاتح" },
    { label: "خلفية البطاقات", token: "--card-bg", group: "الوضع الفاتح" },
    { label: "لون النص", token: "--text-main", group: "الوضع الفاتح" },
    { label: "الحدود", token: "--ui-border", group: "الوضع الفاتح" },
    { label: "اللون الأساسي", token: "--dark-header-bg", group: "الوضع الداكن" },
    { label: "خلفية الموقع", token: "--dark-site-bg", group: "الوضع الداكن" },
    { label: "خلفية البطاقات", token: "--dark-card-bg", group: "الوضع الداكن" },
    { label: "لون النص", token: "--dark-text-main", group: "الوضع الداكن" },
    { label: "الحدود", token: "--dark-ui-border", group: "الوضع الداكن" },
  ],
  B1: [
    { label: "اللون الأساسي", token: "--primary-ocean", group: "الوضع الفاتح" },
    { label: "اللون الثانوي", token: "--secondary-sky", group: "الوضع الفاتح" },
    { label: "لون التمييز", token: "--tertiary-mint", group: "الوضع الفاتح" },
    { label: "خلفية الموقع", token: "--site-bg", group: "الوضع الفاتح" },
    { label: "خلفية البطاقات", token: "--card-bg", group: "الوضع الفاتح" },
    { label: "لون النص", token: "--text-main", group: "الوضع الفاتح" },
    { label: "الحدود", token: "--border-color", group: "الوضع الفاتح" },
    { label: "اللون الأساسي", token: "--dark-primary-ocean", group: "الوضع الداكن" },
    { label: "خلفية الموقع", token: "--dark-site-bg", group: "الوضع الداكن" },
    { label: "خلفية البطاقات", token: "--dark-card-bg", group: "الوضع الداكن" },
    { label: "لون النص", token: "--dark-text-main", group: "الوضع الداكن" },
    { label: "الحدود", token: "--dark-border-color", group: "الوضع الداكن" },
  ],
};
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  switch (name) {
    case "grid": return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>;
    case "book": return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v13A2.5 2.5 0 0 1 6.5 16H20M8 7h8"/></svg>;
    case "chart": return <svg {...common}><path d="M4 19V5M4 19h17"/><path d="m7 15 4-4 3 2 6-7"/></svg>;
    case "settings": return <svg {...common}><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z" transform="translate(-1 -1) scale(1.08)"/></svg>;
    case "search": return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg>;
    case "chevron": return <svg {...common}><path d="m9 18 6-6-6-6"/></svg>;
    case "arrow": return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6"/></svg>;
    case "plus": return <svg {...common}><path d="M12 5v14M5 12h14"/></svg>;
    case "external": return <svg {...common}><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></svg>;
    case "clock": return <svg {...common}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>;
    case "check": return <svg {...common}><path d="m5 12 4 4L19 6"/></svg>;
    default: return <svg {...common}><circle cx="12" cy="12" r="9"/></svg>;
  }
}

function ContentPreview({ type, detail }: { type: DraftContentType; detail: any }) {
  if (type === "dictionary") return <div className="content-preview">
    <p><strong>{detail?.title || detail?.code || detail?.id}</strong> · {Array.isArray(detail?.words) ? detail.words.length : 0} كلمة</p>
    {Array.isArray(detail?.words) && detail.words.map((entry: any, index: number) => <article key={`${entry.word}-${index}`}>
      <h3 dir="ltr">{entry.word}</h3>
      {Array.isArray(entry.meanings) && entry.meanings.map((meaning: any, i: number) => <p key={i}><span dir="ltr">{meaning.de}</span><br/>{meaning.ar}<br/><small dir="ltr">{meaning.exampleDe}</small>{meaning.exampleAr && <> — {meaning.exampleAr}</>}</p>)}
      {Array.isArray(entry.similarWords) && <p><strong>كلمات مشابهة: </strong>{entry.similarWords.join("، ")}</p>}
    </article>)}
    {Array.isArray(detail?.synonymGroups) && <article><h3>مجموعات المرادفات</h3>{detail.synonymGroups.map((group: any, i: number) => <p key={i}>{(group.words || []).join(" — ")}<br/>{group.meaning}<br/>{group.ar}</p>)}</article>}
  </div>;
  if (type === "lessons") return <div className="content-preview">
    {detail?.introAr && <p>{detail.introAr}</p>}
    {detail?.curriculumTopics && <p><strong>موضوعات الدرس: </strong>{detail.curriculumTopics}</p>}
    {Array.isArray(detail?.rules) && detail.rules.map((rule: any, index: number) => <article key={rule.num ?? index}>
      <h3>{rule.num ? `${rule.num}. ` : ""}{rule.titleAr || rule.titleDe || "قاعدة"}</h3>
      {rule.arExplanation && <p>{rule.arExplanation}</p>}
      {rule.deExplanation && <p dir="ltr">{rule.deExplanation}</p>}
      {rule.table?.headers && Array.isArray(rule.table.rows) && <div className="content-preview-table"><table><thead><tr>{rule.table.headers.map((cell: string, i: number) => <th key={i}>{cell}</th>)}</tr></thead><tbody>{rule.table.rows.map((row: string[], i: number) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>}
      {rule.shortcut && <p><strong>تذكّر: </strong>{rule.shortcut}</p>}
      {Array.isArray(rule.examples) && rule.examples.map((example: any, i: number) => <p key={i}><span dir="ltr">{example.de}</span>{example.ar && <> — {example.ar}</>}</p>)}
    </article>)}
    {Array.isArray(detail?.dialogues) && detail.dialogues.length > 0 && <article><h3>الحوارات</h3>{detail.dialogues.map((dialogue: any, i: number) => <section key={i} style={{ borderTop: "1px solid var(--border, #e5e7eb)", paddingTop: 8, marginTop: 8 }}><h4>{dialogue.title || `حوار ${i + 1}`}</h4>{dialogue.de && <p dir="ltr" style={{ whiteSpace: "pre-wrap" }}>{dialogue.de}</p>}{dialogue.ar && <p style={{ whiteSpace: "pre-wrap" }}>{dialogue.ar}</p>}</section>)}</article>}
    {Array.isArray(detail?.structures) && <article><h3>التعبيرات والتراكيب</h3>{detail.structures.map((entry: any, i: number) => <p key={i}><strong dir="ltr">{entry.de}</strong><br/>{entry.ar}<br/><span dir="ltr">{entry.ex}</span></p>)}</article>}
  </div>;
  if (type === "quizzes") return <div className="content-preview">
    {Array.isArray(detail) && detail.map((question: any, index: number) => <article key={index}>
      <h3>{index + 1}. {question.q}</h3>
      {Array.isArray(question.options) && <ol>{question.options.map((option: string, i: number) => <li key={i}>{option}{question.correct === i ? " ✓" : ""}</li>)}</ol>}
      {question.explain && <p>{question.explain}</p>}
    </article>)}
  </div>;
  return <div className="content-preview">{Array.isArray(detail) && detail.map((entry: any, index: number) => <article key={index}>
    <h3>{entry.title || `عنصر ${index + 1}`}</h3>{entry.body && <p>{entry.body}</p>}{entry.ex && <p dir="ltr">{entry.ex}</p>}
    {Array.isArray(entry.content) && entry.content.map((part: any, i: number) => <div key={i}>{part.value && <p>{part.value}</p>}{part.explanation && <p>{part.explanation}</p>}{Array.isArray(part.rows) && <ul>{part.rows.map((row: any, j: number) => <li key={j}>{Array.isArray(row) ? row.join(" — ") : String(row)}</li>)}</ul>}</div>)}
  </article>)}</div>;
}

const editorFieldLabels: Record<string, string> = {
  id: "المعرّف", code: "الكود", word: "الكلمة الألمانية", meanings: "المعاني", similarWords: "كلمات مشابهة", synonymGroups: "مجموعات المرادفات", meaning: "المعنى", exampleDe: "مثال بالألمانية", exampleAr: "ترجمة المثال", level: "المستوى", chapters: "الفصول", titleDe: "العنوان بالألمانية", titleAr: "العنوان بالعربية", grammarRuleNum: "رقم قاعدة Grammar المرتبطة",
  title: "العنوان", curriculumTopics: "موضوعات الدرس", introAr: "مقدمة الدرس", rules: "قواعد Grammar",
  dialogues: "الحوارات", structures: "التعبيرات والتراكيب", num: "رقم القاعدة", deExplanation: "الشرح بالألمانية",
  arExplanation: "الشرح بالعربية", satzbau: "تركيب الجملة", satzbauDemo: "مثال تركيب الجملة", table: "الجدول",
  headers: "عناوين الأعمدة", rows: "صفوف الجدول", shortcut: "مفتاح التذكّر", examples: "الأمثلة",
  de: "النص بالألمانية", ar: "الترجمة بالعربية", ex: "مثال", q: "السؤال", options: "الاختيارات",
  correct: "رقم الإجابة الصحيحة (يبدأ من صفر)", explain: "تفسير الإجابة", difficulty: "مستوى الصعوبة",
  category: "تصنيف السؤال", type: "النوع", body: "المحتوى", content: "تفاصيل المحتوى", value: "النص",
  items: "العناصر", parts: "الأجزاء", label: "العنوان التوضيحي", explanation: "التوضيح",
};

function JsonValueEditor({ value, onChange, path = "المحتوى", root = false }: { value: any; onChange: (value: any) => void; path?: string; root?: boolean }) {
  const panelStyle = { border: "1px solid var(--border, #dce3e8)", borderRadius: 10, padding: 10, margin: "8px 0", minWidth: 0 } as const;
  const controlStyle = { width: "100%", boxSizing: "border-box" as const, padding: "9px 10px", border: "1px solid var(--border, #dce3e8)", borderRadius: 8, background: "var(--surface, #fff)", color: "inherit", font: "inherit" };
  if (Array.isArray(value)) {
    const template = value.length ? value[0] : null;
    const makeItem = () => {
      if (template !== null) return Array.isArray(template) ? [] : template && typeof template === "object" ? JSON.parse(JSON.stringify(template)) : typeof template === "number" ? 0 : typeof template === "boolean" ? false : typeof template === "string" ? "" : {};
      switch (path) {
        case "rules": return { num: value.length + 1, titleDe: "", titleAr: "", deExplanation: "", arExplanation: "", examples: [] };
        case "examples": return { de: "", ar: "" };
        case "dialogues": return { title: "", de: "", ar: "" };
        case "structures": return { de: "", ar: "", ex: "" };
        case "options": case "headers": return "";
        case "rows": return [];
        case "content": return { type: "text", value: "" };
        default: return {};
      }
    };
    return <details open={root} style={panelStyle}>
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>{editorFieldLabels[path] || path} <small>({value.length} عناصر)</small></summary>
      <div style={{ paddingTop: 8 }}>
        {value.map((item, index) => <div key={index} style={{ borderTop: "1px solid var(--border, #e5e7eb)", paddingTop: 8, marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <strong>{editorFieldLabels[path] || path} · {index + 1}</strong>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button type="button" className="auth-signout-button" disabled={index === 0} aria-label={`نقل العنصر ${index + 1} لأعلى`} onClick={() => onChange(value.map((entry: any, i: number) => i === index - 1 ? value[index] : i === index ? value[index - 1] : entry))}>↑ لأعلى</button>
              <button type="button" className="auth-signout-button" disabled={index === value.length - 1} aria-label={`نقل العنصر ${index + 1} لأسفل`} onClick={() => onChange(value.map((entry: any, i: number) => i === index ? value[index + 1] : i === index + 1 ? value[index] : entry))}>↓ لأسفل</button>
              <button type="button" className="auth-signout-button" onClick={() => onChange(value.filter((_: any, i: number) => i !== index))}>حذف العنصر</button>
            </div>
          </div>
          <JsonValueEditor value={item} path={`عنصر ${index + 1}`} onChange={(next) => onChange(value.map((entry: any, i: number) => i === index ? next : entry))} />
        </div>)}
        <button type="button" className="auth-signout-button" style={{ marginTop: 10 }} onClick={() => onChange([...value, makeItem()])}>+ إضافة عنصر</button>
      </div>
    </details>;
  }
  if (value && typeof value === "object") {
    return <details open={root} style={panelStyle}>
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>{editorFieldLabels[path] || path}</summary>
      <div style={{ paddingTop: 8 }}>
        {Object.entries(value).map(([key, entry]) => <div key={key} style={{ margin: "10px 0" }}>
          <JsonValueEditor value={entry} path={key} onChange={(next) => onChange({ ...value, [key]: next })} />
        </div>)}
        <button type="button" className="auth-signout-button" onClick={() => {
          const key = window.prompt("اسم الحقل الجديد");
          if (key && key.trim() && !Object.prototype.hasOwnProperty.call(value, key.trim())) onChange({ ...value, [key.trim()]: "" });
        }}>+ إضافة حقل</button>
      </div>
    </details>;
  }
  if (typeof value === "boolean") return <label className="draft-field" style={{ display: "flex", alignItems: "center", gap: 10 }}><span>{editorFieldLabels[path] || path}</span><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} /></label>;
  if (typeof value === "number") return <label className="draft-field">{editorFieldLabels[path] || path}<input style={controlStyle} type="number" value={value} onChange={(event) => onChange(event.target.value === "" ? 0 : Number(event.target.value))} /></label>;
  return <label className="draft-field">{editorFieldLabels[path] || path}{typeof value === "string" && (value.length > 100 || value.includes("\n")) ?
    <textarea style={controlStyle} rows={Math.min(8, Math.max(3, value.split("\n").length))} value={value} onChange={(event) => onChange(event.target.value)} /> :
    <input style={controlStyle} value={value ?? ""} onChange={(event) => onChange(event.target.value)} />}</label>;
}

function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [activeProject, setActiveProject] = useState<ProjectId>("A1");
  const [contentType, setContentType] = useState<ContentType>("all");
  const [query, setQuery] = useState("");
  const [activePage, setActivePage] = useState("overview");
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [contentItems, setContentItems] = useState<ContentItem[]>([]);
  const [contentLoading, setContentLoading] = useState(false);
  const [contentError, setContentError] = useState("");
  const [selectedContentDetail, setSelectedContentDetail] = useState<any>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => localStorage.getItem("dca-notifications") !== "off");
  const [compactView, setCompactView] = useState(() => localStorage.getItem("dca-compact") === "on");
  const [designValues, setDesignValues] = useState<Record<string, string>>({});
  const [designOriginal, setDesignOriginal] = useState<Record<string, string>>({});
  const [designTypography, setDesignTypography] = useState({ ui: "Inter", arabic: "Cairo", german: "Inter", scale: 1 });
  const [designTypographyOriginal, setDesignTypographyOriginal] = useState({ ui: "Inter", arabic: "Cairo", german: "Inter", scale: 1 });
  const [designLoading, setDesignLoading] = useState(false);
  const [designSaving, setDesignSaving] = useState(false);
  const [designError, setDesignError] = useState("");
  const [designMessage, setDesignMessage] = useState("");
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftReload, setDraftReload] = useState(0);
  const [draftsError, setDraftsError] = useState("");
  const [draftPageCursor, setDraftPageCursor] = useState<string | null>(null);
  const [draftNextCursor, setDraftNextCursor] = useState<string | null>(null);
  const [draftFilter, setDraftFilter] = useState<ProjectId | "all">("all");
  const [activityEvents, setActivityEvents] = useState<any[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState("");
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [projectSummaries, setProjectSummaries] = useState<Record<ProjectId, { lessons: number; quizzes: number; shortcuts: number }>>({} as any);
  const [draftEditorOpen, setDraftEditorOpen] = useState(false);
  const [draftEditingId, setDraftEditingId] = useState<string | null>(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const [publishingDraftId, setPublishingDraftId] = useState<string | null>(null);
  const [previewDraft, setPreviewDraft] = useState<DraftRecord | null>(null);
  const [previewSourceSha, setPreviewSourceSha] = useState<string | null>(null);
  const [previewCurrent, setPreviewCurrent] = useState<unknown>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [deletingDraftId, setDeletingDraftId] = useState<string | null>(null);
  const [publishError, setPublishError] = useState("");
  const [draftFormError, setDraftFormError] = useState("");
  const [grammarRuleOptions, setGrammarRuleOptions] = useState<Array<{ num: number; title: string }>>([]);
  const [grammarRuleOptionsError, setGrammarRuleOptionsError] = useState("");
  const [draftForm, setDraftForm] = useState({
    project: "A1" as ProjectId,
    contentType: "lessons" as DraftContentType,
    targetId: "k1",
    title: "",
    reason: "",
    payloadText: "{}",
  });

  useEffect(() => {
    if (activePage !== "settings") return;
    const controller = new AbortController();
    setDesignLoading(true);
    setDesignValues({});
    setDesignOriginal({});
    setDesignTypography({ ui: "Inter", arabic: "Cairo", german: "Inter", scale: 1 });
    setDesignTypographyOriginal({ ui: "Inter", arabic: "Cairo", german: "Inter", scale: 1 });
    setDesignError("");
    setDesignMessage("");
    void (async () => {
      try {
        const token = await user.getIdToken();
        const params = new URLSearchParams({ project: activeProject, type: "design", id: "theme" });
        const response = await fetch(`/api/content/detail?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null) as any;
        if (!response.ok || !result?.item?.tokens) throw new Error(result?.error || "تعذر تحميل إعدادات التصميم.");
        if (!controller.signal.aborted) {
          setDesignValues(result.item.tokens);
          setDesignOriginal(result.item.tokens);
          const typography = result.item.typography || { ui: "Inter", arabic: "Cairo", german: "Inter", scale: 1 };
          setDesignTypography(typography);
          setDesignTypographyOriginal(typography);
        }
      } catch (error) {
        if (!controller.signal.aborted) setDesignError(error instanceof Error ? error.message : "تعذر تحميل إعدادات التصميم.");
      } finally {
        if (!controller.signal.aborted) setDesignLoading(false);
      }
    })();
    return () => controller.abort();
  }, [activePage, activeProject, user]);

  useEffect(() => {
    if (activePage !== "drafts") return;
    const controller = new AbortController();
    setDraftsLoading(true);
    setDraftsError("");

    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const params = new URLSearchParams({ limit: "50" });
        if (draftPageCursor) params.set("cursor", draftPageCursor);
        const response = await fetch(`/api/drafts?${params.toString()}`, {
          headers: { Authorization: `Bearer ${idToken}`, Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null) as { drafts?: DraftRecord[]; error?: string; nextCursor?: string | null } | null;
        if (!response.ok || !Array.isArray(result?.drafts)) {
          throw new Error(result?.error || "تعذر تحميل المسودات.");
        }
        if (!controller.signal.aborted) {
          setDrafts((current) => draftPageCursor ? [...current, ...result.drafts!] : result.drafts!);
          setDraftNextCursor(result.nextCursor ?? null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setDraftsError(error instanceof Error ? error.message : "تعذر تحميل المسودات.");
        }
      } finally {
        if (!controller.signal.aborted) setDraftsLoading(false);
      }
    })();

    return () => controller.abort();
  }, [activePage, user, draftReload, draftPageCursor]);

  useEffect(() => {
    if (activePage !== "overview") return;
    const controller = new AbortController();
    void (async () => {
      try {
        const token = await user.getIdToken();
        const results = await Promise.all(projects.map(async (project) => {
          const response = await fetch(`/api/content/summary?project=${project.id}`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          });
          const data = await response.json().catch(() => null) as any;
          if (!response.ok || !data?.content) throw new Error("summary_unavailable");
          return [project.id, {
            lessons: Number(data.content.lessons?.count ?? 0),
            quizzes: Array.isArray(data.content.quizzes?.chapters) ? data.content.quizzes.chapters.length : 0,
            shortcuts: Number(data.content.shortcuts?.count ?? 0),
          }] as const;
        }));
        if (!controller.signal.aborted) setProjectSummaries(Object.fromEntries(results) as Record<ProjectId, { lessons: number; quizzes: number; shortcuts: number }>);
      } catch {
        if (!controller.signal.aborted) setProjectSummaries({} as any);
      }
    })();
    return () => controller.abort();
  }, [activePage, user]);

  useEffect(() => {
    if (activePage !== "activity") return;
    const controller = new AbortController();
    setActivityLoading(true);
    setActivityError("");
    void (async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/activity?limit=50", {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null) as { events?: any[]; error?: string } | null;
        if (!response.ok || !Array.isArray(result?.events)) throw new Error(result?.error || "تعذر تحميل سجل النشاط.");
        if (!controller.signal.aborted) setActivityEvents(result.events);
      } catch (error) {
        if (!controller.signal.aborted) setActivityError(error instanceof Error ? error.message : "تعذر تحميل سجل النشاط.");
      } finally {
        if (!controller.signal.aborted) setActivityLoading(false);
      }
    })();
    return () => controller.abort();
  }, [activePage, user]);

  useEffect(() => {
    if (activePage !== "analytics" && activePage !== "overview") return;
    const controller = new AbortController();
    setAnalyticsLoading(true);
    setAnalyticsError("");
    void (async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/analytics/summary?project=ALL", {
          headers: { Authorization: "Bearer " + token, Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.totals) throw new Error(result?.error || "تعذر تحميل الإحصائيات.");
        if (!controller.signal.aborted) setAnalytics(result);
      } catch (error) {
        if (!controller.signal.aborted) setAnalyticsError(error instanceof Error ? error.message : "تعذر تحميل الإحصائيات.");
      } finally {
        if (!controller.signal.aborted) setAnalyticsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [activePage, user]);

  useEffect(() => {
    if (activePage !== "content" && activePage !== "overview") return;
    const controller = new AbortController();
    setContentLoading(true); setContentError("");
    void (async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch(`/api/content/summary?project=${activeProject}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store", signal: controller.signal });
        const result = await response.json().catch(() => null) as any;
        if (!response.ok || !result?.content) throw new Error(result?.error || "تعذر تحميل محتوى المشروع.");
        const next: ContentItem[] = [
          ...(result.content.lessons?.items || []).map((item: any) => ({ id: item.id, title: item.titleAr ? `${item.title} — ${item.titleAr}` : item.title, type: "lessons" as const, project: activeProject, updated: "المستودع · website-url" })),
          ...(result.content.quizzes?.chapters || []).map((item: any) => ({ id: item.chapter, title: `اختبار ${item.chapter.toUpperCase()} · ${item.count} سؤال`, type: "quizzes" as const, project: activeProject, updated: "المستودع · website-url" })),
          ...(result.content.shortcuts?.groups || []).map((item: any) => ({ id: item.group, title: item.group === "general" ? "الشورتكات العامة" : `شورتكات ${item.group.toUpperCase()}`, type: "shortcuts" as const, project: activeProject, updated: "المستودع · website-url" })),
          ...(result.content.dictionary?.chapters || []).map((item: any) => ({ id: item.id, title: `${item.title} · ${item.count} كلمة`, type: "dictionary" as const, project: activeProject, updated: "القاموس · website-url" })),
        ];
        if (!controller.signal.aborted) setContentItems(next);
      } catch (error) { if (!controller.signal.aborted) setContentError(error instanceof Error ? error.message : "تعذر تحميل محتوى المشروع."); }
      finally { if (!controller.signal.aborted) setContentLoading(false); }
    })();
    return () => controller.abort();
  }, [activePage, activeProject, user]);

  useEffect(() => {
    if (!selectedContent) return;

    // Keep the page behind the preview from scrolling, while allowing the
    // preview panel itself to handle touch and wheel scrolling.
    const scrollY = window.scrollY;
    const body = document.body;
    const previous = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    };

    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";

    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.left = previous.left;
      body.style.right = previous.right;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      window.scrollTo(0, scrollY);
    };
  }, [selectedContent]);

  useEffect(() => {
    if (!draftEditorOpen || draftForm.contentType !== "shortcuts" || !/^k(?:[1-9]|1[0-2])$/.test(draftForm.targetId)) {
      setGrammarRuleOptions([]);
      setGrammarRuleOptionsError("");
      return;
    }
    const controller = new AbortController();
    setGrammarRuleOptions([]);
    setGrammarRuleOptionsError("");
    void (async () => {
      try {
        const token = await user.getIdToken();
        const params = new URLSearchParams({ project: draftForm.project, type: "lessons", id: draftForm.targetId });
        const response = await fetch(`/api/content/detail?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        const result = await response.json().catch(() => null) as any;
        if (!response.ok || !Array.isArray(result?.item?.rules)) throw new Error(result?.error || "تعذر تحميل قواعد الدرس.");
        const options = result.item.rules
          .filter((rule: any) => Number.isInteger(Number(rule?.num)) && Number(rule.num) > 0)
          .map((rule: any) => ({ num: Number(rule.num), title: String(rule.titleAr || rule.titleDe || `قاعدة ${rule.num}`) }));
        if (!controller.signal.aborted) setGrammarRuleOptions(options);
      } catch (error) {
        if (!controller.signal.aborted) setGrammarRuleOptionsError(error instanceof Error ? error.message : "تعذر تحميل قواعد الدرس.");
      }
    })();
    return () => controller.abort();
  }, [draftEditorOpen, draftForm.contentType, draftForm.project, draftForm.targetId, user]);

  useEffect(() => {
    if (!selectedContent) return;
    const controller = new AbortController();
    setSelectedContentDetail(null); setDetailError(""); setDetailLoading(true);
    void (async () => {
      try {
        const token = await user.getIdToken();
        const params = new URLSearchParams({ project: selectedContent.project, type: selectedContent.type, id: selectedContent.id });
        const response = await fetch(`/api/content/detail?${params.toString()}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store", signal: controller.signal });
        const result = await response.json().catch(() => null) as any;
        if (!response.ok || !result || !("item" in result)) throw new Error(result?.error || "تعذر تحميل تفاصيل المحتوى.");
        if (!controller.signal.aborted) setSelectedContentDetail(result.item);
      } catch (error) { if (!controller.signal.aborted) setDetailError(error instanceof Error ? error.message : "تعذر تحميل التفاصيل."); }
      finally { if (!controller.signal.aborted) setDetailLoading(false); }
    })();
    return () => controller.abort();
  }, [selectedContent, user]);

  const selectedProject = projects.find((project) => project.id === activeProject)!;
  const visibleDrafts = drafts.filter((draft) => draftFilter === "all" || draft.project === draftFilter);
  const liveProjects = projects.map((project) => ({ ...project, ...(projectSummaries[project.id] ?? {}) }));
  const totalLessons = liveProjects.reduce((total, project) => total + (project.lessons ?? 0), 0);
  const totalQuizzes = liveProjects.reduce((total, project) => total + (project.quizzes ?? 0), 0);
  const totalShortcuts = liveProjects.reduce((total, project) => total + (project.shortcuts ?? 0), 0);
  const activityLabels: Record<string, string> = {
    draft_created: "تم إنشاء مسودة",
    draft_updated: "تم تعديل مسودة",
    draft_deleted: "تم حذف مسودة",
    content_published: "تم نشر محتوى",
  };

  function getDesignValue(label: string, group: string, fallback: string) {
    const field = designFieldsByProject[activeProject].find((item) => item.label === label && item.group === group);
    return field ? designValues[field.token] || fallback : fallback;
  }

  async function saveDesignDraft() {
    setDesignError("");
    setDesignMessage("");
    const fields = designFieldsByProject[activeProject];
    const changed = Object.fromEntries(fields
      .filter((field) => designValues[field.token] && designValues[field.token] !== designOriginal[field.token])
      .map((field) => [field.token, designValues[field.token]]));
    const typographyChanged = Object.fromEntries(
      Object.entries(designTypography).filter(([key, value]) => value !== (designTypographyOriginal as any)[key])
    );
    if (!Object.keys(changed).length && !Object.keys(typographyChanged).length) {
      setDesignMessage("مفيش تغييرات جديدة للحفظ.");
      return;
    }
    setDesignSaving(true);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/drafts", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          project: activeProject,
          contentType: "design",
          targetId: "theme",
          title: `تعديل تصميم ${activeProject}`,
          reason: "تعديل الألوان والخطوط وأحجامها من إعدادات Dashboard.",
          payload: { tokens: changed, typography: typographyChanged },
        }),
      });
      const result = await response.json().catch(() => null) as any;
      if (!response.ok || !result?.draft) throw new Error(result?.error || "تعذر حفظ مسودة التصميم.");
      setDraftReload((value) => value + 1);
      setDesignMessage("اتحفظت مسودة التصميم. راجعها من صفحة المسودات قبل النشر.");
      setActivePage("drafts");
    } catch (error) {
      setDesignError(error instanceof Error ? error.message : "تعذر حفظ مسودة التصميم.");
    } finally {
      setDesignSaving(false);
    }
  }

  function openNewDraft() {
    setDraftEditingId(null);
    setDraftForm({ project: activeProject, contentType: "lessons", targetId: "k1", title: "", reason: "", payloadText: "{}" });
    setDraftFormError("");
    setDraftEditorOpen(true);
  }

  function openDraftEditor(draft: DraftRecord) {
    setDraftEditingId(draft.id);
    setDraftForm({
      project: draft.project,
      contentType: draft.contentType,
      targetId: draft.targetId || "k1",
      title: draft.title,
      reason: draft.reason || "",
      payloadText: JSON.stringify(draft.payload, null, 2),
    });
    setDraftFormError("");
    setDraftEditorOpen(true);
  }

  function openDraftFromContent() {
    if (!selectedContent || selectedContentDetail === null || selectedContentDetail === undefined) return;
    setDraftEditingId(null);
    setDraftForm({
      project: selectedContent.project,
      contentType: selectedContent.type,
      targetId: selectedContent.id,
      title: `تعديل: ${selectedContent.title}`,
      reason: "تعديل من محرر المحتوى المركزي.",
      payloadText: JSON.stringify(selectedContentDetail, null, 2),
    });
    setDraftFormError("");
    setSelectedContent(null);
    setDraftEditorOpen(true);
  }

  function updateShortcutGrammarRule(index: number, value: string) {
    try {
      const payload = JSON.parse(draftForm.payloadText);
      if (!Array.isArray(payload) || !payload[index] || typeof payload[index] !== "object") return;
      const updated = payload.map((item: any, itemIndex: number) => itemIndex === index
        ? { ...item, grammarRuleNum: value === "" ? null : Number(value) }
        : item);
      setDraftForm((current) => ({ ...current, payloadText: JSON.stringify(updated, null, 2) }));
    } catch {
      setDraftFormError("تعذر تحديث ربط القاعدة لأن بيانات الشورتكات غير صالحة.");
    }
  }

  async function saveDraft() {
    setDraftFormError("");
    let payload: unknown;
    try {
      payload = JSON.parse(draftForm.payloadText);
    } catch {
      setDraftFormError("صيغة JSON غير صحيحة. راجع الأقواس والفواصل وعلامات التنصيص.");
      return;
    }
    if (!payload || typeof payload !== "object") {
      setDraftFormError("المحتوى لازم يكون JSON object أو array.");
      return;
    }

    setDraftSaving(true);
    try {
      const idToken = await user.getIdToken();
      const isEditing = Boolean(draftEditingId);
      const response = await fetch("/api/drafts", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(isEditing
          ? { id: draftEditingId, targetId: draftForm.targetId, title: draftForm.title, reason: draftForm.reason, payload }
          : { project: draftForm.project, contentType: draftForm.contentType, targetId: draftForm.targetId, title: draftForm.title, reason: draftForm.reason, payload }),
      });
      const result = await response.json().catch(() => null) as { draft?: DraftRecord; error?: string } | null;
      if (!response.ok || !result?.draft) {
        const messages: Record<string, string> = {
          invalid_title: "اكتب عنوانًا صحيحًا (حتى 160 حرفًا).",
          invalid_target_id: "معرّف العنصر غير صحيح. استخدم k1 إلى k12، أو general للشورتكات العامة.",
          invalid_reason: "سبب التعديل أطول من المسموح.",
          invalid_or_oversized_payload: "المحتوى غير صالح أو أكبر من الحد المسموح (1MB).",
          draft_not_editable: "المسودة لم تعد قابلة للتعديل.",
          owner_access_required: "الحساب الحالي ليس لديه صلاحية المالك.",
        };
        throw new Error(messages[result?.error || ""] || "تعذر حفظ المسودة. حاول مرة أخرى.");
      }
      setDrafts((current) => [result.draft!, ...current.filter((item) => item.id !== result.draft!.id)]);
      setDraftEditorOpen(false);
    } catch (error) {
      setDraftFormError(error instanceof Error ? error.message : "تعذر حفظ المسودة.");
    } finally {
      setDraftSaving(false);
    }
  }
  async function deleteDraft(draft: DraftRecord) {
    if (draft.status !== "draft" || deletingDraftId) return;
    if (!window.confirm(`هتحذف المسودة «${draft.title}» نهائيًا؟\\n\\nالحذف هيشيل المسودة من Firestore فقط، ومش هيغيّر أي محتوى منشور.`)) return;

    setPublishError("");
    setDeletingDraftId(draft.id);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/drafts", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ id: draft.id, expectedSourceSha: previewSourceSha }),
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string } | null;
      if (!response.ok || result?.success !== true) {
        const messages: Record<string, string> = {
          draft_not_deletable: "لا يمكن حذف مسودة تم نشرها أو يجري نشرها.",
          draft_not_found: "المسودة غير موجودة؛ حدّث القائمة وحاول مرة أخرى.",
          owner_access_required: "الحساب الحالي ليس لديه صلاحية المالك.",
        };
        throw new Error(messages[result?.error || ""] || `تعذر حذف المسودة: ${result?.error || "خطأ غير معروف"}`);
      }
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "تعذر حذف المسودة.");
    } finally {
      setDeletingDraftId(null);
    }
  }

  async function openDraftPreview(draft: DraftRecord) {
    setPublishError("");
    setPreviewDraft(draft);
    setPreviewCurrent(null);
    setPreviewSourceSha(null);
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const idToken = await user.getIdToken();
      const params = new URLSearchParams({ project: draft.project, type: draft.contentType, id: draft.targetId });
      const response = await fetch(`/api/content/detail?${params.toString()}`, {
        headers: { Authorization: `Bearer ${idToken}`, Accept: "application/json" },
        cache: "no-store",
      });
      const result = await response.json().catch(() => null) as any;
      if (!response.ok || result?.item === undefined) {
        throw new Error(result?.error || "تعذر تحميل النسخة المنشورة للمقارنة.");
      }
      if (typeof result.sourceSha !== "string" || !/^[a-f0-9]{40}$/i.test(result.sourceSha)) throw new Error("تعذر التحقق من إصدار الملف الحالي.");
      setPreviewCurrent(result.item);
      setPreviewSourceSha(result.sourceSha);
    } catch (error) {
      setPreviewError(error instanceof Error ? error.message : "تعذر تحميل النسخة المنشورة للمقارنة.");
    } finally {
      setPreviewLoading(false);
    }
  }

  function getDraftPreviewValue(draft: DraftRecord) {
    if (draft.contentType !== "design") return draft.payload;
    const current = previewCurrent && typeof previewCurrent === "object" ? previewCurrent as any : {};
    const payload = draft.payload && typeof draft.payload === "object" ? draft.payload as any : {};
    return {
      ...current,
      tokens: { ...(current.tokens || {}), ...(payload.tokens || {}) },
      typography: { ...(current.typography || {}), ...(payload.typography || {}) },
    };
  }

  async function publishDraft(draft: DraftRecord) {
    if (draft.status !== "draft" || publishingDraftId) return;
    const targetLabel = `${draft.project} / ${draft.contentType} / ${draft.targetId}`;
    if (!window.confirm(`هتنشر المسودة دي مباشرة على فرع website-url؟\\n\\n${targetLabel}\\n\\nالتغيير هيعدّل الملف الأصلي في مستودع المشروع.`)) return;

    setPublishError("");
    setPublishingDraftId(draft.id);
    try {
      const idToken = await user.getIdToken();
      const response = await fetch("/api/content/publish", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ id: draft.id }),
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string; commitSha?: string } | null;
      if (!response.ok || result?.success !== true) {
        const messages: Record<string, string> = {
          github_token_not_configured: "مفتاح GitHub السري غير مضاف في إعدادات Vercel Preview.",
          github_token_or_permission_error: "مفتاح GitHub غير صالح أو لا يملك صلاحية Contents للريبو المطلوب.",
          target_content_not_found: "العنصر المستهدف غير موجود في ملف المحتوى الحالي.",
          invalid_lesson_payload: "بيانات الدرس غير مطابقة للهيكل المطلوب أو أن id لا يطابق المعرّف المستهدف.",
          invalid_quiz_payload: "بيانات الاختبار غير صحيحة. راجع الأسئلة والاختيارات والإجابة الصحيحة.",
          invalid_shortcuts_payload: "بيانات الشورتكات غير صحيحة. كل عنصر لازم يحتوي title و type.",
          invalid_shortcut_grammar_link: "ربط قاعدة Grammar غير صحيح أو أن القاعدة غير موجودة في الدرس المحدد.",
          invalid_dictionary_payload: "بيانات القاموس غير صحيحة. راجع الكلمات والمعاني الألمانية والعربية.",
          invalid_design_payload: "إعدادات التصميم غير صالحة. راجع الألوان والخطوط ومقياس الحجم.",
          unsupported_design_token: "فيه لون غير مدعوم في ملف ثيم المشروع.",
          invalid_design_source: "تعذر تحديد مصدر ألوان المشروع الحالي.",
          draft_not_editable: "المسودة منشورة بالفعل أو قيد النشر.",
          source_changed_since_preview: "الملف الأصلي اتغير بعد فتح المعاينة. اقفل المراجعة وافتحها تاني لمراجعة أحدث نسخة قبل النشر.",
          missing_preview_revision: "تعذر التحقق من نسخة المعاينة. افتح المعاينة مرة أخرى.",
        };
        throw new Error(messages[result?.error || ""] || `تعذر النشر: ${result?.error || "خطأ غير معروف"}`);
      }
      setDrafts((current) => current.map((item) => item.id === draft.id ? { ...item, status: "published" } : item));
      setPreviewDraft(null);
      setPreviewCurrent(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر نشر المسودة.";
      setPublishError(message);
      setPreviewError(message);
    } finally {
      setPublishingDraftId(null);
    }
  }

  const filteredContent = useMemo(() => contentItems.filter((item) =>
    (contentType === "all" || item.type === contentType) &&
    item.title.toLowerCase().includes(query.toLowerCase())
  ), [contentItems, contentType, query]);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">D<span>.</span></div>
          <div><strong>Deutsch Center</strong><small>ADMINISTRATION</small></div>
        </div>

        <div className="sidebar-label">القائمة الرئيسية</div>
        <nav className="main-nav" aria-label="القائمة الرئيسية">
          <button className={activePage === "overview" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("overview")}><Icon name="grid"/>نظرة عامة</button>
          <button className={activePage === "content" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("content")}><Icon name="book"/>إدارة المحتوى</button>
          <button className={activePage === "drafts" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("drafts")}><Icon name="plus"/>المسودات</button>
          <button className={activePage === "activity" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("activity")}><Icon name="chart"/>سجل النشاط</button>
          <button className={activePage === "analytics" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("analytics")}><Icon name="chart"/>إحصائيات الطلاب</button>
        </nav>

        <div className="sidebar-label projects-label">المشاريع</div>
        <div className="side-projects">
          {projects.map((project) => (
            <button key={project.id} className={activeProject === project.id ? "side-project selected" : "side-project"} onClick={() => { setActiveProject(project.id); setActivePage("content"); }}>
              <span className={`project-dot ${project.color}`}>{project.initials}</span>
              <span>{project.id} <small>{project.level}</small></span>
              {activeProject === project.id && <span className="selected-indicator"/>}
            </button>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="owner-card">
            <div className="owner-avatar">م</div>
            <div><strong>مدير النظام</strong><small>صلاحيات الإدارة</small></div>
            <span className="online-dot"/>
          </div>
          <button className="nav-item settings-button" onClick={() => setActivePage("settings")}><Icon name="settings"/>الإعدادات</button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>الرئيسية</span><Icon name="chevron" size={15}/><strong>{activePage === "content" ? "إدارة المحتوى" : activePage === "drafts" ? "المسودات" : activePage === "activity" ? "سجل النشاط" : activePage === "analytics" ? "إحصائيات الطلاب" : activePage === "settings" ? "الإعدادات" : "نظرة عامة"}</strong></div>
          <div className="topbar-actions">
            <span className="environment-pill"><i/>مركز الإدارة</span>
            <div className="notification-wrap">
              <button className="icon-button" aria-label="الإشعارات" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen((open) => !open)}>♧{notificationsEnabled && <span className="notification-dot"/>}</button>
              {notificationsOpen && <div className="notification-popover"><strong>الإشعارات</strong><p>{notificationsEnabled ? "لا توجد إشعارات جديدة في الوضع التجريبي." : "الإشعارات متوقفة حاليًا."}</p><button onClick={() => { const next = !notificationsEnabled; setNotificationsEnabled(next); localStorage.setItem("dca-notifications", next ? "on" : "off"); }}>{notificationsEnabled ? "إيقاف الإشعارات" : "تفعيل الإشعارات"}</button></div>}
            </div>
            <button className="auth-signout-button" onClick={onSignOut}>تسجيل الخروج</button><div className="top-avatar" title={user.email ?? "حساب Google"}>{(user.displayName || user.email || "م").charAt(0)}</div>
          </div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow">DEUTSCH SPEKTRUM · ADMIN CENTER</div>
              <h1>{activePage === "overview" ? "أهلاً بيك 👋" : activePage === "content" ? "إدارة المحتوى" : activePage === "drafts" ? "مسودات المحتوى" : activePage === "activity" ? "سجل النشاط" : activePage === "analytics" ? "إحصائيات الطلاب" : "الإعدادات"}</h1>
              <p>{activePage === "overview" ? "نظرة شاملة على مشاريع Deutsch Spektrum وإدارتها." : activePage === "analytics" ? "متابعة الزيارات والطلاب والطباعة والامتحانات عبر المستويات الثلاثة." : activePage === "activity" ? "متابعة العمليات الإدارية التي تمت على المحتوى." : "إدارة مركزية واضحة لمحتوى مشاريع Deutsch Spektrum."}</p>
            </div>
            {activePage === "drafts" && <button className="primary-button" onClick={openNewDraft}><Icon name="plus" size={18}/>إنشاء مسودة</button>}
            {activePage === "overview" && <button className="primary-button" onClick={() => setActivePage("content")}><Icon name="book" size={18}/>إدارة المحتوى</button>}
          </section>

                    {activePage === "overview" && <>
<section className="stats-grid" aria-label="ملخص المشاريع">
            <div className="stat-card">
              <div className="stat-top"><span>المشاريع المتصلة</span><span className="stat-icon blue"><Icon name="grid"/></span></div>
              <div className="stat-value">3 <small>مشاريع</small></div>
              <div className="stat-foot"><span className="status-check"><Icon name="check" size={13}/></span> A1 · A2 · B1 ضمن النطاق</div>
            </div>
            <div className="stat-card">
              <div className="stat-top"><span>إجمالي الدروس</span><span className="stat-icon purple"><Icon name="book"/></span></div>
              <div className="stat-value">{totalLessons || "—"} <small>درسًا</small></div>
              <div className="stat-foot">من ملفات المشاريع المتصلة</div>
            </div>
            <div className="stat-card">
              <div className="stat-top"><span>الاختبارات</span><span className="stat-icon orange">✓</span></div>
              <div className="stat-value">{totalQuizzes || "—"} <small>اختبارًا</small></div>
              <div className="stat-foot">فصول الاختبارات المتاحة</div>
            </div>
            <div className="stat-card">
              <div className="stat-top"><span>الشورتكات</span><span className="stat-icon green">⌘</span></div>
              <div className="stat-value">{totalShortcuts || "—"} <small>عنصرًا</small></div>
              <div className="stat-foot">من ملفات الشورتكات المتصلة</div>
            </div>
          </section>

          <section className="overview-analytics">
            <div className="overview-analytics-head">
              <div><h2>نشاط الطلاب والموقع</h2><p>ملخص مباشر للأحداث التي وصلت من مواقع A1 وA2 وB1.</p></div>
              <button className="text-button" onClick={() => setActivePage("analytics")}>تفاصيل الإحصائيات <Icon name="arrow" size={16}/></button>
            </div>
            {analyticsLoading && !analytics ? <div className="overview-analytics-empty">جارٍ تحميل بيانات النشاط...</div>
              : analyticsError && !analytics ? <div className="overview-analytics-empty">{analyticsError}</div>
              : analytics ? <div className="overview-analytics-grid">
                <div><strong>{analytics.totals.uniqueVisitors}</strong><span>زوار مميزون</span></div>
                <div><strong>{analytics.totals.activeStudents}</strong><span>طلاب نشطون</span></div>
                <div><strong>{analytics.totals.login}</strong><span>تسجيلات دخول</span></div>
                <div><strong>{analytics.totals.exam_completed}</strong><span>امتحانات مكتملة</span></div>
              </div> : <div className="overview-analytics-empty">لا توجد بيانات نشاط متاحة حاليًا.</div>}
          </section>

          <section className="section-heading">
            <div><h2>المشاريع التعليمية</h2><p>اختار المشروع اللي عايز تدير محتواه</p></div>
            <button className="text-button" onClick={() => setActivePage("content")}>عرض كل المحتوى <Icon name="arrow" size={16}/></button>
          </section>

          <section className="project-grid">
            {liveProjects.map((project) => (
              <article key={project.id} className={`project-card ${activeProject === project.id ? "focused" : ""}`}>
                <div className="project-card-head">
                  <span className={`project-logo ${project.color}`}>{project.initials}</span>
                  <span className="connection-state"><i/> محتوى متصل</span>
                </div>
                <div className="project-title"><h3>{project.name}</h3><span>{project.level}</span></div>
                <p className="project-description">{project.description}</p>
                <div className="project-metrics">
                  <div><strong>{projectSummaries[project.id]?.lessons ?? "—"}</strong><span>دروس</span></div>
                  <div><strong>{projectSummaries[project.id]?.quizzes ?? "—"}</strong><span>اختبارات</span></div>
                  <div><strong>{projectSummaries[project.id]?.shortcuts ?? "—"}</strong><span>شورتكات</span></div>
                </div>
                <button className="project-open" onClick={() => { setActiveProject(project.id); setActivePage("content"); }}>فتح المشروع <Icon name="arrow" size={17}/></button>
              </article>
            ))}
          </section>

          <section className="content-panel">
            <div className="panel-heading">
              <div><h2>المحتوى الأخير</h2><p>{`نظرة سريعة على العناصر داخل ${selectedProject.id}`}</p></div>
              <span className="demo-badge">مصدر مباشر</span>
            </div>
            <div className="content-toolbar">
              <div className="filter-tabs" role="group" aria-label="نوع المحتوى">
                {(Object.keys(contentLabels) as ContentType[]).map((type) => <button key={type} className={contentType === type ? "filter-tab active" : "filter-tab"} onClick={() => setContentType(type)}>{contentLabels[type]}</button>)}
              </div>
              <label className="search-box"><Icon name="search" size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في المحتوى..." /></label>
            </div>
            <div className={compactView ? "content-list compact" : "content-list"}>
              {contentLoading ? <div className="empty-state">جارٍ تحميل المحتوى من المستودع...</div> : contentError ? <div className="empty-state">{contentError}</div> : filteredContent.length ? filteredContent.map((item) => (
                <div className="content-row" key={`${item.type}-${item.id}`}>
                  <span className={`content-type-icon ${item.type}`}>{item.type === "lessons" ? "▤" : item.type === "quizzes" ? "✓" : "⌘"}</span>
                  <div className="content-name"><strong>{item.title}</strong><small>{item.id} · {item.updated}</small></div>
                  <span className="content-category">{contentLabels[item.type]}</span>
                  <button className="row-action" aria-label={`فتح ${item.title}`} onClick={() => setSelectedContent(item)}><Icon name="external" size={17}/></button>
                </div>
              )) : <div className="empty-state">مفيش عناصر مطابقة للبحث في المشروع ده.</div>}
            </div>
            <div className="panel-footer"><span>المحتوى مقروء مباشرة من GitHub</span><button onClick={() => setActivePage("content")}>فتح إدارة المحتوى <Icon name="arrow" size={15}/></button></div>
          </section>


          </>}
          {activePage === "content" && <>
          <section className="content-page-intro"><div><h2>المشروع المحدد: {selectedProject.name}</h2><p>المحتوى يُقرأ مباشرة من مستودع المشروع على فرع website-url، والمعاينة للقراءة فقط.</p></div><span className="demo-badge">مصدر مباشر · website-url</span></section>
          <section className="content-panel">
            <div className="panel-heading">
              <div><h2>{activePage === "content" ? `محتوى ${selectedProject.id}` : "المحتوى الأخير"}</h2><p>{activePage === "content" ? "استعرض العناصر وافتح أي عنصر لعرض تفاصيله." : `نظرة سريعة على العناصر داخل ${selectedProject.id}`}</p></div>
              <span className="demo-badge">مصدر مباشر · website-url</span>
            </div>
            <div className="content-toolbar">
              <div className="filter-tabs" role="group" aria-label="نوع المحتوى">
                {(Object.keys(contentLabels) as ContentType[]).map((type) => <button key={type} className={contentType === type ? "filter-tab active" : "filter-tab"} onClick={() => setContentType(type)}>{contentLabels[type]}</button>)}
              </div>
              <label className="search-box"><Icon name="search" size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في المحتوى..." /></label>
            </div>
            <div className={compactView ? "content-list compact" : "content-list"}>
              {contentLoading ? <div className="empty-state">جارٍ تحميل المحتوى من المستودع...</div> : contentError ? <div className="empty-state">{contentError}</div> : filteredContent.length ? filteredContent.map((item) => (
                <div className="content-row" key={`${item.type}-${item.id}`}>
                  <span className={`content-type-icon ${item.type}`}>{item.type === "lessons" ? "▤" : item.type === "quizzes" ? "✓" : "⌘"}</span>
                  <div className="content-name"><strong>{item.title}</strong><small>{item.id} · {item.updated}</small></div>
                  <span className="content-category">{contentLabels[item.type]}</span>
                  <button className="row-action" aria-label={`فتح ${item.title}`} onClick={() => setSelectedContent(item)}><Icon name="external" size={17}/></button>
                </div>
              )) : <div className="empty-state">مفيش عناصر مطابقة للبحث في المشروع ده.</div>}
            </div>
            <div className="panel-footer"><span>المحتوى مقروء مباشرة من GitHub</span><button onClick={() => setActivePage("content")}>فتح إدارة المحتوى <Icon name="arrow" size={15}/></button></div>
          </section>


          </>}
          {activePage === "drafts" && <>
            <section className="content-page-intro">
              <div><h2>مسودات المحتوى</h2><p>احفظ التغييرات كمسودات، ثم انشر العنصر المحدد إلى ملف JSON في فرع website-url عند الحاجة.</p></div>
              <span className="demo-badge">حفظ خاص · Firestore</span>
            </section>
            <section className="content-panel drafts-panel">
              <div className="panel-heading">
                <div><h2>المسودات المحفوظة</h2><p>المسودة لا تؤثر على المحتوى المنشور إلا بعد الضغط على نشر وتأكيد العملية.</p></div>
                <button className="primary-button" onClick={openNewDraft}><Icon name="plus" size={16}/>مسودة جديدة</button>
              </div>
              <div className="content-toolbar">
                <div className="filter-tabs" role="group" aria-label="تصفية المسودات">
                  <button className={draftFilter === "all" ? "filter-tab active" : "filter-tab"} onClick={() => setDraftFilter("all")}>كل المشاريع</button>
                  {projects.map((project) => <button key={project.id} className={draftFilter === project.id ? "filter-tab active" : "filter-tab"} onClick={() => setDraftFilter(project.id)}>{project.id}</button>)}
                </div>
                <button className="text-button" onClick={() => setActivePage("content")}>عرض المحتوى المنشور <Icon name="arrow" size={15}/></button>
              </div>
              {publishError && <div className="auth-error" role="alert">{publishError}</div>}
              <div className="draft-list">
                {draftsLoading ? <div className="empty-state">جارٍ تحميل المسودات...</div>
                  : draftsError ? <div className="empty-state draft-error">{draftsError}<button className="text-button" onClick={() => { setDraftPageCursor(null); setDrafts([]); setDraftReload((value) => value + 1); }}>إعادة المحاولة</button></div>
                  : visibleDrafts.length ? visibleDrafts.map((draft) => (
                    <article className="draft-card" key={draft.id}>
                      <div className="draft-card-main">
                        <span className={`content-type-icon ${draft.contentType}`}>{draft.contentType === "lessons" ? "▤" : draft.contentType === "quizzes" ? "✓" : "⌘"}</span>
                        <div className="content-name">
                          <strong>{draft.title}</strong>
                          <small>{draft.project} · {contentLabels[draft.contentType]} · الهدف: {draft.targetId || "k1"} · {draft.updatedAt ? new Date(draft.updatedAt).toLocaleString("ar-EG") : "وقت الحفظ غير متاح"}</small>
                          {draft.reason && <p>{draft.reason}</p>}
                        </div>
                      </div>
                      <div className="draft-card-actions">
                        <span className="draft-status">{draft.status === "draft" ? "مسودة" : draft.status === "published" ? "تم النشر" : draft.status === "publishing" ? "جارٍ النشر" : draft.status}</span>
                        <button className="row-action" disabled={draft.status !== "draft" || Boolean(deletingDraftId)} aria-label={`تعديل ${draft.title}`} onClick={() => openDraftEditor(draft)}>تعديل</button>
                        {draft.status === "draft" && <>
                          <button className="row-action" disabled={Boolean(deletingDraftId) || Boolean(publishingDraftId)} onClick={() => void deleteDraft(draft)}>{deletingDraftId === draft.id ? "جارٍ الحذف..." : "حذف"}</button>
                          <button className="primary-button" disabled={Boolean(publishingDraftId) || Boolean(deletingDraftId)} onClick={() => void openDraftPreview(draft)}>{publishingDraftId === draft.id ? "جارٍ النشر..." : "مراجعة ونشر"}</button>
                        </>}
                      </div>
                    </article>
                  )) : <div className="empty-state">مفيش مسودات محفوظة للمشروع ده لسه.</div>}
              </div>
              {draftNextCursor && !draftsLoading && <div className="panel-footer"><span>تم تحميل {drafts.length} مسودة</span><button className="text-button" onClick={() => setDraftPageCursor(draftNextCursor)}>تحميل مسودات أقدم</button></div>}
              {!draftNextCursor && <div className="panel-footer"><span>تم تحميل كل المسودات المتاحة ({drafts.length})</span><span>الحفظ لا ينشر تلقائيًا</span></div>}
            </section>
          </>}
          {activePage === "analytics" && <>
            <section className="content-panel">
              <div className="panel-heading"><div><h2>إحصائيات الطلاب والموقع</h2><p>الأحداث التي وصلت إلى النظام المركزي من مواقع A1 وA2 وB1.</p></div><span className="demo-badge">Analytics</span></div>
              {analyticsLoading ? <div className="empty-state">جارٍ تحميل الإحصائيات...</div>
                : analyticsError ? <div className="empty-state draft-error">{analyticsError}</div>
                : analytics ? <>
                  <div className="analytics-kpis">
                    {[["الزوار المميزون", analytics.totals.uniqueVisitors], ["الطلاب النشطون", analytics.totals.activeStudents], ["مشاهدات الصفحات", analytics.totals.page_view], ["تسجيلات الدخول", analytics.totals.login], ["طلبات الطباعة", analytics.totals.print_requested], ["امتحانات بدأت", analytics.totals.exam_started], ["امتحانات انتهت", analytics.totals.exam_completed]].map(([label, value]) => <article className="analytics-kpi" key={String(label)}><span>{label}</span><strong>{value as any}</strong></article>)}
                  </div>
                  <div className="analytics-section-heading"><div><h2>مقارنة المستويات</h2><p>توزيع الأحداث والطلاب والزوار بين A1 وA2 وB1.</p></div></div>
                  <div className="analytics-project-grid">{(["A1", "A2", "B1"] as ProjectId[]).map((id) => { const item = analytics.projects?.[id] || {}; return <article className="analytics-project-card" key={id}><div className="analytics-project-title"><strong>{id}</strong><span>{item.events || 0} حدث</span></div><div className="analytics-project-numbers"><div><strong>{item.uniqueVisitors || 0}</strong><small>زوار</small></div><div><strong>{item.activeStudents || 0}</strong><small>طلاب</small></div></div><div className="analytics-project-events"><span>مشاهدات {item.page_view || 0}</span><span>دخول {item.login || 0}</span><span>طباعة {item.print_requested || 0}</span><span>بدء امتحان {item.exam_started || 0}</span><span>إنهاء امتحان {item.exam_completed || 0}</span></div></article>; })}</div>
                  <div className="analytics-section-heading"><div><h2>قائمة الطلاب</h2><p>الأسماء والبريد والمستوى وآخر نشاط ونتائج الامتحانات.</p></div><span className="analytics-count">{analytics.students?.length || 0} طالب</span></div>
                  {analytics.students?.length ? <div className="analytics-students-list">{analytics.students.map((student:any) => <article className="analytics-student" key={student.uid}><div className="analytics-student-main"><span className="analytics-student-avatar">{(student.name || student.email || "؟").charAt(0)}</span><div><strong>{student.name || "اسم غير متاح"}</strong><small>{student.email || student.uid}</small></div><span className="analytics-student-projects">{(student.projects || []).join(" · ")}</span><time>{student.lastSeen ? new Date(student.lastSeen).toLocaleString("ar-EG") : "—"}</time></div>{student.examResults?.length > 0 && <div className="analytics-exam-results">{student.examResults.map((result:any, index:number) => <span key={result.examId + "-" + index}>{result.project} · {result.examId || "امتحان"} · {result.score === null ? "درجة غير متاحة" : result.score + "%"}</span>)}</div>}</article>)}</div> : <div className="analytics-empty"><strong>لسه مفيش حسابات طلاب ظاهرة</strong><p>ستظهر الحسابات بعد وصول حدث موثق بهوية Google من أي موقع.</p></div>}
                  <div className="analytics-section-heading"><div><h2>آخر نشاط من المواقع</h2><p>آخر 60 حدثًا وصلت للنظام المركزي.</p></div></div>
                  {analytics.recentEvents?.length ? <div className="analytics-events-list">{analytics.recentEvents.map((event:any) => <div className="analytics-event-row" key={event.id}><span className={"analytics-event-dot " + event.type}/><div><strong>{({page_view:"مشاهدة صفحة",login:"تسجيل دخول",print_requested:"طلب طباعة",exam_started:"بدء امتحان",exam_completed:"إنهاء امتحان"} as any)[event.type] || event.type}</strong><small>{event.project} · {event.displayName || event.email || (event.uid ? "طالب مسجل" : "زائر")}{event.metadata?.examId ? " · " + event.metadata.examId : ""}{Number.isFinite(event.metadata?.score) ? " · " + event.metadata.score + "%" : ""}</small></div><time>{event.createdAt ? new Date(event.createdAt).toLocaleString("ar-EG") : "—"}</time></div>)}</div> : <div className="analytics-empty">لا توجد أحداث مسجلة.</div>}
                  <p className="muted-note" style={{marginTop:18}}>{analytics.note}</p>
                </> : <div className="empty-state">لا توجد بيانات متاحة.</div>}
            </section>
          </>}
          {activePage === "activity" && <>
          <section className="standalone-panel"><div className="panel-heading"><div><h2>سجل النشاط</h2><p>آخر عمليات إنشاء وتعديل وحذف المسودات ونشر المحتوى.</p></div><span className="demo-badge">سجل فعلي · آخر 50 حدثًا</span></div>
            {activityLoading ? <div className="empty-state">جارٍ تحميل سجل النشاط...</div>
              : activityError ? <div className="empty-state draft-error">{activityError}</div>
              : activityEvents.length ? <div className="activity-list">{activityEvents.map((event) => <div className="activity-entry" key={event.id}><span className="activity-mark">✓</span><div><strong>{activityLabels[event.action] ?? event.action}</strong><small>{[event.project, event.contentType, event.targetId, event.title].filter(Boolean).join(" · ") || "عملية إدارية"}</small></div><span>{event.createdAt ? new Date(event.createdAt).toLocaleString("ar-EG") : "وقت غير متاح"}</span></div>)}</div>
              : <div className="empty-state">لسه مفيش أحداث مسجلة. هتظهر هنا عمليات المسودات والنشر الجديدة.</div>}
          </section>
          </>}
          {activePage === "settings" && <>
          <section className="standalone-panel settings-panel">
            <div className="panel-heading"><div><h2>إعدادات التصميم</h2><p>اختار المشروع وعدّل ألوانه بشكل مستقل، مع الحفاظ على الهوية الأصلية لكل مستوى.</p></div><span className="demo-badge">{activeProject}</span></div>
            <div className="design-project-switch">{projects.map((project) => <button key={project.id} className={activeProject === project.id ? "selected" : ""} onClick={() => setActiveProject(project.id)}>{project.name}</button>)}</div>
            {designLoading ? <p className="settings-note">جاري تحميل ألوان المشروع...</p> : designError && !Object.keys(designValues).length ? <p className="draft-error">{designError}</p> : <>
              {["الوضع الفاتح", "الوضع الداكن"].map((group) => <div className="design-group" key={group}><h3>{group}</h3><div className="design-color-grid">{designFieldsByProject[activeProject].filter((field) => field.group === group).map((field) => <label className="design-color-field" key={field.token}><span>{field.label}</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(designValues[field.token] || "") ? designValues[field.token] : "#ffffff"} onChange={(event) => setDesignValues((current) => ({ ...current, [field.token]: event.target.value }))}/><code dir="ltr">{designValues[field.token] || "—"}</code></label>)}</div></div>)}
              <div className="design-preview-grid">{["الوضع الفاتح", "الوضع الداكن"].map((group) => <div className="design-live-preview" key={group} style={{ backgroundColor: getDesignValue("خلفية الموقع", group, "#ffffff"), color: getDesignValue("لون النص", group, "#202b3c") }}><small>{group} · معاينة</small><div className="design-live-card" style={{ backgroundColor: getDesignValue("خلفية البطاقات", group, "#ffffff"), borderColor: getDesignValue("الحدود", group, "#dddddd") }}><strong>عنوان تجريبي</strong><p>ده شكل النص داخل بطاقة في الموقع.</p><button style={{ backgroundColor: getDesignValue("اللون الأساسي", group, "#5268d9") }}>زر رئيسي</button></div></div>)}</div>
              <div className="design-group"><h3>الخطوط وأحجامها</h3>
                <div className="design-typography-grid">
                  <label>خط واجهة الموقع
                    <select value={designTypography.ui} onChange={(event) => setDesignTypography((current) => ({ ...current, ui: event.target.value }))}><option>Inter</option><option>Cairo</option><option>Arial</option></select>
                  </label>
                  <label>الخط العربي
                    <select value={designTypography.arabic} onChange={(event) => setDesignTypography((current) => ({ ...current, arabic: event.target.value }))}><option>Cairo</option><option>Inter</option><option>Arial</option></select>
                  </label>
                  <label>الخط الألماني
                    <select value={designTypography.german} onChange={(event) => setDesignTypography((current) => ({ ...current, german: event.target.value }))}><option>Inter</option><option>Cairo</option><option>Arial</option></select>
                  </label>
                  <label>حجم الخط العام · {Math.round(designTypography.scale * 100)}%
                    <input type="range" min="0.85" max="1.2" step="0.05" value={designTypography.scale} onChange={(event) => setDesignTypography((current) => ({ ...current, scale: Number(event.target.value) }))}/>
                  </label>
                </div>
                <p className="settings-note">تغيير الخط العام والعربي والألماني، ومقياس أحجام الخطوط النسبية. لا يتم تغيير مواضع ADLaM.</p>
              </div>
              {designError && <p className="draft-error">{designError}</p>}
              {designMessage && <p className="settings-note">{designMessage}</p>}
              <div className="draft-editor-actions"><button className="primary-button" disabled={designLoading || designSaving} onClick={saveDesignDraft}>{designSaving ? "جاري الحفظ..." : "حفظ التغييرات كمسودة"}</button></div>
            </>}
          </section>
          <section className="standalone-panel settings-panel"><div className="panel-heading"><div><h2>تفضيلات Dashboard</h2><p>إعدادات محلية لهذا المتصفح فقط.</p></div><span className="demo-badge">محلي</span></div><div className="setting-row"><div><strong>الإشعارات داخل الواجهة</strong><small>إظهار مؤشر الإشعارات التجريبية.</small></div><button className={notificationsEnabled ? "toggle-switch on" : "toggle-switch"} aria-pressed={notificationsEnabled} onClick={() => { const next = !notificationsEnabled; setNotificationsEnabled(next); localStorage.setItem("dca-notifications", next ? "on" : "off"); }}><span/></button></div><div className="setting-row"><div><strong>عرض مضغوط للمحتوى</strong><small>تقليل المسافات بين عناصر قائمة المحتوى.</small></div><button className={compactView ? "toggle-switch on" : "toggle-switch"} aria-pressed={compactView} onClick={() => { const next = !compactView; setCompactView(next); localStorage.setItem("dca-compact", next ? "on" : "off"); }}><span/></button></div><div className="settings-note">التفضيلات دي محفوظة على المتصفح الحالي فقط، ومش بتنتقل تلقائيًا لأجهزة أو متصفحات تانية.</div></section>
          </>}
          {previewDraft && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !publishingDraftId) setPreviewDraft(null); }}>
            <section className="content-detail-modal draft-preview-modal" role="dialog" aria-modal="true" aria-labelledby="draft-preview-title">
              <button className="modal-close" aria-label="إغلاق" disabled={Boolean(publishingDraftId)} onClick={() => setPreviewDraft(null)}>×</button>
              <div className="eyebrow">PRE-PUBLISH REVIEW · website-url</div>
              <h2 id="draft-preview-title">مراجعة التغييرات قبل النشر</h2>
              <p className="settings-note">{previewDraft.project} · {contentLabels[previewDraft.contentType]} · {previewDraft.targetId}</p>
              {previewLoading ? <div className="empty-state">جاري تحميل النسخة الحالية من GitHub...</div>
                : previewError ? <div className="auth-error" role="alert">{previewError}</div>
                : <>
                  {publishError && <div className="auth-error" role="alert">{publishError}</div>}
                  <div className="draft-review-notice">راجع الفرق بين النسخة المنشورة والمسودة. لن يتغير الموقع قبل الضغط على «تأكيد النشر».</div>
                  <div className="draft-review-columns">
                    <div><h3>النسخة الحالية</h3><pre dir="ltr">{JSON.stringify(previewCurrent, null, 2)}</pre></div>
                    <div><h3>بعد تطبيق المسودة</h3><pre dir="ltr">{JSON.stringify(getDraftPreviewValue(previewDraft), null, 2)}</pre></div>
                  </div>
                </>}
              <div className="draft-editor-actions">
                <button className="auth-signout-button" disabled={Boolean(publishingDraftId)} onClick={() => setPreviewDraft(null)}>رجوع</button>
                <button className="primary-button" disabled={previewLoading || Boolean(previewError) || previewCurrent === null || Boolean(publishingDraftId)} onClick={() => void publishDraft(previewDraft)}>{publishingDraftId === previewDraft.id ? "جارٍ النشر..." : "تأكيد النشر إلى website-url"}</button>
              </div>
            </section>
          </div>}
          {draftEditorOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !draftSaving) setDraftEditorOpen(false); }}>
            <section className="content-detail-modal draft-editor-modal" role="dialog" aria-modal="true" aria-labelledby="draft-editor-title">
              <button className="modal-close" aria-label="إغلاق" disabled={draftSaving} onClick={() => setDraftEditorOpen(false)}>×</button>
              <div className="eyebrow">CONTENT DRAFT</div>
              <h2 id="draft-editor-title">{draftEditingId ? "تعديل المسودة" : "إنشاء مسودة جديدة"}</h2>
              <div className="draft-form-grid">
                <label>المشروع
                  <select value={draftForm.project} disabled={Boolean(draftEditingId)} onChange={(event) => setDraftForm((current) => ({ ...current, project: event.target.value as ProjectId }))}>
                    {projects.map((project) => <option key={project.id} value={project.id}>{project.id} — {project.name}</option>)}
                  </select>
                </label>
                <label>نوع المحتوى
                  <select value={draftForm.contentType} disabled={Boolean(draftEditingId)} onChange={(event) => setDraftForm((current) => ({ ...current, contentType: event.target.value as DraftContentType }))}>
                    <option value="lessons">الدروس</option><option value="quizzes">الاختبارات</option><option value="shortcuts">الشورتكات</option><option value="dictionary">القاموس</option><option value="design">التصميم</option>
                  </select>
                </label>
              </div>
              <label className="draft-field">معرّف العنصر المستهدف
                <input dir="ltr" value={draftForm.targetId} maxLength={7} onChange={(event) => setDraftForm((current) => ({ ...current, targetId: event.target.value.trim() }))} placeholder="k1 إلى k12 أو general للشورتكات أو theme للتصميم" />
              </label>
              <label className="draft-field">عنوان المسودة
                <input value={draftForm.title} maxLength={160} onChange={(event) => setDraftForm((current) => ({ ...current, title: event.target.value }))} placeholder="اكتب عنوانًا واضحًا للمسودة" />
              </label>
              <label className="draft-field">سبب التعديل (اختياري)
                <input value={draftForm.reason} maxLength={1000} onChange={(event) => setDraftForm((current) => ({ ...current, reason: event.target.value }))} placeholder="مثال: تصحيح عنوان أو تحديث محتوى الدرس" />
              </label>
              {draftForm.contentType === "shortcuts" && draftForm.targetId !== "general" && <section className="draft-field">
                <strong>ربط الشورتكات بقاعدة Grammar</strong>
                <p className="draft-help">اختار القاعدة اللي يظهر الاختصار بعدها، أو سيب الاختيار بدون ربط عشان يظهر ضمن شورتكات الدرس غير المرتبطة بقاعدة.</p>
                {grammarRuleOptionsError && <div className="auth-error">{grammarRuleOptionsError}</div>}
                {!grammarRuleOptionsError && grammarRuleOptions.length === 0 && <p className="draft-help">جارٍ تحميل قواعد الدرس أو لا توجد قواعد متاحة.</p>}
                {(() => {
                  try {
                    const parsed = JSON.parse(draftForm.payloadText);
                    if (!Array.isArray(parsed)) return <div className="auth-error">بيانات الشورتكات لازم تكون قائمة عناصر.</div>;
                    return parsed.map((shortcut: any, index: number) => shortcut && typeof shortcut === "object" && !Array.isArray(shortcut) ? <label key={index} className="draft-field">
                      {shortcut.title || `اختصار ${index + 1}`}
                      <select value={shortcut.grammarRuleNum == null ? "" : String(shortcut.grammarRuleNum)} disabled={grammarRuleOptions.length === 0} onChange={(event) => updateShortcutGrammarRule(index, event.target.value)}>
                        <option value="">بدون ربط بقاعدة</option>
                        {grammarRuleOptions.map((rule) => <option key={rule.num} value={String(rule.num)}>{rule.num}. {rule.title}</option>)}
                      </select>
                    </label> : null);
                  } catch {
                    return <div className="auth-error">تعذر قراءة قائمة الشورتكات.</div>;
                  }
                })()}
              </section>}
              <div className="draft-field">
                <strong>محرر المحتوى</strong>
                <p className="draft-help">عدّل الحقول والعناصر مباشرة. افتح الأقسام لإظهار القواعد والأمثلة والجداول والعناصر المتداخلة. المحتوى المنشور لا يتغير إلا بعد اعتماد المسودة ونشرها.</p>
                {(() => {
                  try {
                    const parsed = JSON.parse(draftForm.payloadText);
                    return <JsonValueEditor value={parsed} root onChange={(value) => setDraftForm((current) => ({ ...current, payloadText: JSON.stringify(value, null, 2) }))} />;
                  } catch {
                    return <div className="auth-error">تعذر قراءة بيانات المسودة الحالية.</div>;
                  }
                })()}
              </div>
              <p className="draft-help">الدروس والاختبارات والقاموس: استخدم k1 إلى k12. الشورتكات: استخدم general أو k1 إلى k12. النشر يحدّث العنصر المحدد فقط في ملفه الأصلي على website-url.</p>
              {draftFormError && <div className="auth-error">{draftFormError}</div>}
              <div className="draft-editor-actions">
                <button className="auth-signout-button" disabled={draftSaving} onClick={() => setDraftEditorOpen(false)}>إلغاء</button>
                <button className="primary-button" disabled={draftSaving || !draftForm.title.trim()} onClick={saveDraft}>{draftSaving ? "جارٍ الحفظ..." : "حفظ المسودة"}</button>
              </div>
            </section>
          </div>}
          {selectedContent && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedContent(null); }}><section className="content-detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" aria-label="إغلاق" onClick={() => setSelectedContent(null)}>×</button><span className={`content-type-icon ${selectedContent.type}`}>{selectedContent.type === "lessons" ? "▤" : selectedContent.type === "quizzes" ? "✓" : "⌘"}</span><div className="eyebrow">معاينة من المستودع · website-url</div><h2 id="detail-title">{selectedContent.title}</h2><dl><div><dt>المشروع</dt><dd>{selectedContent.project}</dd></div><div><dt>النوع</dt><dd>{contentLabels[selectedContent.type]}</dd></div><div><dt>المعرّف</dt><dd>{selectedContent.id}</dd></div><div><dt>الحالة</dt><dd>المحتوى المنشور لا يتغير أثناء التحرير</dd></div></dl>{detailLoading ? <p>جارٍ تحميل التفاصيل...</p> : detailError ? <p className="auth-error">{detailError}</p> : selectedContentDetail ? <ContentPreview type={selectedContent.type} detail={selectedContentDetail}/> : <p>لا توجد تفاصيل متاحة لهذا العنصر.</p>}<div className="draft-editor-actions"><button className="auth-signout-button" onClick={() => setSelectedContent(null)}>إغلاق</button><button className="primary-button" disabled={detailLoading || Boolean(detailError) || selectedContentDetail === null || selectedContentDetail === undefined} onClick={openDraftFromContent}>فتح في محرر التعديلات</button></div></section></div>}
          <footer className="page-footer"><span>Deutsch Admin Center</span><span>الإصدار الأول · واجهة تجريبية فقط</span></footer>
        </div>
      </main>
    </div>
  );
}


function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  const [serverVerification, setServerVerification] = useState<ServerVerification>({ status: "idle" });
  const [verificationAttempt, setVerificationAttempt] = useState(0);
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [bootstrapBusy, setBootstrapBusy] = useState(false);
  const [bootstrapError, setBootstrapError] = useState("");

  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return;
    }

    return onAuthStateChanged(
      auth,
      (user) => {
        setAuthUser(user);
        setAuthLoading(false);
      },
      () => {
        setAuthError("تعذر التحقق من حالة تسجيل الدخول. حدّث الصفحة وحاول مرة أخرى.");
        setAuthLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    if (!authUser) {
      setServerVerification({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setServerVerification({ status: "checking" });

    void (async () => {
      try {
        const idToken = await authUser.getIdToken();
        const response = await fetch("/api/auth/verify", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${idToken}`,
            Accept: "application/json",
          },
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null) as {
          authenticated?: boolean;
          identity?: ServerIdentity;
          authorization?: "owner" | "bootstrap_required" | "denied";
          error?: string;
        } | null;

        if (
          !response.ok ||
          payload?.authenticated !== true ||
          !payload.identity?.uid ||
          payload.identity.uid !== authUser.uid
        ) {
          const message = payload?.error === "missing_project_id"
            ? "إعداد FIREBASE_PROJECT_ID غير موجود في بيئة Preview."
            : response.status === 401
              ? "الخادم رفض رمز الدخول. سجّل الخروج ثم ادخل مرة أخرى."
              : "تعذر على الخادم التحقق من الرمز. تأكد من إعدادات Preview وحاول مرة أخرى.";
          throw new Error(message);
        }

        if (payload.authorization === "owner") {
          setServerVerification({ status: "verified", identity: payload.identity });
        } else if (payload.authorization === "bootstrap_required") {
          setServerVerification({ status: "bootstrap_required", identity: payload.identity });
        } else {
          setServerVerification({ status: "denied", identity: payload.identity });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setServerVerification({
          status: "failed",
          message: error instanceof Error
            ? error.message
            : "تعذر التحقق من الهوية على الخادم. حاول مرة أخرى.",
        });
      }
    })();

    return () => controller.abort();
  }, [authUser, verificationAttempt]);

  async function handleGoogleSignIn() {
    if (!auth) return;
    setAuthError("");
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, provider);
    } catch (error) {
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        "auth/unauthorized-domain": "الدومين الحالي غير مضاف إلى Authorized domains في Firebase Authentication.",
        "auth/operation-not-allowed": "تسجيل الدخول باستخدام Google غير مفعّل في Firebase Authentication.",
        "auth/network-request-failed": "مشكلة في الاتصال بالإنترنت. حاول مرة أخرى.",
        "auth/popup-blocked": "المتصفح منع نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.",
        "auth/popup-closed-by-user": "تم إغلاق نافذة تسجيل الدخول قبل إكمال العملية.",
        "auth/cancelled-popup-request": "تم إلغاء طلب تسجيل الدخول السابق. حاول مرة أخرى.",
      };
      setAuthError(messages[code ?? ""] ?? `تعذر بدء تسجيل الدخول. رمز الخطأ: ${code || "unknown"}.`);
    }
  }

  async function handleSignOut() {
    if (!auth) return;
    setAuthError("");
    try {
      await signOut(auth);
      setAuthUser(null);
    } catch {
      setAuthError("تعذر تسجيل الخروج. حاول مرة أخرى.");
    }
  }

  async function handleOwnerBootstrap() {
    if (!authUser || !bootstrapSecret.trim()) {
      setBootstrapError("اكتب رمز التهيئة أولًا.");
      return;
    }

    setBootstrapBusy(true);
    setBootstrapError("");
    try {
      const idToken = await authUser.getIdToken();
      const response = await fetch("/api/auth/bootstrap-owner", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "X-Owner-Bootstrap-Secret": bootstrapSecret,
          Accept: "application/json",
        },
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null) as { error?: string; success?: boolean } | null;

      if (!response.ok || payload?.success !== true) {
        const message = payload?.error === "bootstrap_already_used"
          ? "تم استخدام التهيئة لمرة واحدة بالفعل. أعد تحميل الصفحة للتحقق من صلاحية المالك."
          : response.status === 403
            ? "رمز التهيئة غير صحيح أو هذا الحساب غير مخوّل."
            : "تعذر إكمال تهيئة المالك. راجع إعدادات Preview وحاول مرة أخرى.";
        throw new Error(message);
      }

      setBootstrapSecret("");
      setVerificationAttempt((attempt) => attempt + 1);
    } catch (error) {
      setBootstrapError(error instanceof Error ? error.message : "تعذر تهيئة حساب المالك.");
    } finally {
      setBootstrapBusy(false);
    }
  }

  if (authLoading) {
    return <main className="auth-gate" dir="rtl"><section className="auth-card"><div className="brand-mark">D<span>.</span></div><h1>جاري التحقق من جلسة الدخول</h1><p>لحظة واحدة...</p></section></main>;
  }

  if (!auth) {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <div className="eyebrow">DEUTSCH CENTER · ADMIN</div>
      <h1>إعداد Firebase مطلوب</h1>
      <p>تم تجهيز تسجيل الدخول، لكن إعدادات تطبيق Firebase غير موجودة في بيئة التشغيل.</p>
      <p className="auth-help">انسخ ملف <code>.env.example</code> إلى <code>.env.local</code> وأضف بيانات Web App العامة من إعدادات مشروع <strong>deutsch-center-admin</strong>.</p>
      <p className="auth-help">لا تضع أي مفاتيح خاصة أو بيانات Admin SDK هنا.</p>
      {authError && <div className="auth-error" role="alert">{authError}</div>}
    </section></main>;
  }

  if (!authUser) {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <div className="eyebrow">DEUTSCH CENTER · ADMIN</div>
      <h1>تسجيل دخول المالك</h1>
      <p>سجّل الدخول باستخدام حساب Google للمتابعة إلى لوحة الإدارة التجريبية.</p>
      <button className="google-signin-button" onClick={handleGoogleSignIn}>
        <span aria-hidden="true">G</span> المتابعة باستخدام Google
      </button>
      {authError && <div className="auth-error" role="alert">{authError}</div>}
      <small className="auth-footnote">بعد تسجيل الدخول، الخادم يتحقق من Firebase ID Token. صلاحية Owner لم تُفحص بعد، ولوحة التحكم ما زالت تجريبية.</small>
    </section></main>;
  }

  if (serverVerification.status === "checking" || serverVerification.status === "idle") {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <h1>جاري التحقق من الهوية على الخادم</h1>
      <p>تم تسجيل الدخول، وجارٍ التحقق من Firebase ID Token قبل فتح لوحة العرض.</p>
    </section></main>;
  }

  if (serverVerification.status === "bootstrap_required") {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <div className="eyebrow">DEUTSCH CENTER · OWNER SETUP</div>
      <h1>تهيئة حساب المالك</h1>
      <p>تم التحقق من هويتك. أدخل رمز التهيئة السري الذي أضفته إلى متغيرات Preview لإتمام إنشاء صلاحية Owner لمرة واحدة.</p>
      <label className="auth-help" htmlFor="owner-bootstrap-secret">رمز التهيئة</label>
      <input
        id="owner-bootstrap-secret"
        type="password"
        autoComplete="off"
        value={bootstrapSecret}
        onChange={(event) => setBootstrapSecret(event.target.value)}
        className="auth-input"
      />
      {bootstrapError && <div className="auth-error" role="alert">{bootstrapError}</div>}
      <button className="google-signin-button" disabled={bootstrapBusy || !bootstrapSecret.trim()} onClick={handleOwnerBootstrap}>
        {bootstrapBusy ? "جارٍ إنشاء صلاحية المالك..." : "تأكيد تهيئة المالك"}
      </button>
      <small className="auth-footnote">يُستخدم الرمز لإجراء واحد فقط، ولا يتم حفظه في المتصفح.</small>
      <button className="auth-signout-button" onClick={handleSignOut}>تسجيل الخروج</button>
    </section></main>;
  }

  if (serverVerification.status === "denied") {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <h1>لا توجد صلاحية إدارية</h1>
      <p>تم التحقق من هويتك، لكن هذا الحساب غير مسجل كمالك نشط في نظام الإدارة.</p>
      <button className="auth-signout-button" onClick={handleSignOut}>تسجيل الخروج</button>
    </section></main>;
  }

  if (serverVerification.status === "failed") {
    return <main className="auth-gate" dir="rtl"><section className="auth-card">
      <div className="brand-mark">D<span>.</span></div>
      <h1>تعذر التحقق من الهوية</h1>
      <p className="auth-help">{serverVerification.message}</p>
      <button className="primary-button" onClick={() => setVerificationAttempt((attempt) => attempt + 1)}>إعادة المحاولة</button>
      <button className="auth-signout-button" onClick={handleSignOut}>تسجيل الخروج</button>
    </section></main>;
  }

  return <Dashboard user={authUser} onSignOut={handleSignOut} />;
}

export default App;
