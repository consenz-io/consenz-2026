import { awardRejectionVotePoints } from './rejectionVotePoints.ts';

/**
 * Closes suggestions whose voting time has run out.
 *
 * Shared by the scheduled maintenance function (expireSuggestions) and the
 * on-demand one (expireDocumentSuggestions), which the document page calls when
 * it loads a document that still holds expired-but-pending suggestions — so the
 * platform does not depend on the scheduled workflow being active.
 *
 * `base44` must be the service-role client. Passing `documentId` limits the work
 * to one document.
 */
export async function expireDueSuggestions(base44, { documentId = null } = {}) {
  const query = { status: 'pending' };
  if (documentId) query.documentId = documentId;

  const pendingSuggestions = await base44.entities.Suggestion.filter(query);
  const now = Date.now();
  const expired = pendingSuggestions.filter(
    (s) => s.timerEndsAt && new Date(s.timerEndsAt).getTime() <= now
  );

  if (expired.length === 0) return { expired: 0 };

  // The document is fetched once when the caller scoped the work to one document.
  let scopedDocument = null;
  if (documentId) {
    const docs = await base44.entities.Document.filter({ id: documentId }).catch(() => []);
    scopedDocument = docs[0] || null;
  }

  let processedCount = 0;
  for (const suggestion of expired) {
    // Fetch the document BEFORE rejecting so the acceptance threshold is frozen
    // at rejection time: the rejected card shows that threshold, not the live
    // document threshold which may have changed since.
    let rejectionThreshold = scopedDocument?.threshold ?? 2;
    if (!scopedDocument) {
      try {
        const docs = await base44.entities.Document.filter({ id: suggestion.documentId });
        if (docs[0]?.threshold != null) rejectionThreshold = docs[0].threshold;
      } catch (docErr) {
        console.error('[EXPIRE SUGGESTIONS] Failed to fetch document for threshold:', docErr.message);
      }
    }

    // ── Race guard vs processAcceptance (H2) ──────────────────────────
    // Only expire a suggestion that is STILL pending AND NOT currently locked
    // for acceptance. If processAcceptance already won the lock or accepted it,
    // the conditional update does not apply to this row.
    await base44.entities.Suggestion.updateMany(
      { id: suggestion.id, status: 'pending', acceptanceLock: false },
      { $set: { status: 'rejected', rejectedByAdmin: false, thresholdAtRejection: rejectionThreshold } }
    );
    // Verified by reading the record back: the SDK's updateMany response shape
    // is not relied upon for a modified count.
    const rejectedSuggestion = await base44.entities.Suggestion.get(suggestion.id);
    if (!rejectedSuggestion || rejectedSuggestion.status !== 'rejected') {
      console.log('[EXPIRE SUGGESTIONS] Skipping — acceptance in progress or already resolved:', suggestion.id);
      continue;
    }

    const votes = await base44.entities.Vote.filter({ suggestionId: suggestion.id });

    const recipientUserIds = new Set();
    if (suggestion.created_by_id) recipientUserIds.add(suggestion.created_by_id);
    votes.forEach((v) => { if (v.userId) recipientUserIds.add(v.userId); });

    for (const userId of recipientUserIds) {
      const isCreator = userId === suggestion.created_by_id;
      await base44.entities.Notification.create({
        userId,
        type: 'suggestion_expiring',
        title: isCreator ? 'ההצעה שלך פגה תוקף' : 'הצעה פגה תוקף',
        message: `"${suggestion.title || 'הצעה'}" לא קיבלה מספיק תמיכה בזמן הקצוב ונדחתה.`,
        relatedEntityId: suggestion.id,
        relatedEntityType: 'suggestion',
        read: false,
        actionUrl: `/suggestiondetail?id=${suggestion.id}`,
      });
    }

    // Expiry is a rejection — the opposing voters are rewarded for it.
    await awardRejectionVotePoints(base44, { ...suggestion, status: 'rejected' });

    processedCount++;
  }

  return { expired: processedCount };
}