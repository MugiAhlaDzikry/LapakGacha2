import { NextRequest, NextResponse } from "next/server";
import { addChatMessage } from "@/lib/chat-store";
import {
  ADMIN_TELEGRAM_PHONE,
  ADMIN_WHATSAPP_INTL,
  ADMIN_WHATSAPP_JID,
  ADMIN_WHATSAPP_RAW,
  WHATSAPP_QUICK_TEMPLATES,
  buildAdminTelegramUrl,
  buildAdminWhatsAppUrl,
  buildFormattedSupportMessage,
  generateWhatsAppQrMatrix,
  getWhatsAppIntegrationInfo,
  sendDirectTelegramNotification,
  sendDirectWhatsAppNotification,
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const info = getWhatsAppIntegrationInfo();
    const defaultMsg = WHATSAPP_QUICK_TEMPLATES[0].defaultMessage;
    const whatsappPayload = buildAdminWhatsAppUrl(defaultMsg);
    const telegramPayload = buildAdminTelegramUrl(defaultMsg);

    const qrMatrix = generateWhatsAppQrMatrix(whatsappPayload);
    const telegramQrMatrix = generateWhatsAppQrMatrix(telegramPayload);

    return NextResponse.json({
      admin_number: ADMIN_WHATSAPP_RAW,
      admin_number_intl: ADMIN_WHATSAPP_INTL,
      admin_jid: ADMIN_WHATSAPP_JID,
      telegram_phone: ADMIN_TELEGRAM_PHONE,
      whatsapp_url: whatsappPayload,
      telegram_url: telegramPayload,
      default_chat_url: info.defaultChatUrl,
      default_telegram_url: info.defaultTelegramChatUrl,
      templates: WHATSAPP_QUICK_TEMPLATES,
      qr_payload: whatsappPayload,
      qr_matrix: qrMatrix,
      telegram_qr_payload: telegramPayload,
      telegram_qr_matrix: telegramQrMatrix,
      integration: info,
    });
  } catch (error) {
    console.error("Failed to load WhatsApp & Telegram integration:", error);
    return NextResponse.json(
      { error: "Gagal memuat konfigurasi WhatsApp & Telegram Admin." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action =
      typeof body?.action === "string" ? body.action.trim() : "preview";
    const channel =
      typeof body?.channel === "string" ? body.channel.trim() : "whatsapp";
    const topicId =
      typeof body?.topic_id === "string" ? body.topic_id.trim() : undefined;
    const topicLabel =
      typeof body?.topic_label === "string" ? body.topic_label.trim() : undefined;
    const invoiceNumber =
      typeof body?.invoice_number === "string"
        ? body.invoice_number.trim()
        : undefined;
    const gameName =
      typeof body?.game_name === "string" ? body.game_name.trim() : undefined;
    const targetUserId =
      typeof body?.target_user_id === "string"
        ? body.target_user_id.trim()
        : undefined;
    const senderPhone =
      typeof body?.sender_phone === "string"
        ? body.sender_phone.trim()
        : undefined;
    const customMessage =
      typeof body?.custom_message === "string"
        ? body.custom_message.trim()
        : undefined;
    const sessionId =
      typeof body?.session_id === "string" && body.session_id.trim()
        ? body.session_id.trim()
        : undefined;

    const formattedMessage =
      typeof body?.formatted_message === "string" &&
      body.formatted_message.trim()
        ? body.formatted_message.trim()
        : buildFormattedSupportMessage({
            topicId,
            invoiceNumber,
            gameName,
            targetUserId,
            senderPhone,
            customMessage,
          });

    // Action: Kirim pesan langsung tanpa membuka WhatsApp Web atau Telegram Web
    if (action === "send_direct") {
      const activeTopic = WHATSAPP_QUICK_TEMPLATES.find((t) => t.id === topicId);
      const resolvedTopicLabel =
        topicLabel || activeTopic?.label || "Pesan Bantuan / Konfirmasi";
      const isTelegram = channel === "telegram";
      const channelTag = isTelegram ? "Telegram" : "WA";
      const resolvedSessionId =
        sessionId ||
        (senderPhone
          ? `${isTelegram ? "tg" : "wa"}-${senderPhone.replace(/\D/g, "")}`
          : `${isTelegram ? "tg" : "wa"}-direct`);
      const messageWithSid = `${formattedMessage}\n\n[SID:${resolvedSessionId}]`;

      // Simpan pesan ke riwayat Live Chat agar langsung terlihat di kolom percakapan
      await addChatMessage({
        session_id: resolvedSessionId,
        sender_role: "user",
        sender_name: senderPhone
          ? `Pembeli (${channelTag}: ${senderPhone})`
          : `Pembeli (${channelTag})`,
        message: formattedMessage,
        invoice_number: invoiceNumber || null,
      }).catch(() => {});

      if (channel === "whatsapp") {
        // 1. Coba kirim via WhatsApp Gateway (Fonnte jika ada token)
        const waResult = await sendDirectWhatsAppNotification({
          formattedMessage: messageWithSid,
          topicLabel: resolvedTopicLabel,
          invoiceNumber,
          senderPhone,
          gameName,
          targetUserId,
        });

        // 2. Selalu teruskan salinan pesan ke Telegram Bot Admin agar Admin pasti menerima notifikasi instan di HP
        const tgForwardResult = await sendDirectTelegramNotification({
          formattedMessage: messageWithSid,
          topicLabel: `[WhatsApp Admin] ${resolvedTopicLabel}`,
          invoiceNumber,
          senderPhone,
          gameName,
          targetUserId,
        });

        const isSuccess = waResult.ok || tgForwardResult.ok;

        let userFriendlyMsg = "";
        if (waResult.ok) {
          if (waResult.isSelfSend) {
            userFriendlyMsg = `Pesan terkirim ke WhatsApp Gateway (${waResult.target}) & notifikasi instan masuk ke Telegram Admin! (Pesan WhatsApp masuk ke ruang chat "Message Yourself / Kontak Sendiri").`;
          } else {
            userFriendlyMsg = `Pesan berhasil dikirim ke WhatsApp Admin (${waResult.target}) dan Telegram Bot Admin!`;
          }
        } else if (tgForwardResult.ok) {
          userFriendlyMsg = `Pesan berhasil diteruskan ke Telegram Bot Admin (@Sukijem_bot)! (Gateway WhatsApp: ${waResult.error || "Gagal"}).`;
        } else {
          userFriendlyMsg = `Gagal mengirim pesan otomatis: ${waResult.error || "Kendala gateway"}. Silakan gunakan tombol Buka WhatsApp Langsung.`;
        }

        return NextResponse.json({
          success: isSuccess,
          channel: "whatsapp",
          message: userFriendlyMsg,
          destination: waResult.target || ADMIN_WHATSAPP_RAW,
          formatted_message: formattedMessage,
          result: waResult,
          telegram_forward: tgForwardResult,
        });
      }

      // Default: Telegram Bot
      const directResult = await sendDirectTelegramNotification({
        formattedMessage,
        topicLabel: resolvedTopicLabel,
        invoiceNumber,
        senderPhone,
        gameName,
        targetUserId,
      });

      return NextResponse.json({
        success: directResult.ok,
        channel: "telegram",
        message: directResult.ok
          ? "Pesan berhasil dikirim otomatis ke Telegram Admin (@Sukijem_bot)!"
          : `Gagal mengirim ke Telegram Admin: ${directResult.error || "Periksa token bot"}`,
        destination: "@Sukijem_bot",
        admin_number: ADMIN_WHATSAPP_RAW,
        formatted_message: formattedMessage,
        telegram_result: directResult,
      });
    }

    const whatsappUrl = buildAdminWhatsAppUrl(formattedMessage);
    const telegramUrl = buildAdminTelegramUrl(formattedMessage);

    const qrMatrix = generateWhatsAppQrMatrix(whatsappUrl);
    const telegramQrMatrix = generateWhatsAppQrMatrix(telegramUrl);

    return NextResponse.json({
      admin_number: ADMIN_WHATSAPP_RAW,
      admin_number_intl: ADMIN_WHATSAPP_INTL,
      admin_jid: ADMIN_WHATSAPP_JID,
      telegram_phone: ADMIN_TELEGRAM_PHONE,
      formatted_message: formattedMessage,
      whatsapp_url: whatsappUrl,
      telegram_url: telegramUrl,
      qr_payload: whatsappUrl,
      qr_matrix: qrMatrix,
      telegram_qr_payload: telegramUrl,
      telegram_qr_matrix: telegramQrMatrix,
    });
  } catch (error) {
    console.error("Failed to generate WhatsApp/Telegram payload:", error);
    return NextResponse.json(
      { error: "Gagal memproses permintaan WhatsApp/Telegram Admin." },
      { status: 500 }
    );
  }
}
