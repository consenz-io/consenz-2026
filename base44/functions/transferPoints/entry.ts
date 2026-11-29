import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { withUsersLock, resolveDisplayName, isRecordId } from '../../shared/pointsOperations.ts';
import { notifyPointsReceived } from '../../shared/pointsNotifications.ts';

// Moves points from the signed-in user to another user. Points are a single
// personal balance, so the sender's balance must cover the transfer.
//
// AUTH: any signed-in user.
// Guarded against: non-positive amounts, self-transfer, negative balance,
// and a retried request being applied twice (requestId idempotency key).

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const recipientUserId = body?.recipientUserId;
    const amount = Math.floor(Number(body?.amount));
    const requestId = typeof body?.requestId === 'string' ? body.requestId.slice(0, 64) : '';

    if (!isRecordId(recipientUserId)) {
      return Response.json({ error: 'INVALID_RECIPIENT' }, { status: 400 });
    }
    if (recipientUserId === user.id) {
      return Response.json({ error: 'CANNOT_TRANSFER_TO_SELF' }, { status: 400 });
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return Response.json({ error: 'INVALID_AMOUNT' }, { status: 400 });
    }

    const sr = base44.asServiceRole;

    // A retried request (double click, network retry) must not move points twice.
    if (requestId) {
      const existing = await sr.entities.PointsTransaction.filter({ requestId }, '-created_date', 1);
      if (existing.length > 0) return Response.json({ success: true, duplicate: true });
    }

    const recipientUsers = await sr.entities.User.filter({ id: recipientUserId });
    if (!recipientUsers[0]) {
      return Response.json({ error: 'RECIPIENT_NOT_FOUND' }, { status: 404 });
    }

    const [senderName, recipientName] = await Promise.all([
      resolveDisplayName(sr, user.id),
      resolveDisplayName(sr, recipientUserId),
    ]);

    const outcome = await withUsersLock([user.id, recipientUserId], async () => {
      // Balances are read inside the lock so a concurrent spend cannot leave
      // the sender negative or overwrite the recipient's newer balance.
      const [senders, recipients] = await Promise.all([
        sr.entities.User.filter({ id: user.id }),
        sr.entities.User.filter({ id: recipientUserId }),
      ]);
      const sender = senders[0];
      const recipient = recipients[0];
      if (!sender) return { error: 'UNAUTHORIZED' };
      if (!recipient) return { error: 'RECIPIENT_NOT_FOUND' };

      const senderBalance = sender.points ?? 1000;
      if (senderBalance < amount) return { error: 'INSUFFICIENT_POINTS' };
      const recipientBalance = recipient.points ?? 1000;

      await Promise.all([
        sr.entities.User.update(user.id, { points: senderBalance - amount }),
        sr.entities.User.update(recipientUserId, { points: recipientBalance + amount }),
      ]);

      await Promise.all([
        sr.entities.PointsTransaction.create({
          userId: user.id,
          amount: -amount,
          action: 'points_transferred_out',
          description: `Points transferred to ${recipientName}`,
          counterpartyUserId: recipientUserId,
          counterpartyName: recipientName,
          requestId: requestId || null,
        }),
        sr.entities.PointsTransaction.create({
          userId: recipientUserId,
          amount,
          action: 'points_transferred_in',
          description: `Points received from ${senderName}`,
          counterpartyUserId: user.id,
          counterpartyName: senderName,
          requestId: requestId || null,
        }),
      ]);

      return { balance: senderBalance - amount };
    });

    if (outcome.error) {
      const status = outcome.error === 'INSUFFICIENT_POINTS' ? 400 : 403;
      return Response.json({ error: outcome.error }, { status });
    }

    await notifyPointsReceived(sr, {
      userId: recipientUserId,
      amount,
      giverName: senderName,
      kind: 'transfer',
    });

    return Response.json({ success: true, balance: outcome.balance });
  } catch (error) {
    console.error('[transferPoints] Error:', error);
    return Response.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}