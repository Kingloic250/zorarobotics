import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';

const ALLOWED_ORIGINS = ['https://zoraroboticsltd.com','https://www.zoraroboticsltd.com', 'http://localhost:3000'];

const MAX_LENGTHS = {
  name: 100,
  email: 254,
  organization: 150,
  sector: 100,
  message: 5000,
} as const;

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

type Field = keyof typeof MAX_LENGTHS;

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const setCors = (req: VercelRequest, res: VercelResponse) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
};

const parseBody = (body: unknown): Record<string, unknown> | null => {
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
};

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const origin = req.headers.origin;
  if (typeof origin === 'string' && !ALLOWED_ORIGINS.includes(origin)) {
    return res.status(403).json({ success: false, error: 'Origin not allowed' });
  }

  const body = parseBody(req.body);
  if (!body) {
    return res.status(400).json({ success: false, error: 'Invalid JSON body' });
  }

  // Honeypot: real users never see this field, so pretend success for bots.
  if (str(body.botcheck)) {
    return res.status(200).json({ success: true });
  }

  const data = {
    name: str(body.name),
    email: str(body.email),
    organization: str(body.organization),
    sector: str(body.sector),
    message: str(body.message),
  };

  if (!data.name || !data.email || !data.message) {
    return res.status(400).json({ success: false, error: 'Name, email and message are required' });
  }
  for (const field of Object.keys(MAX_LENGTHS) as Field[]) {
    if (data[field].length > MAX_LENGTHS[field]) {
      return res.status(400).json({ success: false, error: `${field} is too long` });
    }
  }
  if (!EMAIL_RE.test(data.email)) {
    return res.status(400).json({ success: false, error: 'Invalid email address' });
  }

  const { RESEND_API_KEY, RESEND_FROM, RESEND_TO } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM || !RESEND_TO) {
    console.error('Contact API is missing RESEND_API_KEY, RESEND_FROM or RESEND_TO');
    return res.status(500).json({ success: false, error: 'Server is not configured' });
  }

  const safe = {
    name: escapeHtml(data.name),
    email: escapeHtml(data.email),
    organization: escapeHtml(data.organization || '-'),
    sector: escapeHtml(data.sector || '-'),
    message: escapeHtml(data.message).replace(/\r?\n/g, '<br />'),
  };

  const html = `
    <h2>New contact form submission</h2>
    <table cellpadding="6" style="border-collapse:collapse">
      <tr><td><strong>Name</strong></td><td>${safe.name}</td></tr>
      <tr><td><strong>Email</strong></td><td>${safe.email}</td></tr>
      <tr><td><strong>Organization</strong></td><td>${safe.organization}</td></tr>
      <tr><td><strong>Sector</strong></td><td>${safe.sector}</td></tr>
    </table>
    <h3>Message</h3>
    <p>${safe.message}</p>
  `;

  try {
    const resend = new Resend(RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: RESEND_FROM,
      to: RESEND_TO.split(',').map((addr) => addr.trim()).filter(Boolean),
      replyTo: data.email,
      // Strip CR/LF so user input can't break the subject header
      subject: `New contact from ${data.name.replace(/[\r\n]+/g, ' ')}`,
      html,
    });

    if (error) {
      console.error('Resend error:', error.name, error.message);
      return res.status(502).json({ success: false, error: 'Failed to send message' });
    }
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Contact API error:', err instanceof Error ? err.message : 'unknown error');
    return res.status(500).json({ success: false, error: 'Failed to send message' });
  }
}
