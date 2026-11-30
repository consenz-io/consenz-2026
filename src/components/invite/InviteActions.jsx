import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { LogIn, Loader2 } from 'lucide-react';

const LABELS = {
  he: { signIn: 'התחברות', createAccount: 'יצירת חשבון', hint: 'ההצטרפות חינמית ואורכת פחות מדקה.' },
  ar: { signIn: 'تسجيل الدخول', createAccount: 'إنشاء حساب', hint: 'الانضمام مجاني ويستغرق أقل من دقيقة.' },
  en: { signIn: 'Sign in', createAccount: 'Create account', hint: 'Joining is free and takes less than a minute.' },
};

/**
 * The invitation page's call to action.
 * A signed-in visitor continues straight to the destination; a visitor who is
 * not signed in signs in (or registers) and is returned to that same destination.
 */
export default function InviteActions({ user, authLoading, destination, signInLabel, openLabel, language }) {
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
    <div className="space-y-2">
      <Button asChild size="lg" className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700">
        <Link to={`/login?returnTo=${returnTo}`}>
          <LogIn className="w-4 h-4 me-2" aria-hidden="true" />
          {signInLabel}
        </Link>
      </Button>
      <Button asChild size="lg" variant="outline" className="w-full">
        <Link to={`/register?returnTo=${returnTo}`}>{labels.createAccount}</Link>
      </Button>
      <p className="text-xs text-slate-500 text-center pt-1">{labels.hint}</p>
    </div>
  );
}