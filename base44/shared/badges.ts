/**
 * Behaviour badges — computed server-side from real records and used by the
 * profile impact card and by the "new badge" notifications.
 */

export const BADGE_NOTIFY_META = {
  accepted_proposals: {
    title: { he: 'הצעה שאושרה', en: 'Accepted proposal', ar: 'اقتراح تمت الموافقة عليه' },
  },
  decided_votes: {
    title: { he: 'הצבעה שהשפיעה', en: 'Deciding vote', ar: 'تصويت مؤثر' },
  },
  translation_approved: {
    title: { he: 'תרגום שאושר', en: 'Approved translation', ar: 'ترجمة معتمدة' },
  },
  minority_voice: {
    title: { he: 'קול המיעוט', en: 'Minority voice', ar: 'صوت الأقلية' },
  },
  community_voice: {
    title: { he: 'קול בקהילה', en: 'Community voice', ar: 'صوت المجتمع' },
  },
};

export async function computeBadges(svc, targetId) {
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

  return [
    { key: 'accepted_proposals', value: acceptedProposals, target: 3 },
    { key: 'decided_votes', value: decidedVoteIds.size, target: 20 },
    { key: 'translation_approved', value: translations.length, target: 1 },
    { key: 'minority_voice', value: votedAgainstAccepted ? 1 : 0, target: 1 },
    { key: 'community_voice', value: likesReceived, target: 5 },
  ].map((b) => ({ ...b, earned: b.value >= b.target }));
}

/**
 * Creates a one-time notification for every badge the user has earned and
 * has not been notified about yet. Safe to call repeatedly.
 */
export async function notifyNewBadges(svc, userId) {
  if (!userId) return;
  try {
    const badges = await computeBadges(svc, userId);
    const earned = badges.filter((b) => b.earned && BADGE_NOTIFY_META[b.key]);
    if (earned.length === 0) return;

    const existing = await svc.entities.Notification.filter(
      { userId, type: 'badge_earned' },
      '-created_date',
      100
    );
    const alreadySent = new Set(existing.map((n) => n.relatedEntityId));
    const toCreate = earned.filter((b) => !alreadySent.has(b.key));
    if (toCreate.length === 0) return;

    const actionUrl = `/Profile?userId=${userId}`;
    const notifications = toCreate.map((badge) => {
      const title = BADGE_NOTIFY_META[badge.key].title;
      const translations = {};
      for (const lang of ['en', 'he', 'ar']) {
        translations[lang] = {
          title:
            lang === 'he'
              ? `קיבלת תג חדש: ${title.he}`
              : lang === 'ar'
              ? `حصلت على شارة جديدة: ${title.ar}`
              : `You earned a new badge: ${title.en}`,
          message:
            lang === 'he'
              ? 'התג מוענק כהוקרה על פעולה שתרמה לקידום המסמכים והחלטות המשותפות.'
              : lang === 'ar'
              ? 'تُمنح الشارة تقديرًا لفعل ساعد في دفع المستندات والقرارات المشتركة قدمًا.'
              : 'Awarded in recognition of an action that helped move documents and shared decisions forward.',
        };
      }
      return {
        userId,
        type: 'badge_earned',
        title: translations.en.title,
        message: translations.en.message,
        translations,
        relatedEntityId: badge.key,
        relatedEntityType: 'badge',
        actionUrl,
        read: false,
      };
    });

    await svc.entities.Notification.bulkCreate(notifications);
  } catch (err) {
    console.error('[NOTIFY NEW BADGES] failed:', err?.message);
  }
}