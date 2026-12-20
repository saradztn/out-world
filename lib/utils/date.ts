export function formatDateTime(value: string, locale = "ar-DZ") {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function truncate(value: string, max = 44) {
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
}
