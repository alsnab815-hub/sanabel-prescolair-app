# دليل النشر السحابي لتطبيق مؤسسة السنابل (Render + Supabase PostgreSQL)

هذا الدليل يشرح خطوة بخطوة كيفية نشر تطبيق **مؤسسة السنابل للتربية والتعليم الأولي** على منصة **Render** وربطه بقاعدة **PostgreSQL** المستضافة على **Supabase**، مع الحفاظ الكامل على الأمان، وتوافق العمل المحلي على **SQLite**.

---

## 1. التوزيع المعماري بين التطوير المحلي والإنتاج

| البيئة | قاعدة البيانات | الخادم | الكوكيز وHTTPS |
|---|---|---|---|
| **التطوير المحلي (الحاسوب)** | `SQLite` (`DB_DRIVER=sqlite` افتراضياً) | `127.0.0.1:3001` | HTTP محلي (`COOKIE_SECURE=false`) |
| **الإنتاج السحابي (Render)** | `PostgreSQL` على Supabase (`DB_DRIVER=postgres`) | `0.0.0.0:$PORT` | HTTPS إلزامي (`COOKIE_SECURE=true` + HSTS) |

---

## 2. التحقق الأمني قبل الرفع إلى GitHub

قبل ربط المستودع بـ Render، تأكد من النقاط التالية:

1. **عدم وجود أي أسرار في Git:** ملف [.gitignore](../.gitignore) يستبعد تلقائياً:
   - `.env` و`.env.*.local`
   - `data/*.sqlite` و`data/*.sqlite-wal` و`data/*.sqlite-shm`
   - `backups/`
2. **تدوير كلمة مرور قاعدة بيانات Supabase** (إن كُشفت سابقاً أثناء الإعداد) من:
   `Supabase Dashboard → Project Settings → Database → Reset database password`
3. **تغيير كلمة مرور حساب المدير** بعد الدخول الأول من داخل التطبيق، وضبط قيمة قوية في `SANABEL_ADMIN_PASSWORD` على Render.
4. **عدم وضع أي مفتاح `sb_secret`** في متغيرات الواجهة الأمامية أو في Git إطلاقاً.

---

## 3. خطوات إنشاء الخدمة على Render عبر `render.yaml`

1. ارفع المشروع إلى مستودع خاص (**Private Repository**) على GitHub.
2. سجّل الدخول إلى [Render Dashboard](https://dashboard.render.com).
3. اضغط **New +** ← اختر **Blueprint** (أو **Web Service** يدوياً).
4. اربط مستودع GitHub الخاص بالمشروع؛ سيتعرف Render تلقائياً على ملف [render.yaml](../render.yaml) بالإعدادات التالية:
   - **Runtime:** `Node 22.14.0`
   - **Region:** `Frankfurt (EU)` (الأقرب جغرافياً للمغرب ولسيرفر Supabase `eu-west-1`)
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm run start`
   - **Health Check Path:** `/api/health`
5. قبل الضغط على **Apply / Deploy**، أدخل المتغيرات السرية (المحددة بـ `sync: false`) في لوحة Render.

---

## 4. جدول متغيرات البيئة المطلوبة داخل لوحة Render

| المتغير | القيمة في الإنتاج (Render) | سري؟ | ملاحظات |
|---|---|---|---|
| `NODE_VERSION` | `22.14.0` | لا | مضبوط تلقائياً في `render.yaml` |
| `NODE_ENV` | `production` | لا | يفعّل ضوابط الإنتاج الصارمة |
| `HOST` | `0.0.0.0` | لا | إلزامي لقبول الاتصالات داخل حاوية Render |
| `DB_DRIVER` | `postgres` | لا | يفعّل قاعدة Supabase PostgreSQL ويمنع السقوط الصامت |
| `COOKIE_SECURE` | `true` | لا | يفرض `Secure; HttpOnly; SameSite=Lax` على كوكي الجلسة |
| `DATABASE_URL` | `postgresql://postgres.<REF>:<PASS>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres` | **نعم (سري)** | رابط **Session Pooler** (المنفذ `5432`) مع ترميز الرموز الخاصة في كلمة المرور |
| `SANABEL_ADMIN_PASSWORD` | *(كلمة مرور قوية من اختيار الإدارة)* | **نعم (سري)** | لا تُكتب في أي ملف داخل المشروع |
| `CORS_ALLOWED_ORIGINS` | `https://sanabel-preschool-app.onrender.com` | لا | أضف النطاق المخصص مفصولاً بفاصلة عند ربطه لاحقاً (بدون `*`) |
| `LOGIN_RATE_LIMIT_MAX` | `5` | لا | الحد الأقصى لمحاولات الدخول الفاشلة قبل الحظر المؤقت (`429`) |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | `900000` | لا | نافذة الحظر بالملي ثانية (15 دقيقة) |
| `LOGIN_RATE_LIMIT_IP_MAX` | `25` | لا | الحد الأقصى للمحاولات الفاشلة من نفس عنوان IP |
| `PG_POOL_MAX` | `10` | لا | عدد اتصالات مجمع `pg` |

*(ملاحظة: متغير `PORT` يضبطه Render تلقائياً ولا داعي لإضافته يدوياً).*

---

## 5. قائمة التحقق بعد النشر (المرحلة السادسة)

بعد حصولك على الرابط الرسمي من Render (`https://<your-app>.onrender.com`):

1. افتح `https://<your-app>.onrender.com/api/health` وتأكد من عودة `{ "ok": true, "institution": "Institution Al-Sanabel" }`.
2. تأكد من عمل الرابط عبر **HTTPS** وظهور ترويسات الأمان (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
3. اختبر تسجيل الدخول بحساب **الإدارة** وتأكد من تفعيل كوكي الجلسة بوسم `Secure; HttpOnly; SameSite=Lax`.
4. اختبر دخول **مربية/أستاذ** وتأكد من ظهور أقسامه وتخصصه فقط، واختبر دخول **ولي أمر** وتأكد من ظهور طفله فقط.
5. اختبر حفظ تقييم جديد وتنزيل **تقرير PDF الرسمي**.
6. اختبر زر **«تصدير نسخة احتياطية (JSON)»** من إعدادات المؤسسة وتأكد من نجاح التنزيل وبصمة `SHA-256`.
7. تأكد من حظر المسارات الحساسة (`/.env`، `/backups/`، `/data/sanabel.sqlite`) برمز `403`.
