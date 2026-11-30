import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link2Off } from 'lucide-react';

const LABELS = {
  he: {
    title: 'ההזמנה אינה זמינה',
    body: 'ייתכן שהקישור אינו תקין, שהדיון נמחק או שאין הרשאה לצפות בו.',
    home: 'לדף הבית',
  },
  ar: {
    title: 'الدعوة غير متاحة',
    body: 'قد يكون الرابط غير صالح، أو أن النقاش حُذف، أو لا توجد صلاحية لعرضه.',
    home: 'إلى الصفحة الرئيسية',
  },
  en: {
    title: 'Invitation not available',
    body: 'The link may be invalid, the discussion may have been deleted, or access may be restricted.',
    home: 'Go home',
  },
};

/** Shown when the invitation's target is missing, deleted or restricted. */
export default function InviteUnavailable({ language }) {
  const labels = LABELS[language] || LABELS.en;

  // A real 404 for crawlers, only once loading has finished and the target is missing.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'prerender-status-code';
    meta.content = '404';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  return (
    <Card className="shadow-xl border-slate-200">
      <CardContent className="p-6 md:p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto">
          <Link2Off className="w-6 h-6 text-slate-500" aria-hidden="true" />
        </div>
        <h1 className="text-lg md:text-xl font-bold text-slate-900">{labels.title}</h1>
        <p className="text-sm text-slate-600">{labels.body}</p>
        <Button asChild variant="outline" className="w-full">
          <Link to="/">{labels.home}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}