import { NextRequest, NextResponse } from "next/server";
import {
  addChatMessage,
  buildChatSessions,
  listChatMessages,
} from "@/lib/chat-store";

export const dynamic = "force-dynamic";

const DEFAULT_TELEGRAM_BOT_TOKEN =
  "9141625587:AAFCcHoajscaqMpXP25DeEHC9rA7ZUY44UY";
const DEFAULT_TELEGRAM_ADMIN_CHAT_ID = "5871354908";

function getTelegramConfig() {
  const token = (
    process.env.TELEGRAM_BOT_TOKEN || DEFAULT_TELEGRAM_BOT_TOKEN
  ).trim();
  const adminChatId = (
    process.env.TELEGRAM_ADMIN_CHAT_ID || DEFAULT_TELEGRAM_ADMIN_CHAT_ID
  ).trim();
  return { token, adminChatId };
}

function extractSessionId(texts: Array<string | undefined | null>): string | null {
  for (const text of texts) {
    if (!text) continue;
    const match = text.match(/\[SID:([a-zA-Z0-9_-]+)\]/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const register = request.nextUrl.searchParams.get("register") === "true";
  const { token } = getTelegramConfig();
  const webhookUrl = `${request.nextUrl.origin}/api/telegram/webhook`;

  if (register) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(
          webhookUrl
        )}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      return NextResponse.json({
        ok: Boolean(data?.ok),
        webhook_url: webhookUrl,
        telegram_response: data,
      });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          webhook_url: webhookUrl,
          error: err instanceof Error ? err.message : "Gagal setWebhook",
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    service: "LapakGacha.id Telegram Bot Webhook",
    status: "READY",
    webhook_url: webhookUrl,
    register_endpoint: `${webhookUrl}?register=true`,
  });
}

export async function POST(request: NextRequest) {
  try {
    const update = await request.json().catch(() => ({}));
    const msg = update?.message || update?.edited_message;

    if (!msg) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const chatId = String(msg?.chat?.id ?? "");
    const { adminChatId } = getTelegramConfig();

    // Hanya terima balasan dari Admin Telegram yang terdaftar
    if (adminChatId && chatId !== adminChatId) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "Unauthorized chat_id",
      });
    }

    const rawText = String(msg?.text ?? msg?.caption ?? "").trim();
    if (!rawText || rawText.startsWith("/start")) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const quotedText = String(
      msg?.reply_to_message?.text ?? msg?.reply_to_message?.caption ?? ""
    ).trim();

    let targetSessionId = extractSessionId([rawText, quotedText]);

    if (!targetSessionId) {
      const allMessages = await listChatMessages();
      const sessions = buildChatSessions(allMessages);
      if (sessions.length > 0) {
        targetSessionId = sessions[0].session_id;
      }
    }

    if (!targetSessionId) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "No active chat session found",
      });
    }

    const cleanMessage = rawText
      .replace(/\[SID:[a-zA-Z0-9_-]+\]/gi, "")
      .trim();

    if (!cleanMessage) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const senderLabel =
      msg?.from?.first_name || msg?.from?.username || "Admin Telegram";

    const saved = await addChatMessage({
      session_id: targetSessionId,
      sender_role: "admin",
      sender_name: `Admin (${senderLabel})`,
      message: cleanMessage,
    });

    return NextResponse.json({
      ok: true,
      session_id: targetSessionId,
      saved,
    });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memproses webhook Telegram." },
      { status: 500 }
    );
  }
}
