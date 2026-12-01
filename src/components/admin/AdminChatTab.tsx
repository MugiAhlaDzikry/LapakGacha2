"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";
import { ChatMessage } from "@/lib/supabase/database.types";
import type { ChatSessionSummary } from "@/lib/chat-store";

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function AdminChatTab() {
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const [replyText, setReplyText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  async function loadAllChats(showLoader = false) {
    if (showLoader) setIsLoading(true);
    try {
      const res = await fetch("/api/chat?all=true", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.sessions) && Array.isArray(data.messages)) {
        setSessions(data.sessions);
        setMessages(data.messages);
        setSelectedSessionId((prev) => {
          if (
            prev &&
            data.sessions.some(
              (s: ChatSessionSummary) => s.session_id === prev
            )
          ) {
            return prev;
          }
          return data.sessions[0]?.session_id || null;
        });
        setError(null);
      }
    } catch {
      setError("Gagal memuat daftar percakapan user.");
    } finally {
      if (showLoader) setIsLoading(false);
    }
  }

  useEffect(() => {
    loadAllChats(true);
    const interval = setInterval(() => loadAllChats(false), 3000);
    return () => clearInterval(interval);
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.session_id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  const activeMessages = useMemo(() => {
    if (!selectedSessionId) return [];
    return messages.filter((m) => m.session_id === selectedSessionId);
  }, [messages, selectedSessionId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages.length, selectedSessionId]);

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !selectedSessionId || isSending) return;

    setIsSending(true);
    setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: selectedSessionId,
          sender_role: "admin",
          sender_name: "Admin LapakGacha.id",
          message: trimmed,
          invoice_number: activeSession?.invoice_number || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.message) {
        setReplyText("");
        await loadAllChats(false);
      } else {
        setError(data?.error || "Gagal mengirim balasan.");
      }
    } catch {
      setError("Gangguan koneksi saat mengirim balasan.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#121215] p-4">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-400">
            LIVE CHAT SUPPORT
          </span>
          <h2 className="font-heading text-base font-bold text-zinc-50">
            Percakapan Admin &amp; User
          </h2>
        </div>
        <button
          type="button"
          onClick={() => loadAllChats(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-zinc-900 px-3 py-1.5 font-mono text-xs font-semibold text-zinc-200 hover:border-amber-500/50 hover:text-amber-400"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Segarkan Chat</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Daftar Sesi User */}
        <div className="lg:col-span-4 rounded-xl border border-white/[0.08] bg-[#121215] overflow-hidden flex flex-col max-h-[540px]">
          <div className="border-b border-white/[0.08] px-4 py-3">
            <span className="font-mono text-[11px] font-bold uppercase text-zinc-400">
              Daftar Percakapan ({sessions.length})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
            {isLoading && sessions.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-zinc-400">
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                <span>Memuat sesi chat...</span>
              </div>
            ) : sessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                Belum ada percakapan dari user.
              </div>
            ) : (
              sessions.map((sess) => {
                const isActive = sess.session_id === selectedSessionId;
                return (
                  <button
                    key={sess.session_id}
                    type="button"
                    onClick={() => setSelectedSessionId(sess.session_id)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      isActive
                        ? "bg-amber-500/[0.12] border-l-2 border-l-amber-500"
                        : "hover:bg-zinc-900/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-heading text-xs font-bold text-zinc-100">
                        {sess.user_name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                        {formatTime(sess.last_at)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-zinc-400">
                      {sess.last_sender_role === "admin" ? "Anda: " : ""}
                      {sess.last_message}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        {sess.message_count} pesan
                      </span>
                      {sess.invoice_number && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                          {sess.invoice_number}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Kolom Chat Aktif */}
        <div className="lg:col-span-8 rounded-xl border border-white/[0.08] bg-[#121215] overflow-hidden flex flex-col h-[540px]">
          {activeSession ? (
            <>
              <div className="flex items-center justify-between border-b border-white/[0.08] bg-zinc-950/60 px-4 py-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/15 text-amber-300">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-heading text-sm font-bold text-zinc-100">
                      {activeSession.user_name}
                    </h3>
                    <span className="font-mono text-[10px] text-zinc-400">
                      Session: {activeSession.session_id}
                      {activeSession.invoice_number
                        ? ` • Invoice: ${activeSession.invoice_number}`
                        : ""}
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-950/40">
                {activeMessages.map((msg) => {
                  const isAdmin = msg.sender_role === "admin";
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 ${
                        isAdmin ? "justify-end" : "justify-start"
                      }`}
                    >
                      {!isAdmin && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/15 text-amber-300">
                          <User className="h-3.5 w-3.5" />
                        </div>
                      )}

                      <div
                        className={`max-w-[78%] rounded-xl px-3.5 py-2.5 text-xs ${
                          isAdmin
                            ? "rounded-br-sm border border-emerald-500/30 bg-emerald-500/15 text-zinc-100"
                            : "rounded-bl-sm border border-white/[0.08] bg-zinc-900 text-zinc-100"
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-4">
                          <span
                            className={`font-mono text-[10px] font-bold ${
                              isAdmin ? "text-emerald-400" : "text-amber-300"
                            }`}
                          >
                            {isAdmin ? "Admin LapakGacha.id" : msg.sender_name}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {formatTime(msg.created_at)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {msg.message}
                        </p>
                      </div>

                      {isAdmin && (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                          <ShieldCheck className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendReply}
                className="flex items-center gap-2 border-t border-white/[0.08] bg-[#121215] p-3 shrink-0"
              >
                <input
                  type="text"
                  placeholder="Tulis balasan sebagai Admin..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  className="flex-1 min-h-[42px] rounded-lg border border-white/[0.12] bg-zinc-950 px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSending || !replyText.trim()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 font-heading text-xs font-bold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-50"
                >
                  {isSending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>Balas User</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-zinc-500">
              <MessageSquare className="h-8 w-8 text-zinc-600 mb-2" />
              <p className="text-xs">
                Pilih percakapan di sebelah kiri untuk membalas pesan user.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
