import { getApps, initializeApp, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const APP_NAME = "deutsch-admin-auth-verifier";
const EXPECTED_PROJECT_ID = "deutsch-center-admin";

function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("missing_service_account");

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(raw);
  } catch {
    throw new Error("invalid_service_account_json");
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
