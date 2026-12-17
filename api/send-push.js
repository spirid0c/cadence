import crypto from 'node:crypto';
import * as webpushMod from 'web-push';

const webpush = webpushMod.default ?? webpushMod;

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return req.body;
}

export default async function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const publicKey = (process.env.VAPID_PUBLIC_KEY || process.env.VITE_VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'https://cadence-phi-three.vercel.app').trim();
  const expectedToken = (process.env.PUSH_SECRET || process.env.VITE_API_TOKEN || '').trim();

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      service: 'Cadence Web Push Relay',
      configured: Boolean(publicKey && privateKey),
      hasToken: Boolean(expectedToken),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  if (!publicKey || !privateKey) {
    return res.status(500).json({
      ok: false,
      error: 'Clés VAPID manquantes sur Vercel (VITE_VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY).',
    });
  }

  if (!expectedToken) {
    return res.status(500).json({
      ok: false,
      error: 'Token serveur manquant sur Vercel (VITE_API_TOKEN ou PUSH_SECRET).',
    });
  }

  const body = parseBody(req);
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }

  if (!safeEqual(body.token, expectedToken)) {
    return res.status(401).json({ ok: false, error: 'Unauthorized: invalid token' });
  }

  const rawSubs = Array.isArray(body.subscriptions)
    ? body.subscriptions
    : body.subscription
      ? [body.subscription]
      : [];

  const subscriptions = rawSubs.filter(
    (s) => s && typeof s.endpoint === 'string' && s.endpoint.startsWith('https://') && s.keys?.p256dh && s.keys?.auth
  );

  if (subscriptions.length === 0) {
    return res.status(200).json({ ok: true, sent: 0, failed: 0, expiredEndpoints: [] });
  }

  const notif = body.notification || {};
  const payload = JSON.stringify({
    title: String(notif.title || 'Cadence'),
    body: String(notif.body || 'Nouvelle notification'),
    url: String(notif.url || '/'),
    tag: notif.tag ? String(notif.tag) : undefined,
  });

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const results = await Promise.allSettled(
    subscriptions.map((sub) =>
      webpush.sendNotification(sub, payload, {
        TTL: 3600,
        urgency: notif.urgency === 'normal' ? 'normal' : 'high',
      })
    )
  );

  let sent = 0;
  let failed = 0;
  const expiredEndpoints = [];
  const errors = [];

  results.forEach((result, idx) => {
    if (result.status === 'fulfilled') {
      sent++;
    } else {
      failed++;
      const err = result.reason || {};
      const statusCode = Number(err.statusCode || 0);
      if (statusCode === 404 || statusCode === 410) {
        expiredEndpoints.push(subscriptions[idx].endpoint);
      }
      errors.push({
        statusCode: statusCode || undefined,
        message: err.message ? String(err.message).slice(0, 160) : 'Push failed',
      });
    }
  });

  return res.status(200).json({
    ok: true,
    sent,
    failed,
    expiredEndpoints,
    errors: errors.length > 0 ? errors : undefined,
  });
}
