"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  QrCode,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { ChatMessage } from "@/lib/supabase/database.types";
import {
  ADMIN_TELEGRAM_DISPLAY,
  ADMIN_TELEGRAM_PHONE,
  ADMIN_WHATSAPP_PLUS,
  ADMIN_WHATSAPP_RAW,
  DEFAULT_TELEGRAM_BOT_USERNAME,
  WHATSAPP_QUICK_TEMPLATES,
  buildAdminTelegramUrl,
  buildAdminWhatsAppUrl,
  buildFormattedSupportMessage,
  generateWhatsAppQrMatrix,
} from "@/lib/whatsapp";
import {
  TelegramGlyph,
  WhatsAppGlyph,
  WhatsAppQrSvg,
} from "./WhatsAppQrCode";

type ChannelTab = "whatsapp" | "telegram";
type PanelMode = "chat" | "gateway";

const CHAT_SESSION_STORAGE_KEY = "lapakgacha_chat_session_v1";

function formatChatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function FloatingWhatsAppButton() {
  const [isOpen, setIsOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<PanelMode>("chat");
  const [activeChannel, setActiveChannel] = useState<ChannelTab>("whatsapp");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    WHATSAPP_QUICK_TEMPLATES[0].id
  );
  const [buyerPhone, setBuyerPhone] = useState<string>("");
  const [buyerInvoice, setBuyerInvoice] = useState<string>("");
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  // Live Chat User <-> Admin state
  const [chatSessionId, setChatSessionId] = useState<string>("");
  const [chatUserName, setChatUserName] = useState<string>("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState<string>("");
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const [isChatSending, setIsChatSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // In-app direct sending state (otomatis tanpa buka web)
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const activeTemplate = useMemo(
    () =>
      WHATSAPP_QUICK_TEMPLATES.find((t) => t.id === selectedTemplateId) ||
      WHATSAPP_QUICK_TEMPLATES[0],
    [selectedTemplateId]
  );

  const formattedMessage = useMemo(
    () =>
      buildFormattedSupportMessage({
        topicId: selectedTemplateId,
        invoiceNumber: buyerInvoice.trim(),
        senderPhone: buyerPhone.trim(),
        customMessage: activeTemplate.defaultMessage,
      }),
    [selectedTemplateId, buyerInvoice, buyerPhone, activeTemplate]
  );

  const whatsappUrl = useMemo(
    () => buildAdminWhatsAppUrl(formattedMessage),
    [formattedMessage]
  );

  const telegramUrl = useMemo(
    () => buildAdminTelegramUrl(formattedMessage),
    [formattedMessage]
  );

  const activeQrUrl = activeChannel === "whatsapp" ? whatsappUrl : telegramUrl;

  const qrMatrix = useMemo(
    () => generateWhatsAppQrMatrix(activeQrUrl),
    [activeQrUrl]
  );

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  function handleCopyNumber() {
    const valueToCopy =
      activeChannel === "whatsapp" ? ADMIN_WHATSAPP_RAW : ADMIN_TELEGRAM_PHONE;
    navigator.clipboard?.writeText(valueToCopy);
    setCopiedNumber(true);
    setTimeout(() => setCopiedNumber(false), 2000);
  }

  function handleCopyMessage() {
    navigator.clipboard?.writeText(formattedMessage);
    setCopiedMessage(true);
    setTimeout(() => setCopiedMessage(false), 2000);
  }

  useEffect(() => {
    try {
      let sid = window.localStorage.getItem(CHAT_SESSION_STORAGE_KEY);
      if (!sid) {
        sid = `user-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(CHAT_SESSION_STORAGE_KEY, sid);
      }
      setChatSessionId(sid);
    } catch {
      setChatSessionId(`user-${Date.now()}`);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || panelMode !== "chat" || !chatSessionId) return;

    let cancelled = false;
    async function fetchMessages(showLoading = false) {
      if (showLoading) setIsChatLoading(true);
      try {
        const res = await fetch(
          `/api/chat?session_id=${encodeURIComponent(chatSessionId)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && Array.isArray(data.messages)) {
          setChatMessages(data.messages);
          setChatError(null);
        }
      } catch {
        if (!cancelled) {
          setChatError("Gagal memuat percakapan.");
        }
      } finally {
        if (!cancelled && showLoading) setIsChatLoading(false);
      }
    }

    fetchMessages(true);
    const interval = setInterval(() => fetchMessages(false), 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOpen, panelMode, chatSessionId]);

  useEffect(() => {
    if (panelMode === "chat") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages, panelMode]);

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || !chatSessionId || isChatSending) return;

    setIsChatSending(true);
    setChatError(null);
    const displayName =
      chatUserName.trim() ||
      (buyerPhone.trim() ? `Pembeli (${buyerPhone.trim()})` : "Pembeli");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: chatSessionId,
          sender_role: "user",
          sender_name: displayName,
          message: trimmed,
          invoice_number: buyerInvoice.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.message) {
        setChatMessages((prev) => [...prev, data.message as ChatMessage]);
        setChatInput("");
      } else {
        setChatError(data?.error || "Gagal mengirim pesan.");
      }
    } catch {
      setChatError("Gangguan koneksi saat mengirim pesan.");
    } finally {
      setIsChatSending(false);
    }
  }

  // Kirim otomatis langsung ke Admin tanpa diarahkan ke WhatsApp Web atau Telegram Web
  async function handleAutoSend(channelToUse: ChannelTab) {
    setIsSending(true);
    setSendSuccess(null);
    setSendError(null);

    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_direct",
          channel: channelToUse,
          session_id: chatSessionId || undefined,
          topic_id: selectedTemplateId,
          topic_label: activeTemplate.label,
          sender_phone: buyerPhone.trim(),
          invoice_number: buyerInvoice.trim(),
          formatted_message: formattedMessage,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data?.success) {
        setSendSuccess(data.message || "Pesan berhasil dikirim ke Admin!");
      } else {
        setSendError(
          data?.message || data?.error || "Gagal mengirim pesan otomatis ke gateway."
        );
      }
    } catch {
      setSendError(
        "Gangguan koneksi saat mengirim ke gateway. Silakan gunakan tombol Buka Chat Langsung di bawah."
      );
    } finally {
      setIsSending(false);
    }
  }

  return (
    <>
      {/* Quick Popover Modal Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 sm:justify-end sm:items-end">
          {/* Backdrop untuk klik di luar menutup modal */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm transition-opacity"
            onClick={() => setIsOpen(false)}
            aria-hidden="true"
          />

          {/* Quick Popover Modal Box */}
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="floating-wa-dialog-title"
            className="relative z-10 flex flex-col w-full max-w-lg max-h-[92vh] sm:max-h-[86vh] rounded-2xl border border-white/[0.14] bg-[#121215] shadow-2xl overflow-hidden text-left sm:mb-2 sm:mr-2"
          >
            {/* Header Sticky - Selalu tampak di atas dan tidak akan pernah terpotong */}
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#121215] px-4 py-3 shrink-0">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  PUSAT BANTUAN &amp; KONTAK ADMIN
                </span>
                <h2
                  id="floating-wa-dialog-title"
                  className="mt-0.5 font-heading text-sm font-bold text-zinc-50"
                >
                  Kirim Pesan Otomatis ke Admin LapakGacha.id
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Tutup panel kontak Admin"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-zinc-900 text-zinc-300 transition-colors hover:border-white/25 hover:text-zinc-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Switcher: Live Chat vs WhatsApp/Telegram */}
            <div className="grid grid-cols-2 gap-1.5 border-b border-white/[0.08] bg-zinc-950/80 px-4 py-2 shrink-0">
              <button
                type="button"
                onClick={() => setPanelMode("chat")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-heading text-xs font-bold transition-colors ${
                  panelMode === "chat"
                    ? "border-amber-500 bg-amber-500/15 text-amber-300"
                    : "border-white/[0.08] bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Live Chat Admin</span>
              </button>
              <button
                type="button"
                onClick={() => setPanelMode("gateway")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 font-heading text-xs font-bold transition-colors ${
                  panelMode === "gateway"
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                    : "border-white/[0.08] bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <WhatsAppGlyph className="h-3.5 w-3.5" />
                <span>WhatsApp &amp; Telegram</span>
              </button>
            </div>

            {panelMode === "chat" ? (
              <div className="flex flex-1 flex-col overflow-hidden">
                {/* Identitas Singkat User */}
                <div className="grid grid-cols-2 gap-2 border-b border-white/[0.06] bg-zinc-950/60 px-4 py-2.5 shrink-0">
                  <input
                    type="text"
                    placeholder="Nama / No. WA Anda"
                    value={chatUserName}
                    onChange={(e) => setChatUserName(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="No. Invoice (opsional)"
                    value={buyerInvoice}
                    onChange={(e) => setBuyerInvoice(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-zinc-950 px-2.5 py-1.5 font-mono text-xs uppercase text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Kolom Percakapan User <-> Admin */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-zinc-950/40 min-h-[260px] max-h-[360px]">
                  {/* Sapaan awal dari Admin */}
                  <div className="flex items-start gap-2">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </div>
                    <div className="max-w-[82%] rounded-xl rounded-tl-sm border border-white/[0.08] bg-zinc-900 px-3 py-2 text-xs text-zinc-200">
                      <span className="block font-mono text-[10px] font-bold text-emerald-400 mb-0.5">
                        Admin LapakGacha.id
                      </span>
                      <p className="leading-relaxed">
                        Halo kak! Silakan kirim pertanyaan atau konfirmasi
                        pesanan di sini. Percakapan ini terhubung langsung ke
                        panel Admin.
                      </p>
                    </div>
                  </div>

                  {isChatLoading && chatMessages.length === 0 ? (
                    <div className="flex items-center justify-center py-6 text-xs text-zinc-400 gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      <span>Memuat percakapan...</span>
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const isUser = msg.sender_role === "user";
                      return (
                        <div
                          key={msg.id}
                          className={`flex items-end gap-2 ${
                            isUser ? "justify-end" : "justify-start"
                          }`}
                        >
                          {!isUser && (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </div>
                          )}

                          <div
                            className={`max-w-[80%] rounded-xl px-3 py-2 text-xs ${
                              isUser
                                ? "rounded-br-sm border border-amber-500/30 bg-amber-500/15 text-zinc-100"
                                : "rounded-bl-sm border border-white/[0.08] bg-zinc-900 text-zinc-100"
                            }`}
                          >
                            <div className="mb-0.5 flex items-center justify-between gap-3">
                              <span
                                className={`font-mono text-[10px] font-bold ${
                                  isUser ? "text-amber-300" : "text-emerald-400"
                                }`}
                              >
                                {isUser ? msg.sender_name : "Admin LapakGacha.id"}
                              </span>
                              <span className="font-mono text-[10px] text-zinc-500">
                                {formatChatTime(msg.created_at)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed">
                              {msg.message}
                            </p>
                            {msg.invoice_number && (
                              <span className="mt-1 inline-block rounded bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                                {msg.invoice_number}
                              </span>
                            )}
                          </div>

                          {isUser && (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-500/30 bg-amber-500/15 text-amber-300">
                              <User className="h-3.5 w-3.5" />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {chatError && (
                  <div className="border-t border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-[11px] text-rose-300">
                    {chatError}
                  </div>
                )}

                {/* Input Kirim Pesan */}
                <form
                  onSubmit={handleSendChat}
                  className="flex items-center gap-2 border-t border-white/[0.08] bg-[#121215] p-3 shrink-0"
                >
                  <input
                    type="text"
                    placeholder="Tulis pesan ke Admin..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    className="flex-1 min-h-[40px] rounded-lg border border-white/[0.12] bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isChatSending || !chatInput.trim()}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-heading text-xs font-bold text-zinc-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
                  >
                    {isChatSending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Kirim</span>
                  </button>
                </form>
              </div>
            ) : (
              /* Scrollable Body - Semua form & opsi di-scroll mulus di sini */
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 overscroll-contain">
              {/* TAB PILIHAN CHANNEL: WHATSAPP VS TELEGRAM */}
              <div className="space-y-1.5">
                <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                  PILIH JALUR PENGIRIMAN ADMIN:
                </span>
                <div
                  role="tablist"
                  aria-label="Pilih Jalur Pengiriman WhatsApp atau Telegram"
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeChannel === "whatsapp"}
                    onClick={() => {
                      setActiveChannel("whatsapp");
                      setSendSuccess(null);
                      setSendError(null);
                    }}
                    className={`flex min-h-[46px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-all ${
                      activeChannel === "whatsapp"
                        ? "border-emerald-500 bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-500"
                        : "border-white/[0.08] bg-zinc-950 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    <WhatsAppGlyph className="h-4 w-4 shrink-0 text-emerald-400" />
                    <div className="text-left">
                      <span className="block font-heading text-xs font-bold leading-tight">
                        WhatsApp Admin
                      </span>
                      <span className="block font-mono text-[10px] text-zinc-400">
                        {ADMIN_WHATSAPP_RAW}
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeChannel === "telegram"}
                    onClick={() => {
                      setActiveChannel("telegram");
                      setSendSuccess(null);
                      setSendError(null);
                    }}
                    className={`flex min-h-[46px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition-all ${
                      activeChannel === "telegram"
                        ? "border-amber-500 bg-amber-500/20 text-amber-300 ring-2 ring-amber-500"
                        : "border-white/[0.08] bg-zinc-950 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    <TelegramGlyph className="h-4 w-4 shrink-0 text-amber-400" />
                    <div className="text-left">
                      <span className="block font-heading text-xs font-bold leading-tight">
                        Telegram Bot
                      </span>
                      <span className="block font-mono text-[10px] text-zinc-400">
                        @{DEFAULT_TELEGRAM_BOT_USERNAME}
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Form Detail Kendala & Template */}
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-zinc-950/70 p-3">
                {/* Template Selector */}
                <div>
                  <label
                    htmlFor="floating-template-select"
                    className="block font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300"
                  >
                    Pilih Kendala / Topik:
                  </label>
                  <select
                    id="floating-template-select"
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/[0.12] bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-100 focus:border-amber-500 focus:outline-none"
                  >
                    {WHATSAPP_QUICK_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label} ({tpl.badge})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Input Kontak Pembeli & Invoice */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="floating-buyer-phone"
                      className="block font-mono text-[10px] uppercase text-zinc-300"
                    >
                      No. WA Anda (Opsional):
                    </label>
                    <input
                      id="floating-buyer-phone"
                      type="text"
                      placeholder="081234567890"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/[0.12] bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="floating-buyer-invoice"
                      className="block font-mono text-[10px] uppercase text-zinc-300"
                    >
                      No. Invoice (Jika Ada):
                    </label>
                    <input
                      id="floating-buyer-invoice"
                      type="text"
                      placeholder="Contoh: KRN..."
                      value={buyerInvoice}
                      onChange={(e) => setBuyerInvoice(e.target.value)}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/[0.12] bg-zinc-950 px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none font-mono uppercase"
                    />
                  </div>
                </div>

                {/* Pratinjau Pesan Terstruktur */}
                <div className="rounded-lg border border-white/[0.06] bg-zinc-950/90 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="block font-mono text-[10px] uppercase text-zinc-400">
                      Pratinjau Pesan yang Dikirim:
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-400 hover:text-amber-300"
                    >
                      {copiedMessage ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-400" />
                          <span className="text-emerald-400">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-1 line-clamp-3 font-mono text-[11px] leading-relaxed text-zinc-300 whitespace-pre-wrap">
                    {formattedMessage}
                  </p>
                </div>
              </div>

              {/* AREA PENGIRIMAN OTOMATIS */}
              <div
                className={`space-y-3 rounded-xl border p-3 text-left ${
                  activeChannel === "whatsapp"
                    ? "border-emerald-500/30 bg-emerald-500/[0.04]"
                    : "border-amber-500/30 bg-amber-500/[0.04]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full ${
                      activeChannel === "whatsapp"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "bg-amber-500/20 text-amber-400"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold uppercase tracking-wider ${
                      activeChannel === "whatsapp"
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  >
                    {activeChannel === "whatsapp"
                      ? `Pengiriman Otomatis WhatsApp (${ADMIN_WHATSAPP_RAW})`
                      : `Pengiriman Otomatis Telegram (@${DEFAULT_TELEGRAM_BOT_USERNAME})`}
                  </span>
                </div>

                <p className="font-mono text-[11px] text-zinc-300 leading-relaxed">
                  Pesan langsung diproses oleh sistem LapakGacha.id saat ini juga tanpa
                  perlu membuka atau beralih ke WhatsApp Web maupun Telegram Web.
                </p>

                {/* Notifikasi Sukses / Status Terkirim di Dalam Modal */}
                {sendSuccess && (
                  <div className="space-y-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 p-3 text-xs text-emerald-300 shadow-md">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                      <span className="font-mono text-[11px] leading-relaxed">
                        {sendSuccess}
                      </span>
                    </div>
                    {activeChannel === "whatsapp" && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-1.5 font-heading text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/30"
                      >
                        <WhatsAppGlyph className="h-3.5 w-3.5" />
                        <span>Buka Chat Langsung di WhatsApp Web/App</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                )}

                {/* Notifikasi Error jika Gagal */}
                {sendError && (
                  <div className="space-y-2 rounded-lg border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-300 shadow-md">
                    <div className="flex items-start gap-2">
                      <X className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                      <span className="font-mono text-[11px] leading-relaxed">
                        {sendError}
                      </span>
                    </div>
                    <a
                      href={activeChannel === "whatsapp" ? whatsappUrl : telegramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/20 px-2.5 py-1.5 font-heading text-xs font-bold text-rose-200 transition-colors hover:bg-rose-500/30"
                    >
                      <span>Buka Chat Manual Sekarang</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                )}

                {/* Tombol Utama Kirim Otomatis (Tanpa Buka Web) */}
                <button
                  type="button"
                  disabled={isSending}
                  onClick={() => handleAutoSend(activeChannel)}
                  className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2 font-heading text-xs font-bold text-zinc-950 transition-colors disabled:opacity-60 shadow-md ${
                    activeChannel === "whatsapp"
                      ? "bg-emerald-500 hover:bg-emerald-400"
                      : "bg-amber-500 hover:bg-amber-400"
                  }`}
                >
                  {isSending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-zinc-950" />
                      <span>
                        Mengirim Otomatis ke{" "}
                        {activeChannel === "whatsapp" ? "WhatsApp" : "Telegram"}...
                      </span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 text-zinc-950" />
                      <span>
                        Kirim Otomatis ke{" "}
                        {activeChannel === "whatsapp"
                          ? `WhatsApp (${ADMIN_WHATSAPP_RAW})`
                          : `Telegram (@${DEFAULT_TELEGRAM_BOT_USERNAME})`}
                      </span>
                    </>
                  )}
                </button>

                {/* Opsi Cadangan Manual */}
                <div className="flex items-center justify-between pt-1 border-t border-white/[0.06]">
                  <a
                    href={activeChannel === "whatsapp" ? whatsappUrl : telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-400 hover:text-zinc-200 hover:underline"
                  >
                    <span>
                      Opsional: Buka{" "}
                      {activeChannel === "whatsapp"
                        ? "WhatsApp Web"
                        : "Telegram Web"}{" "}
                      manual
                    </span>
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyNumber}
                    className="font-mono text-[10px] text-zinc-400 hover:text-zinc-200"
                  >
                    {copiedNumber
                      ? "Nomor Disalin"
                      : `Salin: ${
                          activeChannel === "whatsapp"
                            ? ADMIN_WHATSAPP_RAW
                            : ADMIN_TELEGRAM_DISPLAY
                        }`}
                  </button>
                </div>
              </div>

              {/* Barcode QR Scanner untuk Kamera HP */}
              <div className="flex items-center gap-3 rounded-lg border border-white/[0.08] bg-zinc-950 p-2.5 text-left">
                <div className="shrink-0 rounded-lg border border-white/[0.15] bg-zinc-100 p-1.5">
                  <WhatsAppQrSvg
                    matrix={qrMatrix}
                    className="h-16 w-16"
                    ariaLabel={`Barcode QR ${
                      activeChannel === "whatsapp" ? "WhatsApp" : "Telegram"
                    } Admin`}
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <span className="block font-mono text-[10px] text-zinc-400">
                    Atau scan barcode lewat kamera HP:
                  </span>
                  <p className="font-mono text-xs font-bold text-zinc-100 tabular-nums">
                    {activeChannel === "whatsapp"
                      ? ADMIN_WHATSAPP_PLUS
                      : ADMIN_TELEGRAM_PHONE}
                  </p>
                </div>
              </div>

              {/* Link ke Halaman Barcode Lengkap */}
              <div className="border-t border-white/[0.08] pt-2">
                <Link
                  href="/whatsapp"
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-white/[0.1] bg-zinc-900 px-3 py-1 font-heading text-xs font-semibold text-zinc-300 transition-colors hover:border-amber-500/50 hover:text-amber-400"
                >
                  <QrCode className="h-3.5 w-3.5 text-amber-400" />
                  <span>Buka Halaman Barcode WA &amp; Telegram Lengkap</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Action Button */}
      <div className="fixed bottom-6 right-6 z-40">
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          aria-label={`Buka Layanan Pesan & Barcode Admin WhatsApp/Telegram (${ADMIN_WHATSAPP_RAW})`}
          className="group flex min-h-[52px] items-center gap-2.5 rounded-xl border border-emerald-500/50 bg-[#121215] px-3.5 py-2.5 text-left shadow-xl transition-colors hover:border-amber-400 hover:bg-zinc-900"
        >
          <div className="flex items-center -space-x-1.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-zinc-950 transition-colors group-hover:bg-emerald-400">
              <WhatsAppGlyph className="h-4 w-4" />
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-950 bg-amber-500 text-zinc-950">
              <TelegramGlyph className="h-4 w-4" />
            </span>
          </div>

          <span className="hidden pr-1 sm:block">
            <span className="block font-heading text-xs font-bold text-zinc-50">
              Hubungi Admin Langsung
            </span>
            <span className="block font-mono text-[11px] font-semibold text-emerald-400 tabular-nums">
              WA: {ADMIN_WHATSAPP_RAW}
            </span>
          </span>
        </button>
      </div>
    </>
  );
}
