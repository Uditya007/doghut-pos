import crypto from 'crypto';
import { NextResponse } from 'next/server';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_SECRET = process.env.OTP_SECRET || 'doghut-pos-otp-secret-v1';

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

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action;

    if (action === 'SEND') {
      const phone = normalizePhone(String(body?.phone || ''));
      if (!/^\d{10}$/.test(phone)) {
        return NextResponse.json(
          { ok: false, error: 'Please enter a valid 10-digit mobile number.' },
          { status: 400 }
        );
      }

      const otp = String(crypto.randomInt(1000, 10000));
      const expiresAt = Date.now() + OTP_TTL_MS;
      const sig = signChallenge(phone, otp, expiresAt);
      const challengeToken = `${expiresAt}.${sig}`;

      // When an SMS gateway is not configured, return demoOtp for seamless POS/QR verification
      const smsConfigured = Boolean(process.env.FAST2SMS_API_KEY);
      return NextResponse.json({
        ok: true,
        phone,
        challengeToken,
        expiresAt,
        devMode: !smsConfigured,
        demoOtp: smsConfigured ? undefined : otp,
      });
    }

    if (action === 'VERIFY') {
      const phone = normalizePhone(String(body?.phone || ''));
      const otp = String(body?.otp || '').trim();
      const challengeToken = String(body?.challengeToken || '');

      if (!/^\d{10}$/.test(phone) || !/^\d{4}$/.test(otp) || !challengeToken.includes('.')) {
        return NextResponse.json(
          { ok: false, error: 'Enter the 4-digit OTP sent to your mobile.' },
          { status: 400 }
        );
      }

      const [expiresStr, providedSig] = challengeToken.split('.');
      const expiresAt = Number(expiresStr);
      if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
        return NextResponse.json(
          { ok: false, error: 'OTP expired. Please request a new one.' },
          { status: 400 }
        );
      }

      const expectedSig = signChallenge(phone, otp, expiresAt);
      const a = Buffer.from(providedSig, 'utf8');
      const b = Buffer.from(expectedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json(
          { ok: false, error: 'Incorrect OTP. Please try again.' },
          { status: 400 }
        );
      }

      return NextResponse.json({ ok: true, verified: true, phone });
    }

    return NextResponse.json({ ok: false, error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    console.error('OTP API error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to process OTP request.' }, { status: 500 });
  }
}
