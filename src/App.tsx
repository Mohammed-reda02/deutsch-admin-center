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
type ContentType = "all" | "lessons" | "quizzes" | "shortcuts";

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

type ContentItem = {
  id: string;
  title: string;
  type: Exclude<ContentType, "all">;
  project: ProjectId;
  updated: string;
};

type ProjectSummary = {
  project: ProjectId;
  branch: string;
  fetchedAt: string;
  content: {
    lessons: { count: number; items: Array<{ id: string; title: string; titleAr: string | null }> };
    quizzes: { count: number; chapters: Array<{ chapter: string; count: number }> };
    shortcuts: { count: number; groups: Array<{ group: string; count: number }> };
  };
};

const contentLabels: Record<ContentType, string> = {
  all: "كل المحتوى",
  lessons: "الدروس",
  quizzes: "الاختبارات",
  shortcuts: "الشورتكات",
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

function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [activeProject, setActiveProject] = useState<ProjectId>("A1");
  const [contentType, setContentType] = useState<ContentType>("all");
  const [query, setQuery] = useState("");
  const [activePage, setActivePage] = useState("overview");
  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => localStorage.getItem("dca-notifications") !== "off");
  const [compactView, setCompactView] = useState(() => localStorage.getItem("dca-compact") === "on");
  const [summaries, setSummaries] = useState<Partial<Record<ProjectId, ProjectSummary>>>({});
  const [summaryStatus, setSummaryStatus] = useState<Record<ProjectId, "loading" | "ready" | "error">>({
    A1: "loading",
    A2: "loading",
    B1: "loading",
  });

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setSummaries({});
    setSummaryStatus({ A1: "loading", A2: "loading", B1: "loading" });

    void (async () => {
      let idToken: string;
      try {
        idToken = await user.getIdToken();
      } catch {
        if (!cancelled) setSummaryStatus({ A1: "error", A2: "error", B1: "error" });
        return;
      }

      await Promise.all(projects.map(async (project) => {
        try {
          const response = await fetch(`/api/content/summary?project=${project.id}`, {
            method: "GET",
            headers: {
              Authorization: `Bearer ${idToken}`,
              Accept: "application/json",
            },
            cache: "no-store",
            signal: controller.signal,
          });
          const payload = await response.json().catch(() => null) as ProjectSummary | { error?: string } | null;
          if (!response.ok || !payload || !("content" in payload)) {
            throw new Error("content_summary_unavailable");
          }
          if (cancelled) return;
          setSummaries((current) => ({ ...current, [project.id]: payload }));
          setSummaryStatus((current) => ({ ...current, [project.id]: "ready" }));
        } catch {
          if (cancelled) return;
          setSummaryStatus((current) => ({ ...current, [project.id]: "error" }));
        }
      }));
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [user]);

  const selectedSummary = summaries[activeProject];
  const selectedProject = projects.find((project) => project.id === activeProject)!;
  const contentItems = useMemo<ContentItem[]>(() => {
    if (!selectedSummary) return [];
    return [
      ...selectedSummary.content.lessons.items.map((item) => ({
        id: `lesson-${item.id}`,
        title: item.title,
        type: "lessons" as const,
        project: activeProject,
        updated: "درس",
      })),
      ...selectedSummary.content.quizzes.chapters.map((item) => ({
        id: `quiz-${item.chapter}`,
        title: item.chapter,
        type: "quizzes" as const,
        project: activeProject,
        updated: `${item.count} سؤال`,
      })),
      ...selectedSummary.content.shortcuts.groups.map((item) => ({
        id: `shortcut-${item.group}`,
        title: item.group,
        type: "shortcuts" as const,
        project: activeProject,
        updated: `${item.count} عنصر`,
      })),
    ];
  }, [selectedSummary, activeProject]);

  const filteredContent = useMemo(() => contentItems.filter((item) =>
    (contentType === "all" || item.type === contentType) &&
    item.title.toLowerCase().includes(query.toLowerCase())
  ), [contentItems, contentType, query]);

  const allProjectsReady = projects.every((project) => summaryStatus[project.id] === "ready");
  const totals = projects.reduce((total, project) => {
    const content = summaries[project.id]?.content;
    return {
      lessons: total.lessons + (content?.lessons.count ?? 0),
      quizzes: total.quizzes + (content?.quizzes.count ?? 0),
      shortcuts: total.shortcuts + (content?.shortcuts.count ?? 0),
    };
  }, { lessons: 0, quizzes: 0, shortcuts: 0 });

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
          <button className={activePage === "activity" ? "nav-item active" : "nav-item"} onClick={() => setActivePage("activity")}><Icon name="chart"/>سجل النشاط</button>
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
            <div><strong>حساب المالك</strong><small>وضع تجريبي</small></div>
            <span className="online-dot"/>
          </div>
          <button className="nav-item settings-button" onClick={() => setActivePage("settings")}><Icon name="settings"/>الإعدادات</button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>الرئيسية</span><Icon name="chevron" size={15}/><strong>{activePage === "content" ? "إدارة المحتوى" : activePage === "activity" ? "سجل النشاط" : activePage === "settings" ? "الإعدادات" : "نظرة عامة"}</strong></div>
          <div className="topbar-actions">
            <span className="environment-pill"><i/>بيئة تجريبية</span>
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
              <h1>{activePage === "content" ? "إدارة المحتوى" : activePage === "activity" ? "سجل النشاط" : activePage === "settings" ? "الإعدادات" : "أهلاً بيك 👋"}</h1>
              <p>{activePage === "overview" ? "كل مشاريعك التعليمية في مكان واحد. اختار مشروع وابدأ إدارة المحتوى." : "إدارة مركزية واضحة لمحتوى مشاريع Deutsch Spektrum."}</p>
            </div>
            <button className="primary-button" onClick={() => setActivePage("content")}><Icon name="plus" size={18}/>استعراض المحتوى</button>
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
              <div className="stat-value">{allProjectsReady ? totals.lessons : "—"} <small>درسًا</small></div>
              <div className="stat-foot">{allProjectsReady ? "إجمالي المحتوى من GitHub · main" : "بانتظار تحميل بيانات المشاريع"}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top"><span>الاختبارات</span><span className="stat-icon orange">✓</span></div>
              <div className="stat-value">{allProjectsReady ? totals.quizzes : "—"} <small>اختبارًا</small></div>
              <div className="stat-foot">{allProjectsReady ? "إجمالي الأسئلة من GitHub · main" : "بانتظار تحميل بيانات المشاريع"}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top"><span>الشورتكات</span><span className="stat-icon green">⌘</span></div>
              <div className="stat-value">{allProjectsReady ? totals.shortcuts : "—"} <small>عنصرًا</small></div>
              <div className="stat-foot">{allProjectsReady ? "إجمالي المجموعات من GitHub · main" : "بانتظار تحميل بيانات المشاريع"}</div>
            </div>
          </section>

          <section className="section-heading">
            <div><h2>المشاريع التعليمية</h2><p>اختار المشروع اللي عايز تدير محتواه</p></div>
            <button className="text-button" onClick={() => setActivePage("content")}>عرض كل المحتوى <Icon name="arrow" size={16}/></button>
          </section>

          <section className="project-grid">
            {projects.map((project) => (
              <article key={project.id} className={`project-card ${activeProject === project.id ? "focused" : ""}`}>
                <div className="project-card-head">
                  <span className={`project-logo ${project.color}`}>{project.initials}</span>
                  <span className="connection-state"><i/> {summaryStatus[project.id] === "ready" ? "متصل" : summaryStatus[project.id] === "loading" ? "جارٍ التحميل" : "تعذر الاتصال"}</span>
                </div>
                <div className="project-title"><h3>{project.name}</h3><span>{project.level}</span></div>
                <p className="project-description">{project.description}</p>
                <div className="project-metrics">
                  <div><strong>{summaries[project.id]?.content.lessons.count ?? "—"}</strong><span>دروس</span></div>
                  <div><strong>{summaries[project.id]?.content.quizzes.count ?? "—"}</strong><span>أسئلة</span></div>
                  <div><strong>{summaries[project.id]?.content.shortcuts.count ?? "—"}</strong><span>شورتكات</span></div>
                </div>
                <button className="project-open" onClick={() => { setActiveProject(project.id); setActivePage("content"); }}>فتح المشروع <Icon name="arrow" size={17}/></button>
              </article>
            ))}
          </section>

          <section className="content-panel">
            <div className="panel-heading">
              <div><h2>المحتوى الأخير</h2><p>{`نظرة سريعة على العناصر داخل ${selectedProject.id}`}</p></div>
              <span className="demo-badge">{summaryStatus[activeProject] === "ready" ? "مصدر مباشر · GitHub main" : summaryStatus[activeProject] === "loading" ? "جارٍ تحميل البيانات" : "تعذر تحميل البيانات"}</span>
            </div>
            <div className="content-toolbar">
              <div className="filter-tabs" role="group" aria-label="نوع المحتوى">
                {(Object.keys(contentLabels) as ContentType[]).map((type) => <button key={type} className={contentType === type ? "filter-tab active" : "filter-tab"} onClick={() => setContentType(type)}>{contentLabels[type]}</button>)}
              </div>
              <label className="search-box"><Icon name="search" size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في المحتوى..." /></label>
            </div>
            <div className={compactView ? "content-list compact" : "content-list"}>
              {summaryStatus[activeProject] === "loading" ? (
                <div className="empty-state">جاري تحميل ملخص المحتوى من مستودع المشروع...</div>
              ) : summaryStatus[activeProject] === "error" ? (
                <div className="empty-state">تعذر تحميل المحتوى. تأكد من اتصال الخادم وصلاحية المالك، ثم حدّث الصفحة.</div>
              ) : filteredContent.length ? filteredContent.map((item) => (
                <div className="content-row" key={item.id}>
                  <span className={`content-type-icon ${item.type}`}>{item.type === "lessons" ? "▤" : item.type === "quizzes" ? "✓" : "⌘"}</span>
                  <div className="content-name"><strong>{item.title}</strong><small>{item.id} · {item.updated}</small></div>
                  <span className="content-category">{contentLabels[item.type]}</span>
                  <button className="row-action" aria-label={`فتح ${item.title}`} onClick={() => setSelectedContent(item)}><Icon name="external" size={17}/></button>
                </div>
              )) : <div className="empty-state">مفيش عناصر مطابقة للبحث في المشروع ده.</div>}
            </div>
            <div className="panel-footer"><span>{summaryStatus[activeProject] === "ready" ? "مصدر البيانات: مستودع المشروع · main" : "ملخص المحتوى غير متاح حاليًا"}</span><button onClick={() => setActivePage("content")}>فتح إدارة المحتوى <Icon name="arrow" size={15}/></button></div>
          </section>


          </>}
          {activePage === "content" && <>
          <section className="content-page-intro"><div><h2>المشروع المحدد: {selectedProject.name}</h2><p>اختار مشروعًا من القائمة الجانبية لتغيير المحتوى المعروض.</p></div><span className="demo-badge">{summaryStatus[activeProject] === "ready" ? "مصدر مباشر · GitHub main" : summaryStatus[activeProject] === "loading" ? "جارٍ تحميل البيانات" : "تعذر تحميل البيانات"}</span></section>
          <section className="content-panel">
            <div className="panel-heading">
              <div><h2>{activePage === "content" ? `محتوى ${selectedProject.id}` : "المحتوى الأخير"}</h2><p>{activePage === "content" ? "استعرض العناصر وافتح أي عنصر لعرض تفاصيله." : `نظرة سريعة على العناصر داخل ${selectedProject.id}`}</p></div>
              <span className="demo-badge">{summaryStatus[activeProject] === "ready" ? "مصدر مباشر · GitHub main" : summaryStatus[activeProject] === "loading" ? "جارٍ تحميل البيانات" : "تعذر تحميل البيانات"}</span>
            </div>
            <div className="content-toolbar">
              <div className="filter-tabs" role="group" aria-label="نوع المحتوى">
                {(Object.keys(contentLabels) as ContentType[]).map((type) => <button key={type} className={contentType === type ? "filter-tab active" : "filter-tab"} onClick={() => setContentType(type)}>{contentLabels[type]}</button>)}
              </div>
              <label className="search-box"><Icon name="search" size={17}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في المحتوى..." /></label>
            </div>
            <div className={compactView ? "content-list compact" : "content-list"}>
              {summaryStatus[activeProject] === "loading" ? (
                <div className="empty-state">جاري تحميل ملخص المحتوى من مستودع المشروع...</div>
              ) : summaryStatus[activeProject] === "error" ? (
                <div className="empty-state">تعذر تحميل المحتوى. تأكد من اتصال الخادم وصلاحية المالك، ثم حدّث الصفحة.</div>
              ) : filteredContent.length ? filteredContent.map((item) => (
                <div className="content-row" key={item.id}>
                  <span className={`content-type-icon ${item.type}`}>{item.type === "lessons" ? "▤" : item.type === "quizzes" ? "✓" : "⌘"}</span>
                  <div className="content-name"><strong>{item.title}</strong><small>{item.id} · {item.updated}</small></div>
                  <span className="content-category">{contentLabels[item.type]}</span>
                  <button className="row-action" aria-label={`فتح ${item.title}`} onClick={() => setSelectedContent(item)}><Icon name="external" size={17}/></button>
                </div>
              )) : <div className="empty-state">مفيش عناصر مطابقة للبحث في المشروع ده.</div>}
            </div>
            <div className="panel-footer"><span>{summaryStatus[activeProject] === "ready" ? "مصدر البيانات: مستودع المشروع · main" : "ملخص المحتوى غير متاح حاليًا"}</span><button onClick={() => setActivePage("content")}>فتح إدارة المحتوى <Icon name="arrow" size={15}/></button></div>
          </section>


          </>}
          {activePage === "activity" && <>
          <section className="standalone-panel"><div className="panel-heading"><div><h2>سجل النشاط</h2><p>الأحداث المعروضة توضيحية؛ لم يتم ربط النظام بالمستودعات بعد.</p></div><span className="demo-badge">وضع تجريبي</span></div><div className="activity-list"><div className="activity-entry"><span className="activity-mark">✓</span><div><strong>تم فتح لوحة التحكم</strong><small>جلسة العرض الحالية · محليًا</small></div><span>الآن</span></div><div className="activity-entry"><span className="activity-mark">▦</span><div><strong>تم تجهيز واجهة المشاريع</strong><small>A1 · A2 · B1 — بيانات توضيحية</small></div><span>تجريبي</span></div><div className="activity-entry"><span className="activity-mark">⌕</span><div><strong>سجل النشاط الفعلي غير متصل</strong><small>سيظهر النشاط الحقيقي بعد إعداد الـBackend.</small></div><span>معلومة</span></div></div></section>
          </>}
          {activePage === "settings" && <>
          <section className="standalone-panel settings-panel"><div className="panel-heading"><div><h2>الإعدادات</h2><p>تفضيلات محلية لهذا المتصفح فقط، وليست محفوظة على الخادم.</p></div><span className="demo-badge">محلي</span></div><div className="setting-row"><div><strong>الإشعارات داخل الواجهة</strong><small>إظهار مؤشر الإشعارات التجريبية.</small></div><button className={notificationsEnabled ? "toggle-switch on" : "toggle-switch"} aria-pressed={notificationsEnabled} onClick={() => { const next = !notificationsEnabled; setNotificationsEnabled(next); localStorage.setItem("dca-notifications", next ? "on" : "off"); }}><span/></button></div><div className="setting-row"><div><strong>عرض مضغوط للمحتوى</strong><small>تقليل المسافات بين عناصر قائمة المحتوى.</small></div><button className={compactView ? "toggle-switch on" : "toggle-switch"} aria-pressed={compactView} onClick={() => { const next = !compactView; setCompactView(next); localStorage.setItem("dca-compact", next ? "on" : "off"); }}><span/></button></div><div className="settings-note">تسجيل الدخول، صلاحيات المالك، ومزامنة الإعدادات ستُضاف في مرحلة الـBackend بعد موافقتك.</div></section>
          </>}
          {selectedContent && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedContent(null); }}><section className="content-detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="modal-close" aria-label="إغلاق" onClick={() => setSelectedContent(null)}>×</button><span className={`content-type-icon ${selectedContent.type}`}>{selectedContent.type === "lessons" ? "▤" : selectedContent.type === "quizzes" ? "✓" : "⌘"}</span><div className="eyebrow">ملخص من مستودع GitHub</div><h2 id="detail-title">{selectedContent.title}</h2><dl><div><dt>المشروع</dt><dd>{selectedContent.project}</dd></div><div><dt>النوع</dt><dd>{contentLabels[selectedContent.type]}</dd></div><div><dt>المعرّف</dt><dd>{selectedContent.id}</dd></div><div><dt>البيانات</dt><dd>{selectedContent.updated}</dd></div></dl><p>المعروض هنا بيانات وصفية فقط. فتح النص الكامل أو تحريره ونشره مراحل لاحقة منفصلة.</p><button className="primary-button" onClick={() => setSelectedContent(null)}>إغلاق التفاصيل</button></section></div>}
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
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (error) {
      const code = (error as { code?: string }).code;
      const messages: Record<string, string> = {
        "auth/popup-closed-by-user": "تم إغلاق نافذة تسجيل الدخول قبل اكتمال العملية.",
        "auth/unauthorized-domain": "الدومين الحالي غير مضاف إلى Authorized domains في Firebase Authentication.",
        "auth/operation-not-allowed": "تسجيل الدخول باستخدام Google غير مفعّل في Firebase Authentication.",
        "auth/network-request-failed": "مشكلة في الاتصال بالإنترنت. حاول مرة أخرى.",
      };
      setAuthError(messages[code ?? ""] ?? "تعذر تسجيل الدخول. راجع إعدادات Firebase وحاول مرة أخرى.");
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
