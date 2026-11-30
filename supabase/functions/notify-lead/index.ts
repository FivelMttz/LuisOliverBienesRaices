// =============================================================================
// Supabase Edge Function: notify-lead
// FASE 12 — Misión 64
// =============================================================================
// Envía correos de notificación cuando entra un nuevo lead (formulario público)
// usando Resend o Brevo. Las claves viven EXCLUSIVAMENTE como secretos de la
// Edge Function (Supabase → Edge Functions → Secrets), NUNCA en el frontend.
//
// Despliegue:
//   supabase functions deploy notify-lead
//   supabase secrets set RESEND_API_KEY=...   (o BREVO_API_KEY=...)
//   supabase secrets set NOTIFY_TO_EMAIL=ventas@luisoliver.mx
//   supabase secrets set NOTIFY_FROM_EMAIL=notificaciones@luisoliver.mx
//   (opcional) supabase secrets set EMAIL_PROVIDER=resend|brevo
//
// Invocación (desde un trigger/DB webhook o desde la app con anon key):
//   POST /functions/v1/notify-lead
//   body: { "name": "...", "phone": "...", "email"?: "...", "message"?: "..." }
// =============================================================================

// @ts-nocheck — runtime Deno de Supabase Edge Functions.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

interface LeadPayload {
  name?: string;
  phone?: string;
  email?: string | null;
  message?: string | null;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildHtml(lead: LeadPayload): string {
  return `
  <h2>Nueva solicitud desde el sitio web</h2>
  <table cellpadding="6" style="border-collapse:collapse">
    <tr><td><strong>Nombre</strong></td><td>${esc(lead.name)}</td></tr>
    <tr><td><strong>Teléfono</strong></td><td>${esc(lead.phone)}</td></tr>
    <tr><td><strong>Email</strong></td><td>${esc(lead.email)}</td></tr>
    <tr><td><strong>Mensaje</strong></td><td>${esc(lead.message)}</td></tr>
  </table>
  <p style="color:#666;font-size:12px">Luis &amp; Oliver Bienes Raíces — notificación automática.</p>`;
}

async function sendWithResend(lead: LeadPayload, apiKey: string): Promise<void> {
  const to = Deno.env.get('NOTIFY_TO_EMAIL') ?? '';
  const from = Deno.env.get('NOTIFY_FROM_EMAIL') ?? 'onboarding@resend.dev';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: `Nueva solicitud: ${lead.name ?? 'Prospecto'}`,
      html: buildHtml(lead),
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend ${res.status}: ${await res.text()}`);
  }
}

async function sendWithBrevo(lead: LeadPayload, apiKey: string): Promise<void> {
  const to = Deno.env.get('NOTIFY_TO_EMAIL') ?? '';
  const from = Deno.env.get('NOTIFY_FROM_EMAIL') ?? 'no-reply@luisoliver.mx';
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: from, name: 'Luis & Oliver Bienes Raíces' },
      to: [{ email: to }],
      subject: `Nueva solicitud: ${lead.name ?? 'Prospecto'}`,
      htmlContent: buildHtml(lead),
    }),
  });
  if (!res.ok) {
    throw new Error(`Brevo ${res.status}: ${await res.text()}`);
  }
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let lead: LeadPayload;
  try {
    lead = (await req.json()) as LeadPayload;
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  if (!lead.name || !lead.phone) {
    return json({ error: 'Faltan datos obligatorios (name, phone).' }, 400);
  }

  const provider = (Deno.env.get('EMAIL_PROVIDER') ?? '').toLowerCase();
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const brevoKey = Deno.env.get('BREVO_API_KEY');

  try {
    if (provider === 'brevo' || (!provider && brevoKey && !resendKey)) {
      if (!brevoKey) return json({ error: 'BREVO_API_KEY no configurada.' }, 500);
      await sendWithBrevo(lead, brevoKey);
      return json({ ok: true, provider: 'brevo' });
    }
    // Default: Resend.
    if (!resendKey) return json({ error: 'RESEND_API_KEY no configurada.' }, 500);
    await sendWithResend(lead, resendKey);
    return json({ ok: true, provider: 'resend' });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Error desconocido' }, 502);
  }
});
