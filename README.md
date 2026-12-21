# TOGETHER 🍿

**بعيدين عن بعض، لكن نتفرجو مع بعض ❤️**

تطبيق سينما خاصة لشخصين: جلسة ضيف مجهولة، رمز غرفة، مشغل YouTube الرسمي، مزامنة حالة المشغل، Presence/Broadcast خاصان بالغرفة، ودردشة مباشرة. لا يوجد تسجيل بالبريد أو كلمة مرور، ولا ينزّل الموقع فيديوهات YouTube أو يعيد بثها.

## ما يعمل في هذه النسخة

- واجهة ترحيب سينمائية، إنشاء غرفة أو الانضمام برمز من 8 أرقام، وتحديد اسم العرض Raouf أو Asia أو اسم قصير آخر.
- تسجيل دخول ضيف عبر Supabase Anonymous Auth؛ رمز الغرفة يضيف الجلسة كعضو لكنه ليس بديلاً عن جلسة Supabase.
- الغرفة محدودة بمضيف وضيف، مع انتهاء افتراضي بعد 4 ساعات، Rate Limit لمحاولات الرموز، RLS، وتحقق عضوية من الخادم وقاعدة البيانات.
- قبول روابط YouTube الرسمية `watch`, `youtu.be`, `shorts`, `embed`, و`live` فقط، والتحقق من Video ID قبل التحميل.
- مشغل IFrame API الرسمي وتحكم مخصص: تشغيل/إيقاف، تقديم/رجوع 10 ثوانٍ، شريط التقدم، الصوت، السرعة، ملء الشاشة ووضع السينما.
- `WatchSyncEngine` مستقل لقبول نسخ الحالة المتسلسلة، تجاهل التكرار، تصحيح الانحراف، ورسائل تحكم موثقة عبر RPC. Buffering يوقف الغرفة، ويجري استئناف بعد جاهزية الاثنين وعدّ تنازلي قصير.
- Broadcast خاص للتحكم والدردشة والتفاعلات، Presence للمشاركين المتصلين، وسجل دردشة محفوظ بسياسات RLS.
- عشرة ثيمات محلية، تفضيلات مضيف، مشاركة الرمز/الرابط، إرشاد Landscape اختياري وقفل اتجاه/Fullscreen عند دعم المتصفح.
- manifest وService Worker وواجهة Offline احتياطية للتثبيت كتطبيق. **لا** يعني ذلك تشغيل YouTube بلا إنترنت.

## متطلبات قبل التشغيل

1. Node.js 20.9+ وnpm.
2. مشروع Supabase. فعّل **Authentication → Sign In / Providers → Anonymous Sign-ins**.
3. أضف متغيرات `.env.local` من `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (مفتاح النشر العام الجديد أو anon key لمشروعك، مع RLS؛ ليس Service Role)
   - `NEXT_PUBLIC_APP_NAME` اختياري لتغيير اسم المنتج، و`NEXT_PUBLIC_APP_URL` للرابط الأساسي إذا لزم. لا يحتاج التطبيق إلى مفتاح Service Role لأن عمليات الغرف تعمل بجلسة الضيف الموثّقة.
4. شغّل migration `supabase/migrations/202612200004_together_watch_rooms.sql` في Supabase SQL Editor. لا تضع أي مفاتيح في SQL أو Git.
5. تأكد أن سياسات Realtime الخاصة بجدول `realtime.messages` مسموح تطبيقها في مشروع Supabase، وأن Broadcast/Presence مفعّلان. تعمل القنوات كـ private channels وتتطلب عضوية الغرفة.

```bash
npm ci
cp .env.example .env.local
# عبّئ القيم في .env.local محلياً فقط
npm run dev
```

## نشر Vercel

- اربط المستودع بمشروع Vercel واضبط Root Directory على جذر المشروع.
- أضف `NEXT_PUBLIC_SUPABASE_URL` و`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` إلى بيئات Preview وProduction؛ لا تستخدم مفتاح Service Role في المتصفح.
- أضف `NEXT_PUBLIC_APP_NAME` عند تغيير اسم المنتج. اختر النطاق/اسم الرابط من **Vercel → Project → Settings → Domains**؛ اسم النطاق يخضع لتوفره وإعدادات DNS.
- أعد النشر بعد تغيير Environment Variables.

## Supabase schema وRLS

Migration الجديدة تنشئ `watch_rooms`, `watch_room_participants`, `watch_room_events`, `watch_room_messages`، وفهارسها وسياسات RLS ووظائف `create_watch_room`, `join_watch_room`, `watch_room_control`, `send_watch_room_message`, `leave_watch_room`, و`is_watch_room_member`، مع حدود لمحاولات الانضمام والرسائل. كل عملية حساسة تتطلب جلسة مستخدم وعضوية غرفة. لا يستخدم التطبيق مفتاح Supabase الإداري. رمز الغرفة يسمح بطلب الانضمام فقط؛ صلاحيات التحكم تُتحقق بعد انضمام Auth user. حذف الغرف المنتهية تلقائياً يحتاج مهمة مجدولة في Supabase (مثل pg_cron)؛ حتى إعدادها لا تسمح الـ API بالدخول بعد انتهاء الغرفة.

المخططات الأقدم في `supabase/migrations/202612200001`–`003` تاريخية للنموذج السابق، ولم تعد صفحاتها أو واجهاتها ضمن التطبيق. المشروع يستخدم migration `004` لإضافة نظام الغرف إلى قاعدة Supabase نفسها. لا تحذف سجلات migrations مطبّقة من مشروع Supabase؛ شغّل `004` فقط على القاعدة الموجودة.

## حدود دعم المتصفح / YouTube

- يفرض YouTube سياسات التضمين والقيود الجغرافية/العمرية؛ إن رفض مالك الفيديو التضمين يعرض المشغل رسالة واضحة ولا يحاول تجاوزها.
- Autoplay وFullscreen وScreen Orientation تخضع لمتصفح المستخدم وتفاعل المستخدم. على الهاتف تظهر إرشادات، ولا يُدّعى قفل الاتجاه إذا لم يسمح به الجهاز.
- حالة المشاهدة لها مصدر متسلسل في Postgres وبث فوري بين المشاركين؛ التأخير الفعلي يتأثر باتصال الطرفين وشبكة Realtime. يصحح العميل الانحراف دورياً ولا يرسل تحديثات كل إطار.
- توليد خلفيات AI، Web Push، QR، PiP، تاريخ المشاهدة، والإشعارات الصوتية ليست مفعلة في هذه النسخة. `.env.example` يحجز متغيرات مزود الصور فقط؛ لا يرسل التطبيق بيانات لمزود صور ولا يدّعي توليدها. ثيمات CSS الجاهزة تعمل دون AI.
- رسائل الدردشة تُحفظ طوال عمر الغرفة؛ يمكن إعداد حذف دوري للغرف المنتهية وسجلاتها وفق سياسة الاحتفاظ المطلوبة.

## فحوص المشروع

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

اختبارات المشروع والفحص المحلي لا يثبتان اتصال Supabase الحقيقي أو توفر YouTube أو أداء جهازين. يلزم تطبيق migration وإعداد Anonymous Auth ومتغيرات البيئة ثم تجربة مستخدمين/متصفحين مستقلين للتحقق من Realtime فعلياً.
