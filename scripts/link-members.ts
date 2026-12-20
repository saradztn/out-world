import { config as loadEnv } from "dotenv";
import { createClient } from "@supabase/supabase-js";

loadEnv({ path: ".env.local" });

const [raoufId, asiaId] = process.argv.slice(2);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey || serviceKey === "SET_LOCALLY") {
  console.error("أضف رابط Supabase ومفتاح Service Role إلى .env.local (محلياً فقط). لا ترسلهما في المحادثة.");
  process.exit(1);
}
if (!raoufId || !asiaId || !uuidPattern.test(raoufId) || !uuidPattern.test(asiaId) || raoufId === asiaId) {
  console.error("الاستخدام: npm run link:members -- <RAOUF_AUTH_UUID> <ASIA_AUTH_UUID>");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

async function main() {
  for (const id of [raoufId, asiaId]) {
    const { data, error } = await admin.auth.admin.getUserById(id);
    if (error || !data.user) throw new Error("أحد معرّفات Auth غير موجود في هذا المشروع.");
  }

  const { error: memberError } = await admin.from("members").upsert([
    { user_id: raoufId, persona_id: "raouf", display_name: "رؤوف", is_admin: true },
    { user_id: asiaId, persona_id: "asia", display_name: "آسيا", is_admin: true },
  ], { onConflict: "user_id" });
  if (memberError) throw memberError;

  const { error: profileError } = await admin.from("profiles").upsert([
    {
      user_id: raoufId,
      birthday_day: null,
      birthday_month: null,
      birthday_year: null,
      location_label: "الجزائر العاصمة · الجي",
      profile_data: { age: 18, location: "الجزائر، العاصمة، الجي", special_expressions: ["ختككك"] },
    },
    {
      user_id: asiaId,
      birthday_day: 5,
      birthday_month: 1,
      birthday_year: null,
      location_label: null,
      profile_data: {
        age: 18,
        friends: [{ name: "نرجس" }, { name: "ملاك", origin: "الوادي" }],
        special_expressions: ["مبوقل", "منحرفي"],
        privacy_note: "تفاصيل الأصدقاء تبقى خاصة ولا تُستعمل إلا إذا كانت المشاركة مناسبة ومأذوناً بها.",
      },
    },
  ], { onConflict: "user_id" });
  if (profileError) throw profileError;

  const { error: preferencesError } = await admin.from("user_preferences").upsert([
    { user_id: raoufId, theme: "rose-dream", mode: "light", language: "ar", settings: {} },
    { user_id: asiaId, theme: "sakura", mode: "light", language: "ar", settings: {} },
  ], { onConflict: "user_id" });
  if (preferencesError) throw preferencesError;

  console.log("تم ربط الحسابين بالشخصيتين وتجهيز ملفّي البداية والإعدادات.");
  console.log("تم تعيين الحسابين كمالكين لإعدادات OUR WORLD؛ لا تُطبع كلمات السر أو المفاتيح.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "خطأ غير معروف";
  console.error(`تعذر الربط: ${message}`);
  process.exitCode = 1;
});
