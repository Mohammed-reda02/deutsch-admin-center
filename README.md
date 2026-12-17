# Deutsch Admin Center

لوحة إدارة مركزية لمشاريع Deutsch Spektrum:

- A1 — `Mohammed-reda02/spektrum-deutsch-a1`
- A2 — `Mohammed-reda02/spektrum-deutsch-a2`
- B1 — `Mohammed-reda02/deutsch-spektrum-b1`

## التقنية

- React + TypeScript
- Vite
- واجهة RTL باللغة العربية
- Vercel Preview API Functions
- Firebase Authentication + Firebase Admin SDK + Firestore

## التشغيل المحلي

يتطلب Node.js 24.12 أو أحدث؛ إعداد Vercel الحالي يستخدم Node.js 26.x.

```bash
npm install
npm run dev
npm run build
```

## حالة المرحلة الحالية

**Stage C2.2 — التحقق من صلاحية Owner على الخادم.**

- Google Sign-In يثبت هوية المستخدم عبر Firebase Authentication.
- الخادم يتحقق من Firebase ID Token باستخدام Firebase Admin SDK.
- كل تحقق إداري يقرأ `admins/{uid}` من Firestore على الخادم ويتطلب `role: owner` و`status: active`.
- تهيئة أول مالك تتم مرة واحدة فقط عبر `POST /api/auth/bootstrap-owner`، بعد مطابقة UID المحدد في إعدادات الخادم والتحقق من رمز التهيئة.
- سجل `system/adminBootstrap` يمنع إعادة تنفيذ التهيئة حتى لو حُذف سجل المالك لاحقًا.
- لا توجد صلاحية إدارية اعتمادًا على أول حساب Google يسجل الدخول.
- الواجهة ما زالت تعرض بيانات تجريبية؛ ربط محتوى A1/A2/B1 وعمليات التحرير والنشر لم يُنفذ بعد.
- لا يتم تعديل أي مشروع طلابي أو نشر أي محتوى.

التطوير مستمر على فرع `mvp`. لا يتم الدمج إلى `main` أو النشر Production دون موافقة منفصلة.

## إعدادات Firebase وVercel

إعدادات Web App العامة فقط هي التي تستخدم متغيرات `VITE_*`:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`

متغيرات الخادم المطلوبة في Vercel Preview:

- `FIREBASE_PROJECT_ID=deutsch-center-admin`
- `FIREBASE_SERVICE_ACCOUNT_JSON`: محتوى JSON كامل لحساب خدمة Firebase Admin SDK.
- `OWNER_BOOTSTRAP_UID`: UID لحساب Google المالك المقصود.
- `OWNER_BOOTSTRAP_SECRET`: سر عشوائي مؤقت يستخدم لتهيئة المالك مرة واحدة.

**مهم أمنيًا:**
- أضف متغيرات الخادم إلى Preview فقط في هذه المرحلة، ولا تضفها إلى Production أو Development.
- اجعل `FIREBASE_SERVICE_ACCOUNT_JSON` و`OWNER_BOOTSTRAP_SECRET` متغيرين حساسين إذا أتاح Vercel ذلك.
- لا تضع بيانات حساب الخدمة أو السر في أي متغير يبدأ بـ`VITE_`، ولا في GitHub أو ملفات الواجهة أو سجلات التشغيل.
- بعد نجاح تهيئة المالك والتحقق من ظهور لوحة الإدارة، احذف `OWNER_BOOTSTRAP_UID` و`OWNER_BOOTSTRAP_SECRET` من إعدادات Preview ثم أعد نشر Preview. يظل سجل Firestore الدائم مانعًا لإعادة التهيئة.
- لا تحذف `FIREBASE_SERVICE_ACCOUNT_JSON`؛ سيحتاجه الخادم لفحص صلاحية المالك.
- Firestore Rules لا تتغير في هذه المرحلة. صلاحيات Admin SDK تُقيّد صراحةً داخل API على الخادم.

## API

### `GET /api/auth/verify`

يستقبل Firebase ID Token في ترويسة `Authorization: Bearer <token>`. بعد التحقق من الرمز، يقرأ سجل المالك من Firestore ويعيد إحدى الحالات:

- `owner`: سجل موجود ودوره `owner` وحالته `active`.
- `bootstrap_required`: لا يوجد مالك أو سجل تهيئة، وUID مطابق لمتغير التهيئة.
- `denied`: المستخدم مسجل الدخول لكنه لا يملك صلاحية Owner.

### `POST /api/auth/bootstrap-owner`

- يقبل طلبًا من المستخدم الذي يطابق UID المحدد في `OWNER_BOOTSTRAP_UID` فقط.
- يتطلب `Authorization: Bearer <Firebase ID Token>` و`X-Owner-Bootstrap-Secret`.
- ينشئ `admins/{uid}` و`system/adminBootstrap` داخل Firestore transaction واحدة.
- يرفض أي محاولة لاحقة إذا كان سجل المالك أو علامة اكتمال التهيئة موجودًا.
- لا يرسل UID من المتصفح ولا يخزن السر في localStorage.

## توافق الاعتماديات

يتم تثبيت الاعتمادية الانتقالية `jwks-rsa → jose` على `jose@4.15.9` عبر npm overrides لتجنب مشكلة تحميل CommonJS/ESM التي ظهرت مع `jose@6` في Vercel Functions. أبقِ هذا التثبيت حتى يصبح مسار الاعتماديات متوافقًا مع runtime وbundler المستخدمين.

يستخدم المشروع Firebase Admin SDK 14.x؛ إعداد Vercel الحالي Node.js 26.x. واجهة Vite المحلية وحدها لا تشغل API routes؛ اختبرها عبر Vercel Preview أو `vercel dev`.
