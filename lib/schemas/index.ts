import { z } from "zod";

export const themeIds = [
  "rose-dream", "galaxy", "midnight", "sakura", "dark-luxury", "ocean", "minimal-light", "sunset", "aurora",
] as const;

export const chatRequestSchema = z.object({
  conversationId: z.string().uuid().nullable(),
  content: z.string().trim().max(6000).optional().default(""),
  regenerateMessageId: z.string().uuid().optional(),
}).refine((value) => Boolean(value.regenerateMessageId) || value.content.length > 0, { path: ["content"] });

export const memorySchema = z.object({
  scope: z.enum(["private", "shared"]),
  category: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(140),
  content: z.string().trim().min(1).max(4000),
  consent: z.boolean().optional(),
}).strict();

export const letterSchema = z.object({
  title: z.string().trim().min(1).max(160),
  content: z.string().trim().min(1).max(12000),
  visibility: z.enum(["private", "shared"]),
  consent: z.boolean().optional(),
});

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}
