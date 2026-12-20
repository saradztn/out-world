export function modelConfigured(value: string | undefined) {
  return Boolean(value && value.trim() && !value.startsWith("CONFIGURE_"));
}
