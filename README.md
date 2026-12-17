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

يتطلب Node.js 18 أو أحدث:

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

**Stage B — واجهة أولية ببيانات تجريبية فقط.**

- لا يوجد اتصال فعلي بـ Firebase أو GitHub.
- لا يوجد تسجيل دخول أو صلاحيات مفعّلة بعد.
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

Google sign-in proves identity only. It does not grant Owner permissions; server-side authorization is a later stage. Do not treat the current demo dashboard as protected admin functionality.
