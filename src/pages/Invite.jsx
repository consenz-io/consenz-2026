import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useLanguage } from '@/components/LanguageContext';
import InviteShell from '@/components/invite/InviteShell';
import InviteProposalView from '@/components/invite/InviteProposalView';
import InviteDocumentView from '@/components/invite/InviteDocumentView';
import InviteGroupView from '@/components/invite/InviteGroupView';
import InviteUnavailable from '@/components/invite/InviteUnavailable';

const KINDS = ['proposal', 'document', 'group'];

/**
 * Public invitation page for the three share flows:
 * /invite?type=proposal&id=…  /invite?type=document&id=…  /invite?type=group&id=…&token=…
 * It renders for signed-out visitors too, and the call to action returns them
 * to the right destination after sign-in.
 */
export default function Invite() {
  const { language, isRTL } = useLanguage();
  const [searchParams] = useSearchParams();
  const kind = searchParams.get('type');
  const id = searchParams.get('id');
  const token = searchParams.get('token') || '';

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let active = true;
    base44.auth.me()
      .then((me) => { if (active) setUser(me || null); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  const validKind = KINDS.includes(kind);

  return (
    <InviteShell language={language} isRTL={isRTL}>
      {!validKind || !id ? (
        <InviteUnavailable language={language} />
      ) : kind === 'proposal' ? (
        <InviteProposalView id={id} user={user} authLoading={authLoading} language={language} />
      ) : kind === 'document' ? (
        <InviteDocumentView id={id} user={user} authLoading={authLoading} language={language} />
      ) : (
        <InviteGroupView id={id} token={token} user={user} authLoading={authLoading} language={language} />
      )}
    </InviteShell>
  );
}