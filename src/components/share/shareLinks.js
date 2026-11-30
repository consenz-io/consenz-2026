// Links for the three invitation flows: a proposal, a document and a group.
// Every shared link points at the public invitation page (/invite) so a
// signed-out visitor first sees why they were invited, then signs in and
// continues to the real destination.

export function buildInviteUrl(kind, id, token) {
  if (typeof window === 'undefined' || !id) return '';
  const params = new URLSearchParams({ type: kind, id });
  if (token) params.set('token', token);
  return `${window.location.origin}/invite?${params.toString()}`;
}

// Where a signed-in visitor lands from the invitation page.
export function buildDestinationPath(kind, id, token) {
  if (kind === 'proposal') return `/suggestiondetail?id=${id}`;
  if (kind === 'document') return `/documentview?id=${id}`;
  // A group token is accepted by the app-wide invite handler once signed in.
  if (token) return `/?groupInvite=${token}`;
  return `/groupview?id=${id}`;
}