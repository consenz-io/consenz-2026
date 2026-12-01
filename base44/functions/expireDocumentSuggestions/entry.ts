import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { expireDueSuggestions } from '../../shared/expireDueSuggestions.ts';

/**
 * On-demand expiry for one document.
 *
 * The document page calls this when it loads a document that still holds
 * pending suggestions whose voting time has ended, so closing them does not
 * depend on the scheduled workflow being active.
 *
 * Any signed-in user may trigger it: the work is limited to suggestions whose
 * deadline already passed, and running it twice changes nothing.
 */
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { documentId } = await req.json().catch(() => ({}));
    if (!documentId || typeof documentId !== 'string') {
      return Response.json({ error: 'documentId is required' }, { status: 400 });
    }

    const { expired } = await expireDueSuggestions(base44.asServiceRole, { documentId });
    return Response.json({ success: true, expired });
  } catch (error) {
    console.error('[EXPIRE DOCUMENT SUGGESTIONS ERROR]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}