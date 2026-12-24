import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

const isRecordId = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value);

/**
 * Behaviour badges for a user, computed server-side from real records.
 * Nothing is stored or trusted from the client — each badge is derived from
 * votes, accepted proposals, approved translations and comment likes.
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

    const [suggestions, votes, comments, translations] = await Promise.all([
      svc.entities.Suggestion.filter({ created_by_id: targetId }, '-created_date', 300),
      svc.entities.Vote.filter({ userId: targetId }, '-created_date', 1000),
      svc.entities.Comment.filter({ created_by_id: targetId }, '-created_date', 500),
      svc.entities.TranslationSuggestion.filter({ userId: targetId, status: 'approved' }, '-created_date', 50),
    ]);

    const acceptedProposals = suggestions.filter(
      (s) => s.status === 'accepted' && s.type !== 'edit_suggestion'
    ).length;

    // Status of every proposal this user voted on — fetched in chunks so a
    // large voting history never sends one oversized $in query.
    const votedSuggestionIds = Array.from(new Set(votes.map((v) => v.suggestionId).filter(Boolean)));
    const votedSuggestions = [];
    for (let i = 0; i < votedSuggestionIds.length; i += 100) {
      const chunk = votedSuggestionIds.slice(i, i + 100);
      const rows = await svc.entities.Suggestion.filter({ id: { $in: chunk } }, null, 100);
      votedSuggestions.push(...rows);
    }
    const statusById = new Map(votedSuggestions.map((s) => [s.id, s.status]));

    const decidedVoteIds = new Set();
    let votedAgainstAccepted = false;
    for (const v of votes) {
      const st = statusById.get(v.suggestionId);
      if (st === 'accepted' || st === 'rejected') decidedVoteIds.add(v.suggestionId);
      if (v.vote === 'con' && st === 'accepted') votedAgainstAccepted = true;
    }

    const likesReceived = comments.reduce(
      (sum, c) => sum + (Array.isArray(c.likes) ? c.likes.length : 0),
      0
    );

    const badges = [
      { key: 'accepted_proposals', value: acceptedProposals, target: 3 },
      { key: 'decided_votes', value: decidedVoteIds.size, target: 20 },
      { key: 'translation_approved', value: translations.length, target: 1 },
      { key: 'minority_voice', value: votedAgainstAccepted ? 1 : 0, target: 1 },
      { key: 'community_voice', value: likesReceived, target: 5 },
    ].map((b) => ({ ...b, earned: b.value >= b.target }));

    return Response.json({ badges });
  } catch (error) {
    console.error('[GET USER BADGES] error:', error?.message);
    return Response.json({ error: error?.message || 'Failed to load badges' }, { status: 500 });
  }
});