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
    const project = typeof req.query?.project === "string" ? req.query.project.toUpperCase() : "ALL";
    if (project !== "ALL" && !["A1", "A2", "B1"].includes(project)) {
      return res.status(400).json({ error: "invalid_project" });
    }
    const snapshot = await getFirebaseAdminFirestore()
      .collection("analyticsEvents")
      .orderBy("createdAt", "desc")
      .limit(5000)
      .get();
    const events = snapshot.docs
      .map((doc) => doc.data())
      .filter((event) => project === "ALL" || event.project === project);

    const uniqueVisitors = new Set(events.map((event) => event.visitorId).filter(Boolean));
    const uniqueStudents = new Set(events.map((event) => event.uid).filter(Boolean));
    const eventTypes = ["page_view", "login", "print_requested", "exam_started", "exam_completed"];
    const counts = Object.fromEntries(eventTypes.map((type) => [type, 0]));
    const projectIds = ["A1", "A2", "B1"];
    const projectBreakdown = Object.fromEntries(projectIds.map((id) => [id, { events: 0, uniqueVisitors: 0, activeStudents: 0, ...Object.fromEntries(eventTypes.map((type) => [type, 0])) }]));
    const visitorsByProject = Object.fromEntries(projectIds.map((id) => [id, new Set()]));
    const studentsByProject = Object.fromEntries(projectIds.map((id) => [id, new Set()]));
    for (const event of events) {
      if (Object.hasOwn(counts, event.type)) counts[event.type] += 1;
      const stats = projectBreakdown[event.project];
      if (!stats) continue;
      stats.events += 1;
      if (Object.hasOwn(stats, event.type)) stats[event.type] += 1;
      if (event.visitorId) visitorsByProject[event.project].add(event.visitorId);
      if (event.uid) studentsByProject[event.project].add(event.uid);
    }
    for (const id of projectIds) {
      projectBreakdown[id].uniqueVisitors = visitorsByProject[id].size;
      projectBreakdown[id].activeStudents = studentsByProject[id].size;
    }

    const studentsByUid = new Map();
    for (const event of events) {
      if (!event.uid) continue;
      const current = studentsByUid.get(event.uid) || {
        uid: event.uid,
        email: event.email ?? null,
        name: event.displayName ?? null,
        projects: new Set(),
        lastSeen: null,
        examResults: [],
      };
      current.projects.add(event.project);
      const createdAt = event.createdAt?.toDate?.().toISOString?.() ?? null;
      if (createdAt && (!current.lastSeen || createdAt > current.lastSeen)) current.lastSeen = createdAt;
      if (event.type === "exam_completed") {
        current.examResults.push({
          project: event.project,
          examId: event.metadata?.examId ?? null,
          score: Number.isFinite(event.metadata?.score) ? event.metadata.score : null,
          completedAt: createdAt,
        });
        current.examResults.sort((a, b) => String(b.completedAt || "").localeCompare(String(a.completedAt || "")));
        current.examResults = current.examResults.slice(0, 5);
      }
      studentsByUid.set(event.uid, current);
    }

    const recentEvents = snapshot.docs
      .map((doc) => ({ id: doc.id, ...doc.data() }))
      .filter((event) => project === "ALL" || event.project === project)
      .slice(0, 60)
      .map((event) => ({
        id: event.id, project: event.project, type: event.type,
        uid: event.uid ?? null, email: event.email ?? null, displayName: event.displayName ?? null,
        createdAt: event.createdAt?.toDate?.().toISOString?.() ?? null,
        metadata: { path: event.metadata?.path ?? null, examId: event.metadata?.examId ?? null, score: Number.isFinite(event.metadata?.score) ? event.metadata.score : null },
      }));

    return res.status(200).json({
      project,
      totals: { events: events.length, uniqueVisitors: uniqueVisitors.size, activeStudents: uniqueStudents.size, ...counts },
      projects: projectBreakdown,
      students: [...studentsByUid.values()].map((student) => ({ ...student, projects: [...student.projects] })),
      recentEvents,
      note: "Counts cover the latest 5000 events; print_requested records a print request, not confirmed PDF saving.",
    });
  } catch (error) {
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 503;
    if (status >= 500) console.error("Analytics summary read failed", error?.message ?? "unknown_error");
    return res.status(status).json({ error: status >= 500 ? "analytics_unavailable" : error.message });
  }
}
