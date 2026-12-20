const months = ["", "جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

export function formatBirthday(day: number | null, month: number | null, year: number | null) {
  if (!day || !month) return "ما زال ما تحددش";
  return `${day} ${months[month] ?? ""}${year ? ` ${year}` : ""}`;
}
