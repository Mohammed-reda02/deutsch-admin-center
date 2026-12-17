# Deutsch Admin Center

لوحة إدارة مركزية لمشاريع Deutsch Spektrum:

- A1 — `Mohammed-reda02/spektrum-deutsch-a1`
- A2 — `Mohammed-reda02/spektrum-deutsch-a2`
- B1 — `Mohammed-reda02/deutsch-spektrum-b1`

## التقنية

- React + TypeScript
- Vite
- واجهة RTL باللغة العربية
- جاهز للتطوير كـ Vercel project، مع إبقاء إعدادات النشر خارج هذه المرحلة

## التشغيل المحلي

يتطلب Node.js 24.12 أو أحدث؛ إعداد Vercel الحالي يستخدم Node.js 26.x.

```bash
npm install
npm run dev
```

لبناء نسخة الإنتاج محليًا:

```bash
npm run build
npm run preview
```

## حالة المرحلة الحالية

**Stage C2.1 — التحقق من Firebase ID Token على الخادم.**

- Google Sign-In يعمل عبر Firebase Authentication.
- بعد تسجيل الدخول، الواجهة تستدعي `/api/auth/verify`؛ الخادم يتحقق من توقيع ID Token والـissuer والـaudience ووقت الانتهاء باستخدام Firebase Admin SDK.
- هذه المرحلة تثبت الهوية فقط؛ لا تتحقق من دور Owner ولا تمنح صلاحيات إدارية.
- أرقام المحتوى والعناصر المعروضة داخل الواجهة توضيحية وليست أرقامًا مقروءة من المستودعات.
- لا يتم تعديل أي مشروع طلابي أو نشر أي محتوى.

التطوير مستمر على فرع `mvp`. لا يتم الدمج إلى `main` أو النشر دون موافقة منفصلة.


## Google Sign-In (Stage C1)

The app uses the Firebase modular Web SDK. Copy `.env.example` to `.env.local` and fill in the public Web App configuration values from Firebase Console for the separate `deutsch-center-admin` project:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`

These Firebase Web App values are client configuration, not Admin SDK credentials. Never put service-account JSON, private keys, or server secrets in any `VITE_*` variable.

Install the dependency and run locally:

```bash
npm install
npm run dev
```

Google sign-in proves identity only. C2.1 verifies the Firebase ID Token on the server. Owner authorization and Firestore role lookup are not implemented yet; the current dashboard remains demo-only.

## Server-side ID token verification (C2.1)

- Pins the transitive `jwks-rsa` → `jose` dependency to `jose@4.15.9` via npm `overrides`. This avoids the CommonJS/ESM runtime loading failure observed in Vercel Functions with the newer ESM-only `jose@6` dependency. Keep this override until the upstream dependency chain is compatible with the deployed function bundler/runtime.

- Vercel Node.js Functions are placed under `api/`.
- `GET /api/auth/verify` accepts a Firebase ID Token in the `Authorization: Bearer <token>` header.
- The server verifies the token with Firebase Admin SDK against the configured Firebase project. It returns identity details only and explicitly reports `authorization: not_checked`.
- Set `FIREBASE_PROJECT_ID=deutsch-center-admin` in Vercel **Preview** environment. The API also falls back to the existing `VITE_FIREBASE_PROJECT_ID` value for the current Preview setup.
- The project ID is not a secret. No service-account private key or Firestore access is used in C2.1. Do not put private credentials in `VITE_*` variables.
- Firebase Admin SDK 14.x requires Node.js 22 or newer; the current Firebase Web SDK dependency tree requires Node.js 24.12 or newer. The existing Vercel project runtime is Node.js 26.x, so the repository leaves runtime selection to the Vercel project setting.
- Vite's `npm run dev` serves only the frontend. Verify the API through the Vercel Preview deployment (or `vercel dev`).
- A successful token verification is not Owner authorization. Do not enable privileged actions until the separate role-check stage is complete.
