import crypto from 'crypto';
import { NextResponse } from 'next/server';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_SECRET = process.env.OTP_SECRET || 'doghut-pos-otp-secret-v1';
const DEFAULT_COUNTRY_CODE = (process.env.WHATSAPP_COUNTRY_CODE || '91').replace(/\D/g, '') || '91';

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

function signChallenge(phone: string, otp: string, expiresAt: number): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${phone}:${otp}:${expiresAt}`)
    .digest('hex');
}

interface WhatsAppSendResult {
  sent: boolean;
  provider: 'meta_whatsapp_cloud' | 'demo';
  messageId?: string;
  error?: string;
}

async function sendOtpViaWhatsApp(phone: string, otp: string): Promise<WhatsAppSendResult> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (!accessToken || !phoneNumberId) {
    return { sent: false, provider: 'demo' };
  }

  const recipient = `${DEFAULT_COUNTRY_CODE}${phone}`;
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim();
  const templateLang = process.env.WHATSAPP_OTP_TEMPLATE_LANG?.trim() || 'en_US';
  const includeUrlButton = process.env.WHATSAPP_OTP_TEMPLATE_HAS_URL_BUTTON === 'true';

  const payload = templateName
    ? {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'template',
        template: {
          name: templateName,
          language: { code: templateLang },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: otp }],
            },
            ...(includeUrlButton
              ? [
                  {
                    type: 'button',
                    sub_type: 'url',
                    index: '0',
                    parameters: [{ type: 'text', text: otp }],
                  },
                ]
              : []),
          ],
        },
      }
    : {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'text',
        text: {
          preview_url: false,
          body: `Your दोghut table verification OTP is *${otp}*. Valid for 5 minutes.`,
        },
      };

  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage = data?.error?.message || `WhatsApp API failed with status ${res.status}`;
    return { sent: false, provider: 'meta_whatsapp_cloud', error: apiMessage };
  }

  return {
    sent: true,
    provider: 'meta_whatsapp_cloud',
    messageId: data?.messages?.[0]?.id,
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === 'SEND') {
      const phone = normalizePhone(String(body?.phone || ''));
      if (!/^\d{10}$/.test(phone)) {
        return NextResponse.json(
          { ok: false, error: 'Please enter a valid 10-digit WhatsApp mobile number.' },
          { status: 400 }
        );
      }

      const otp = String(crypto.randomInt(1000, 10000));
      const expiresAt = Date.now() + OTP_TTL_MS;
      const sig = signChallenge(phone, otp, expiresAt);
      const challengeToken = `${expiresAt}.${sig}`;

      const delivery = await sendOtpViaWhatsApp(phone, otp);
      if (delivery.provider === 'meta_whatsapp_cloud' && !delivery.sent) {
        return NextResponse.json(
          { ok: false, error: delivery.error || 'Failed to send WhatsApp OTP.' },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        channel: 'whatsapp',
        provider: delivery.provider,
        phone,
        challengeToken,
        expiresAt,
        devMode: !delivery.sent,
        demoOtp: delivery.sent ? undefined : otp,
      });
    }

    if (action === 'VERIFY') {
      const phone = normalizePhone(String(body?.phone || ''));
      const otp = String(body?.otp || '').trim();
      const challengeToken = String(body?.challengeToken || '');

      if (!/^\d{10}$/.test(phone) || !/^\d{4}$/.test(otp) || !challengeToken.includes('.')) {
        return NextResponse.json(
          { ok: false, error: 'Enter the 4-digit OTP sent to your WhatsApp.' },
          { status: 400 }
        );
      }

      const [expiresStr, providedSig] = challengeToken.split('.');
      const expiresAt = Number(expiresStr);
      if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
        return NextResponse.json(
          { ok: false, error: 'OTP expired. Please request a new one on WhatsApp.' },
          { status: 400 }
        );
      }

      const expectedSig = signChallenge(phone, otp, expiresAt);
      const a = Buffer.from(providedSig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json(
          { ok: false, error: 'Incorrect OTP. Please check your WhatsApp and try again.' },
          { status: 400 }
        );
      }

      return NextResponse.json({ ok: true, verified: true, phone });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    console.error('WhatsApp OTP API error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to process WhatsApp OTP request.' }, { status: 500 });
  }
}
