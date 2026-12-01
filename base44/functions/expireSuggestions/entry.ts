import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';
import { authorizeInternalOrUser } from '../../shared/authGate.ts';
import { expireDueSuggestions } from '../../shared/expireDueSuggestions.ts';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    // Auth: only the scheduled workflow trigger (internal token) or an admin
    // may run this app-wide maintenance sweep.
    const authUser = await base44.auth.me().catch(() => null);
    const { ok, response } = await authorizeInternalOrUser(base44, body, authUser);
    if (!ok) return response;

    const { expired } = await expireDueSuggestions(base44.asServiceRole);
    return Response.json({ success: true, expired });
  } catch (error) {
    console.error('[EXPIRE SUGGESTIONS ERROR]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}