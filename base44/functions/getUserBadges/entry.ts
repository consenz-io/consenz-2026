import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { computeBadges, notifyNewBadges } from '../../shared/badges.ts';

const isRecordId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value);

/**
 * Behaviour badges for a user, computed server-side from real records.
 * Nothing is stored or trusted from the client — each badge is derived from
 * votes, accepted proposals, approved translations and comment likes.
 * Also creates the "new badge" notification for any newly earned badge.
 */
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    let body = {};
    try { body = await req.json(); } catch { /* empty body */ }
    const targetId = isRecordId(body?.userId) ? body.userId : me.id;
    const svc = base44.asServiceRole;

    const badges = await computeBadges(svc, targetId);
    await notifyNewBadges(svc, targetId);

    return Response.json({ badges });
  } catch (error) {
    console.error('[GET USER BADGES] error:', error?.message);
    return Response.json({ error: error?.message || 'Failed to load badges' }, { status: 500 });
  }
});