import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { addPointsAtomic, resolveDisplayName, isRecordId } from '../../shared/pointsOperations.ts';
import { notifyPointsReceived } from '../../shared/pointsNotifications.ts';
import { checkDocumentAuthorization } from '../../shared/documentAuth.ts';

// Sanity bound on a single grant. Document admins may grant without a running
// limit (see the points rules), but one call can never mint an unbounded amount.
const MAX_GRANT_PER_CALL = 100000;

// Grants points to another user, without a limit, on behalf of a document
// admin. The points land in the recipient's single personal balance.
//
// AUTH: the caller must be an admin of at least one document (DocumentAdmin).
// The document that carries the admin rights is recorded on the transaction.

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
    if (amount > MAX_GRANT_PER_CALL) {
      return Response.json({ error: 'AMOUNT_EXCEEDS_CAP' }, { status: 400 });
    }

    const sr = base44.asServiceRole;

    // Admin rights come from the documents the caller administers, never from
    // anything the client sends. A DocumentAdmin record is not proof on its own:
    // the entity's create rule is open, so any user can mint one naming
    // themselves admin of any document. checkDocumentAuthorization accepts only
    // a record whose created_by_id is the document's original creator (or the
    // creator / a system admin) — provenance the platform sets, not the client.
    const adminRows = await sr.entities.DocumentAdmin.filter({ userId: user.id }, '-created_date', 20);
    let documentId = null;
    for (const row of adminRows) {
      if (!isRecordId(row.documentId)) continue;
      const { authorized, document } = await checkDocumentAuthorization(base44, row.documentId, user);
      if (authorized && document) {
        documentId = document.id;
        break;
      }
    }
    if (!documentId) {
      return Response.json({ error: 'NOT_DOCUMENT_ADMIN' }, { status: 403 });
    }

    if (requestId) {
      const existing = await sr.entities.PointsTransaction.filter({ requestId }, '-created_date', 1);
      if (existing.length > 0) return Response.json({ success: true, duplicate: true });
    }

    const recipientUsers = await sr.entities.User.filter({ id: recipientUserId });
    if (!recipientUsers[0]) {
      return Response.json({ error: 'RECIPIENT_NOT_FOUND' }, { status: 404 });
    }

    const [granterName, document] = await Promise.all([
      resolveDisplayName(sr, user.id),
      sr.entities.Document.get(documentId).catch(() => null),
    ]);

    const result = await addPointsAtomic(
      sr,
      recipientUserId,
      amount,
      'admin_points_granted',
      `Points granted by ${granterName}`,
      documentId,
      'document',
      {
        counterpartyUserId: user.id,
        counterpartyName: granterName,
        documentTitle: document?.title || '',
        requestId: requestId || null,
      }
    );

    if (result.error) {
      return Response.json({ error: result.error }, { status: 400 });
    }

    await notifyPointsReceived(sr, {
      userId: recipientUserId,
      amount,
      giverName: granterName,
      kind: 'grant',
    });

    return Response.json({ success: true });
  } catch (error) {
    console.error('[grantPoints] Error:', error);
    return Response.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}