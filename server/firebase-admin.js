import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const APP_NAME = "deutsch-admin-auth-verifier";
const EXPECTED_PROJECT_ID = "deutsch-center-admin";

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("missing_service_account");

  let serviceAccount;
  const candidates = [raw.trim().replace(/^\\uFEFF/, "")];
  try {
    const decoded = Buffer.from(candidates[0], "base64").toString("utf8").trim();
    if (decoded && decoded !== candidates[0]) candidates.push(decoded);
  } catch {
    // Keep the original candidate and return a safe validation error below.
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      serviceAccount = typeof parsed === "string" ? JSON.parse(parsed) : parsed;
      break;
    } catch {
      // Try the next supported representation.
    }
  }
  if (!serviceAccount || typeof serviceAccount !== "object") {
    throw new Error("invalid_service_account_json");
  }
  if (typeof serviceAccount.private_key === "string") {
    serviceAccount.private_key = serviceAccount.private_key.replace(/\\\\n/g, "\\n");
  }

  if (
    serviceAccount.project_id !== EXPECTED_PROJECT_ID ||
    (process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_PROJECT_ID !== EXPECTED_PROJECT_ID)
  ) {
    throw new Error("service_account_project_mismatch");
  }

  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("invalid_service_account_json");
  }

  return serviceAccount;
}

export function getFirebaseAdminApp() {
  const existingApp = getApps().find((app) => app.name === APP_NAME);
  if (existingApp) return existingApp;

  return initializeApp(
    {
      credential: cert(getServiceAccount()),
      projectId: EXPECTED_PROJECT_ID,
    },
    APP_NAME,
  );
}

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminFirestore() {
  return getFirestore(getFirebaseAdminApp());
}
