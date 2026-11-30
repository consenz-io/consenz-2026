import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogIn, UserPlus, Loader2 } from 'lucide-react';
import InviteMotivation from './InviteMotivation';

const LABELS = {
  he: { joinFree: 'הצטרפות בחינם', haveAccount: 'יש לי חשבון', hint: 'פחות מדקה, בלי כרטיס אשראי.' },
  ar: { joinFree: 'انضمام مجاني', haveAccount: 'لديّ حساب', hint: 'أقل من دقيقة، بلا بطاقة ائتمان.' },
  en: { joinFree: 'Join free', haveAccount: 'I have an account', hint: 'Under a minute, no credit card.' },
};

/**
 * The invitation page's call to action.
 * A signed-in visitor continues straight to the destination; a visitor who is
 * not signed in signs in (or registers) and is returned to that same destination.
 */
export default function InviteActions({ user, authLoading, destination, openLabel, kind = 'document', language }) {
  const labels = LABELS[language] || LABELS.en;
  const returnTo = encodeURIComponent(destination);

  if (authLoading) {
    return (
      <Button size="lg" disabled className="w-full">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      </Button>
    );
  }

  if (user) {
    return (
      <Button asChild size="lg" className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700">
        <Link to={destination}>{openLabel}</Link>
      </Button>
    );
  }

  return (
    <div className="space-y-3">
      <InviteMotivation kind={kind} language={language} />
      <div className="space-y-2">
        <Button asChild size="lg" className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700">
          <Link to={`/register?returnTo=${returnTo}`}>
            <UserPlus className="w-4 h-4 me-2" aria-hidden="true" />
            {labels.joinFree}
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="w-full">
          <Link to={`/login?returnTo=${returnTo}`}>
            <LogIn className="w-4 h-4 me-2" aria-hidden="true" />
            {labels.haveAccount}
          </Link>
        </Button>
      </div>
      <p className="text-xs text-slate-500 text-center">{labels.hint}</p>
    </div>
  );
}