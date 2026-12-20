"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check, Copy, Heart, Info, LoaderCircle, Menu,
  MessageCircle, MoreHorizontal, Plus, Search, Send, Sparkles, Trash2, X, RefreshCw,
} from "lucide-react";
import type { ChatMessage, Conversation, Member } from "@/types/app";
import { formatDateTime } from "@/lib/utils/date";
import { useTheme } from "@/components/ui/theme-provider";

type StreamEvent =
  | { type: "meta"; conversationId: string; userMessage: ChatMessage | null; regeneratedMessageId?: string | null }
  | { type: "token"; text: string }
  | { type: "done"; message: ChatMessage | null; partial: boolean; saved: boolean }
  | { type: "error"; message: string };

const starterMessages = [
  "واش راك داير اليوم؟",
  "حكيلّي على حاجة فرحاتك هاد الأيام",
  "نحتاج غير نهدر شوية…",
];

export function ChatClient({ member }: { member: Member }) {
  const { preferences } = useTheme();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [value, setValue] = useState("");
  const [search, setSearch] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [infoOpen, setInfoOpen] = useState(false);
  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const skipNextMessageLoad = useRef(false);
  const filteredConversations = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ar");
    if (!query) return conversations;
    return conversations.filter((item) => item.title.toLocaleLowerCase("ar").includes(query));
  }, [conversations, search]);

  const loadConversations = useCallback(async (preferLatest = false) => {
    setLoadingConversations(true);
    try {
      const response = await fetch("/api/conversations", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو المحادثات.");
      const items = (data.conversations ?? []) as Conversation[];
      setConversations(items);
      if (preferLatest && items[0]) setConversationId(items[0].id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو المحادثات.");
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  const loadMessages = useCallback(async (id: string) => {
    setLoadingMessages(true);
    try {
      const response = await fetch(`/api/conversations/${id}/messages`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو الرسائل.");
      setMessages((data.messages ?? []) as ChatMessage[]);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو الرسائل.");
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/conversations", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "ما قدرناش نجيبو المحادثات.");
        if (!active) return;
        const items = (data.conversations ?? []) as Conversation[];
        setConversations(items);
        if (items[0]) setConversationId(items[0].id);
      })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "ما قدرناش نجيبو المحادثات."); })
      .finally(() => { if (active) setLoadingConversations(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (conversationId) {
      if (skipNextMessageLoad.current) { skipNextMessageLoad.current = false; return; }
      void loadMessages(conversationId);
    }
  }, [conversationId, loadMessages]);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: preferences.settings.reduceMotion ? "auto" : "smooth", block: "end" });
  }, [messages, sending, preferences.settings.reduceMotion]);

  function newConversation() {
    if (sending) return;
    setConversationId(null);
    setMessages([]);
    setValue("");
    setError("");
    setMobileListOpen(false);
    textareaRef.current?.focus();
  }

  function addLocalMessage(message: ChatMessage) {
    setMessages((current) => [...current, message]);
  }

  async function consumeStream(response: Response, optimisticAssistantId: string, optimisticUserId?: string) {
    if (!response.body) throw new Error("الاتصال انقطع قبل ما يوصل الرد.");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let shouldReload = false;
    let currentConversationId = conversationId;

    const processBlock = (block: string) => {
      const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
      if (!data) return;
      let event: StreamEvent;
      try { event = JSON.parse(data) as StreamEvent; } catch { return; }
      if (event.type === "meta") {
        currentConversationId = event.conversationId;
        if (event.conversationId !== conversationId) skipNextMessageLoad.current = true;
        setConversationId(event.conversationId);
        if (event.userMessage && optimisticUserId) {
          const saved = event.userMessage;
          setMessages((current) => current.map((item) => item.id === optimisticUserId ? saved : item));
        }
        if (event.regeneratedMessageId) {
          setMessages((current) => current.filter((item) => item.id !== event.regeneratedMessageId));
        }
        shouldReload = true;
      } else if (event.type === "token") {
        setMessages((current) => current.map((item) => item.id === optimisticAssistantId ? { ...item, content: item.content + event.text } : item));
      } else if (event.type === "done") {
        if (event.message) {
          setMessages((current) => current.map((item) => item.id === optimisticAssistantId ? event.message! : item));
          shouldReload = true;
        } else if (!event.saved) {
          setError("الرد بان، بصح ما قدرناش نحفظوه. انسخو قبل ما تخرج.");
        }
      } else if (event.type === "error") {
        setMessages((current) => current.filter((item) => item.id !== optimisticAssistantId));
        setError(event.message);
      }
    };

    while (true) {
      const { value: chunk, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(chunk, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) processBlock(block);
    }
    buffer += decoder.decode();
    if (buffer.trim()) processBlock(buffer);
    try { reader.releaseLock(); } catch { /* already released */ }
    if (shouldReload && currentConversationId) {
      await Promise.all([loadConversations(), loadMessages(currentConversationId)]);
    }
  }

  async function sendMessage(text = value) {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError("");
    setValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    const localConversationId = conversationId;
    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    const now = new Date().toISOString();
    addLocalMessage({ id: userId, conversation_id: localConversationId ?? "pending", sender_type: "user", content, is_partial: false, created_at: now });
    addLocalMessage({ id: assistantId, conversation_id: localConversationId ?? "pending", sender_type: "assistant", content: "", is_partial: false, created_at: new Date().toISOString() });
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: localConversationId, content }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setMessages((current) => current.filter((item) => item.id !== userId && item.id !== assistantId));
        throw new Error(result.error ?? "المحادثة مش متاحة مؤقتاً.");
      }
      await consumeStream(response, assistantId, userId);
    } catch (caught) {
      setMessages((current) => current.filter((item) => item.id !== assistantId));
      setError(caught instanceof Error ? caught.message : "صار مشكل صغير في الاتصال، جرّب مرة أخرى.");
    } finally {
      setSending(false);
    }
  }

  async function regenerate(message: ChatMessage) {
    if (!conversationId || sending) return;
    setSending(true);
    setError("");
    const assistantId = crypto.randomUUID();
    addLocalMessage({ id: assistantId, conversation_id: conversationId, sender_type: "assistant", content: "", is_partial: false, created_at: new Date().toISOString() });
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, content: "", regenerateMessageId: message.id }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setMessages((current) => current.filter((item) => item.id !== assistantId));
        throw new Error(result.error ?? "ما قدرناش نعاودوا الرد.");
      }
      await consumeStream(response, assistantId);
    } catch (caught) {
      setMessages((current) => current.filter((item) => item.id !== assistantId));
      setError(caught instanceof Error ? caught.message : "ما قدرناش نعاودوا الرد.");
      if (conversationId) await loadMessages(conversationId);
    } finally {
      setSending(false);
    }
  }

  async function deleteMessage(message: ChatMessage) {
    if (sending) return;
    const response = await fetch(`/api/messages/${message.id}`, { method: "DELETE" });
    if (!response.ok) { setError("ما قدرناش نمسحوا الرسالة."); return; }
    setMessages((current) => current.filter((item) => item.id !== message.id));
  }

  async function copyMessage(message: ChatMessage) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setTimeout(() => setCopiedId(null), 1400);
    } catch { setError("ما قدرناش ننسخوا النص."); }
  }

  async function renameConversation(item: Conversation) {
    setOpenMenu(null);
    const title = window.prompt("اسم جديد للمحادثة", item.title)?.trim();
    if (!title || title === item.title) return;
    const response = await fetch(`/api/conversations/${item.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }),
    });
    if (!response.ok) { setError("ما قدرناش نبدلوا الاسم."); return; }
    setConversations((current) => current.map((conversation) => conversation.id === item.id ? { ...conversation, title } : conversation));
  }

  async function deleteConversation(item: Conversation) {
    setOpenMenu(null);
    if (!window.confirm(`تمسح محادثة «${item.title}»؟`)) return;
    const response = await fetch(`/api/conversations/${item.id}`, { method: "DELETE" });
    if (!response.ok) { setError("ما قدرناش نمسحوا المحادثة."); return; }
    setConversations((current) => current.filter((conversation) => conversation.id !== item.id));
    if (conversationId === item.id) { setConversationId(null); setMessages([]); }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendMessage();
    }
  }

  const currentTitle = conversations.find((item) => item.id === conversationId)?.title ?? "محادثة جديدة";

  const conversationList = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <div><p className="text-xs text-muted">مساحتكم الخاصة</p><h2 className="mt-1 text-base font-semibold">محادثاتنا</h2></div>
        <button onClick={newConversation} disabled={sending} aria-label="محادثة جديدة" className="focus-ring grid h-9 w-9 place-items-center rounded-xl bg-accent text-white transition hover:bg-accent-strong disabled:opacity-50"><Plus size={18} /></button>
      </div>
      <div className="px-3 pb-3">
        <label className="relative block">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="دور على محادثة…" className="focus-ring h-10 w-full rounded-xl border border-line bg-background/65 pr-9 pl-3 text-xs outline-none placeholder:text-muted/70" />
        </label>
      </div>
      <div className="chat-scroll min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
        {loadingConversations ? (
          <div className="space-y-2 p-2">{[1, 2, 3].map((item) => <div key={item} className="h-[58px] animate-pulse rounded-xl bg-accent-soft/50" />)}</div>
        ) : filteredConversations.length ? filteredConversations.map((item) => (
          <div key={item.id} className={`group relative flex items-center rounded-xl transition ${conversationId === item.id ? "bg-accent-soft/85" : "hover:bg-surface-raised"}`}>
            <button onClick={() => { setConversationId(item.id); setMobileListOpen(false); }} disabled={sending} className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 text-right disabled:opacity-60">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${conversationId === item.id ? "bg-white/70 text-accent" : "bg-background text-muted"}`}><MessageCircle size={15} /></span>
              <span className="min-w-0 flex-1"><span className={`block truncate text-xs ${conversationId === item.id ? "font-semibold text-accent-strong" : "text-ink"}`}>{item.title}</span><span className="mt-1 block text-[.62rem] text-muted">{formatDateTime(item.updated_at)}</span></span>
            </button>
            <button onClick={() => setOpenMenu(openMenu === item.id ? null : item.id)} className="focus-ring ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted opacity-70 hover:bg-surface-raised hover:text-ink sm:opacity-0 sm:group-hover:opacity-100" aria-label="خيارات المحادثة"><MoreHorizontal size={16} /></button>
            {openMenu === item.id && <div className="glass-panel absolute left-2 top-10 z-20 w-40 rounded-xl p-1.5 shadow-lg">
              <button onClick={() => void renameConversation(item)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs hover:bg-accent-soft"><PenLineIcon /> إعادة تسمية</button>
              <button onClick={() => void deleteConversation(item)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-rose-700 hover:bg-rose-50"><Trash2 size={14} /> حذف المحادثة</button>
            </div>}
          </div>
        )) : (
          <div className="px-4 py-8 text-center text-xs leading-6 text-muted">{search ? "ما لقيناش محادثة بهذا الاسم." : "مازال ما كاين حتى محادثة."}<br />ابداو وحدة جديدة.</div>
        )}
      </div>
      <div className="border-t border-line px-4 py-3 text-[.65rem] leading-5 text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#83a38a]" /> المحادثات محفوظة لحساب {member.display_name} فقط</span>
      </div>
    </div>
  );

  return (
    <section className="relative grid min-h-[calc(100svh-190px)] flex-1 grid-cols-1 overflow-hidden rounded-[1.65rem] border border-line bg-surface/75 shadow-[0_12px_45px_rgba(59,38,43,.06)] md:h-[calc(100svh-158px)] md:min-h-[540px] md:grid-cols-[280px_minmax(0,1fr)]">
      <aside className="hidden min-h-0 border-l border-line bg-surface/60 md:block">{conversationList}</aside>
      {mobileListOpen && <>
        <button onClick={() => setMobileListOpen(false)} className="fixed inset-0 z-40 bg-[#1c1418]/30 backdrop-blur-[2px] md:hidden" aria-label="إغلاق القائمة" />
        <aside className="glass-panel fixed inset-x-3 bottom-[82px] top-[86px] z-50 overflow-hidden rounded-[1.5rem] shadow-2xl md:hidden">{conversationList}</aside>
      </>}

      <div className="flex min-h-0 min-w-0 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-surface/55 px-3.5 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button onClick={() => setMobileListOpen(true)} className="focus-ring grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line text-muted md:hidden" aria-label="عرض المحادثات"><Menu size={17} /></button>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[1.1rem] bg-accent-soft text-accent"><Heart size={18} /></span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold sm:text-base">{currentTitle}</h1>
              <div className="mt-1 flex items-center gap-1.5 text-[.65rem] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-[#82a28b]" /> آسيا · محاكاة بأسلوبها
              </div>
            </div>
          </div>
          <div className="relative flex items-center gap-1.5">
            <button onClick={() => setInfoOpen((open) => !open)} className="focus-ring grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-accent-soft hover:text-accent" aria-label="معلومات عن المحاكاة"><Info size={17} /></button>
            <button onClick={newConversation} disabled={sending} className="focus-ring hidden h-9 items-center gap-2 rounded-xl border border-line px-3 text-xs font-medium text-muted transition hover:bg-surface-raised sm:flex"><Plus size={15} /> جديد</button>
            {infoOpen && <div className="glass-panel absolute left-0 top-11 z-30 w-[min(290px,82vw)] rounded-2xl p-4 text-xs leading-6 shadow-xl">
              <div className="mb-2 flex items-center gap-2 font-semibold"><Sparkles size={15} className="text-accent" /> للتوضيح برك</div>
              هذي شخصية ذكاء اصطناعي تحاكي أسلوب آسيا، ماشي آسيا الحقيقية. ما نختلقوش ذكريات، ونستعملو غير الذكريات المسموح بها.
            </div>}
          </div>
        </header>

        <div className={`chat-scroll min-h-0 flex-1 overflow-y-auto px-3 py-5 sm:px-6 sm:py-7 chat-wallpaper-${preferences.settings.chatWallpaper ?? "plain"}`}>
          {loadingMessages ? (
            <div className="mx-auto max-w-2xl space-y-4"><div className="h-14 w-3/4 animate-pulse rounded-2xl bg-surface" /><div className="mr-auto h-20 w-2/3 animate-pulse rounded-2xl bg-accent-soft/70" /><div className="h-14 w-1/2 animate-pulse rounded-2xl bg-surface" /></div>
          ) : messages.length === 0 ? (
            <div className="flex min-h-full flex-col items-center justify-center py-8 text-center">
              <div className="relative grid h-[84px] w-[84px] place-items-center rounded-[2rem] border border-accent/15 bg-surface/80 shadow-sm">
                <span className="absolute inset-2 rounded-[1.4rem] border border-accent/10" />
                <Heart size={30} className="text-accent" strokeWidth={1.5} />
                <span className="absolute -left-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-[#f1e5d9] text-[#b3805a]"><Sparkles size={13} /></span>
              </div>
              <p className="mt-5 text-xs font-medium tracking-wide text-accent">محادثة بينك وبين محاكاة أسلوب آسيا</p>
              <h2 className="mt-2 text-2xl font-semibold sm:text-[1.8rem]">واش حاب تحكي؟</h2>
              <p className="mt-2 max-w-sm text-xs leading-6 text-muted">ابدأ بكلمة، سؤال، ولا غير فضفضة. ما كاين حتى طريقة صحّ ولا غالطة.</p>
              <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                {starterMessages.map((starter) => <button key={starter} disabled={sending} onClick={() => void sendMessage(starter)} className="focus-ring rounded-full border border-line bg-surface/75 px-3.5 py-2.5 text-xs text-muted transition hover:border-accent/30 hover:bg-accent-soft/75 hover:text-accent-strong disabled:opacity-50">{starter}</button>)}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5">
              <AnimatePresence initial={false}>
                {messages.map((message) => <MessageBubble key={message.id} message={message} memberName={member.display_name} onCopy={copyMessage} copied={copiedId === message.id} onDelete={deleteMessage} onRegenerate={regenerate} sending={sending} />)}
              </AnimatePresence>
              {sending && <div className="mr-auto flex items-center gap-2 rounded-2xl rounded-br-md border border-line bg-surface/90 px-4 py-3 text-xs text-muted shadow-sm"><span className="flex gap-1"><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-.25s]"/><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent [animation-delay:-.12s]"/><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent"/></span>نخمّم في الرد…</div>}
              <div ref={bottomRef} />
            </div>
          )}
          {error && <div role="status" className="sticky bottom-1 mx-auto mt-4 flex max-w-[700px] items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/95 px-3.5 py-2.5 text-xs leading-5 text-rose-800 shadow-sm"><span>{error}</span><button onClick={() => setError("")} aria-label="إخفاء" className="shrink-0"><X size={14} /></button></div>}
        </div>

        <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }} className="shrink-0 border-t border-line bg-surface/90 px-3 py-3 sm:px-5 sm:py-4">
          <div className="mx-auto flex max-w-[860px] items-end gap-2 rounded-[1.35rem] border border-line bg-surface-raised/95 p-2 shadow-[0_5px_20px_rgba(57,34,41,.05)] focus-within:border-accent/35 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_8%,transparent)]">
            <button type="button" onClick={() => setValue((current) => `${current}${current ? " " : ""}😊`)} className="focus-ring mb-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-accent-soft hover:text-accent" aria-label="إضافة ابتسامة"><span className="text-[1.1rem]">☺</span></button>
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(event) => { setValue(event.target.value); event.currentTarget.style.height = "auto"; event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 144)}px`; }}
              onKeyDown={handleKeyDown}
              placeholder="اكتب واش في بالك…"
              rows={1}
              maxLength={6000}
              disabled={sending}
              className="max-h-36 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-sm leading-6 outline-none placeholder:text-muted/70 disabled:opacity-70"
            />
            <button type="submit" disabled={!value.trim() || sending} className="focus-ring mb-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-white shadow-sm transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:bg-accent/35">
              {sending ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={17} className="-translate-x-0.5" />}
            </button>
          </div>
          <p className="mt-2 text-center text-[.62rem] text-muted/80">محادثة مولّدة بالذكاء الاصطناعي · الرسائل محفوظة في حسابك الخاص</p>
        </form>
      </div>
    </section>
  );
}

function MessageBubble({
  message,
  memberName,
  onCopy,
  copied,
  onDelete,
  onRegenerate,
  sending,
}: {
  message: ChatMessage;
  memberName: string;
  onCopy: (message: ChatMessage) => void;
  copied: boolean;
  onDelete: (message: ChatMessage) => void;
  onRegenerate: (message: ChatMessage) => void;
  sending: boolean;
}) {
  const isUser = message.sender_type === "user";
  const pending = message.id.startsWith("pending-");
  const canAct = !pending && Boolean(message.content);
  return (
    <motion.article
      initial={{ opacity: 0, y: 10, scale: .99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -5 }}
      transition={{ duration: .24 }}
      className={`group flex w-full items-start gap-2.5 ${isUser ? "flex-row" : "flex-row-reverse"}`}
    >
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-semibold ${isUser ? "bg-[#e7edf5] text-[#55759b]" : "bg-accent-soft text-accent"}`}>
        {isUser ? memberName.slice(0, 1) : <Heart size={14} />}
      </span>
      <div className={`flex max-w-[min(88%,680px)] flex-col ${isUser ? "items-start" : "items-end"}`}>
        <div className={`mb-1.5 flex items-center gap-2 px-1 text-[.63rem] text-muted ${isUser ? "flex-row" : "flex-row-reverse"}`}>
          <span>{isUser ? memberName : "آسيا · محاكاة"}</span>
          <time>{formatDateTime(message.created_at)}</time>
        </div>
        <div dir="auto" className={`markdown-body w-fit max-w-full rounded-[1.35rem] px-4 py-3 text-sm leading-7 shadow-[0_3px_14px_rgba(45,30,35,.035)] ${isUser ? "rounded-tr-md bg-accent text-white [&_a]:text-white [&_code]:bg-white/15 [&_pre]:bg-black/15" : "rounded-tl-md border border-line bg-surface-raised text-ink"}`}>
          {message.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown> : <span className="flex min-h-5 min-w-12 items-center gap-1 text-muted"><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent"/><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent/70 [animation-delay:.15s]"/><i className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent/40 [animation-delay:.3s]"/></span>}
          {message.is_partial && <span className="mt-2 block text-[.62rem] opacity-70">الرد وقف قبل ما يكمل</span>}
        </div>
        {canAct && <div className={`mt-1 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 ${isUser ? "flex-row" : "flex-row-reverse"}`}>
          <button onClick={() => onCopy(message)} className="focus-ring inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[.62rem] text-muted hover:bg-surface-raised hover:text-ink" title="نسخ الرسالة">{copied ? <Check size={13} /> : <Copy size={13} />}{copied && "تنسخت"}</button>
          <button onClick={() => onDelete(message)} disabled={sending} className="focus-ring grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40" title="حذف الرسالة"><Trash2 size={13} /></button>
          {!isUser && <button onClick={() => onRegenerate(message)} disabled={sending} className="focus-ring inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[.62rem] text-muted hover:bg-accent-soft hover:text-accent-strong disabled:opacity-40" title="توليد رد آخر"><RefreshCw size={13} /> رد ثاني</button>}
        </div>}
      </div>
    </motion.article>
  );
}

function PenLineIcon() {
  return <span className="text-[.85rem]">✎</span>;
}
