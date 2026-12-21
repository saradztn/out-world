export function apiError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export function friendlyDatabaseError(message: string) {
  if (message.includes("room_full")) return "الغرفة ممتلئة؛ عدد المشاهدين فيها شخصان فقط.";
  if (message.includes("room_not_found_or_expired") || message.includes("room_expired")) return "ما لقيناش الغرفة، يمكن انتهت صلاحيتها.";
  if (message.includes("room_membership_required")) return "لازم تدخل الغرفة أولاً.";
  if (message.includes("host_controls_only")) return "مضيف الغرفة وحده يقدر يدير هذا التغيير.";
  if (message.includes("both_participants_must_be_ready")) return "نستنّاو حتى يكون الطرفان جاهزين.";
  if (message.includes("guest_session_required")) return "جلسة الضيف غير جاهزة؛ أعد المحاولة.";
  return "ما قدرناش نكملوا الطلب. جرّب مرة أخرى بعد قليل.";
}
