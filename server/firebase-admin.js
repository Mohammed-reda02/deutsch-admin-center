import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const APP_NAME = "deutsch-admin-auth-verifier";

export function getFirebaseAdminAuth() {
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;

  if (!projectId) {
    throw new Error("missing_project_id");
  }

  const existingApp = getApps().find((app) => app.name === APP_NAME);
  const app = existingApp ?? initializeApp({ projectId }, APP_NAME);

  return getAuth(app);
}
