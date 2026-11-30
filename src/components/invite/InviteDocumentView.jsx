import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Users, FileText } from 'lucide-react';
import InviteActions from './InviteActions';
import InviteUnavailable from './InviteUnavailable';
import { textSnippet } from './textSnippet';
import { buildDestinationPath } from '@/components/share/shareLinks';

const LABELS = {
  he: {
    badge: 'מסמך משותף',
    groupIn: 'בקבוצה',
    signIn: 'התחבר כדי להשתתף',
    open: 'למסמך',
  },
  ar: {
    badge: 'مستند مشترك',
    groupIn: 'في مجموعة',
    signIn: 'تسجيل الدخول للمشاركة',
    open: 'فتح المستند',
  },
  en: {
    badge: 'Shared document',
    groupIn: 'in group',
    signIn: 'Sign in to take part',
    open: 'Open the document',
  },
};

/** Invitation to take part in one document. */
export default function InviteDocumentView({ id, user, authLoading, language }) {
  const labels = LABELS[language] || LABELS.en;

  const { data, isLoading } = useQuery({
    queryKey: ['inviteDocument', id],
    queryFn: async () => {
      const docs = await base44.entities.Document.filter({ id }).catch(() => []);
      const document = docs?.[0] || null;
      if (!document) return { document: null, group: null, restricted: false };
      const group = document.groupId
        ? (await base44.entities.Group.filter({ id: document.groupId }).catch(() => []))?.[0] || null
        : null;
      return { document, group, restricted: group?.status === 'hidden' };
    },
    enabled: !!id,
    retry: 1,
    staleTime: 60 * 1000,
  });

  if (isLoading) {
    return (
      <Card className="shadow-xl border-slate-200">
        <CardContent className="p-6 md:p-8 space-y-4">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!data?.document || data.restricted) return <InviteUnavailable language={language} />;

  const { document, group } = data;
  const snippet = textSnippet(document.description, 260);

  return (
    <Card className="shadow-xl border-slate-200">
      <CardContent className="p-6 md:p-8 space-y-4">
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          <FileText className="w-3.5 h-3.5 me-1" aria-hidden="true" />
          {labels.badge}
        </Badge>

        <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-snug">{document.title}</h1>

        {group?.name && (
          <p className="flex items-center gap-1.5 text-sm text-slate-500">
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{labels.groupIn} {group.name}</span>
          </p>
        )}

        {snippet && <p className="text-slate-700 leading-relaxed">{snippet}</p>}

        <InviteActions
          user={user}
          authLoading={authLoading}
          destination={buildDestinationPath('document', id)}
          signInLabel={labels.signIn}
          openLabel={labels.open}
          language={language}
        />
      </CardContent>
    </Card>
  );
}