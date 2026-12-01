import { NextRequest, NextResponse } from "next/server";
import {
  addChatMessage,
  buildChatSessions,
  listChatMessages,
} from "@/lib/chat-store";

export const dynamic = "force-dynamic";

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

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "LapakGacha.id Fonnte WhatsApp Webhook",
    status: "READY",
  });
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};

    if (contentType.includes("application/json")) {
      payload = (await request.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
    } else if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await request.formData().catch(() => null);
      if (form) {
        for (const [k, v] of form.entries()) {
          payload[k] = typeof v === "string" ? v : v.name;
        }
      }
    } else {
      const raw = await request.text().catch(() => "");
      try {
        payload = JSON.parse(raw);
      } catch {
        const params = new URLSearchParams(raw);
        for (const [k, v] of params.entries()) {
          payload[k] = v;
        }
      }
    }

    const rawMessage = String(
      payload.message ?? payload.pesan ?? payload.text ?? ""
    ).trim();
    const quotedText = String(
      payload.quotedMessage ?? payload.quoted ?? payload.reply ?? ""
    ).trim();
    const senderNameRaw = String(
      payload.name ?? payload.member ?? payload.sender ?? "Admin WhatsApp"
    ).trim();

    if (!rawMessage) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "Empty message",
      });
    }

    // Abaikan pesan echo notifikasi yang dikirim oleh sistem sendiri
    if (
      rawMessage.includes("[PESAN BARU DARI PEMBELI]") ||
      rawMessage.includes("LapakGacha.id") && rawMessage.includes("[SID:")
    ) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "System outbound echo ignored",
      });
    }

    // Cari session_id dari tag [SID:...] di pesan atau pesan yang di-reply
    let targetSessionId = extractSessionId([rawMessage, quotedText]);

    // Fallback ke sesi percakapan user terbaru jika admin membalas tanpa tag/quote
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

    const cleanMessage = rawMessage
      .replace(/\[SID:[a-zA-Z0-9_-]+\]/gi, "")
      .trim();

    if (!cleanMessage) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "Empty message after stripping session tag",
      });
    }

    const saved = await addChatMessage({
      session_id: targetSessionId,
      sender_role: "admin",
      sender_name: `Admin WA (${senderNameRaw})`,
      message: cleanMessage,
    });

    return NextResponse.json({
      ok: true,
      session_id: targetSessionId,
      saved,
    });
  } catch (error) {
    console.error("Fonnte webhook error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memproses webhook Fonnte." },
      { status: 500 }
    );
  }
}
