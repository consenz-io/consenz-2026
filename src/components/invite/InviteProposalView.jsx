import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ThumbsUp, ThumbsDown, FileText } from 'lucide-react';
import InviteActions from './InviteActions';
import InviteUnavailable from './InviteUnavailable';
import { textSnippet } from './textSnippet';
import { buildDestinationPath } from '@/components/share/shareLinks';

const LABELS = {
  he: {
    proposalIn: 'הצעה במסמך',
    signIn: 'התחבר כדי להצביע',
    open: 'להצעה',
    proposedText: 'הטקסט המוצע',
    support: 'בעד',
    oppose: 'נגד',
    types: { new_section: 'סעיף חדש', edit_section: 'עריכת סעיף', delete_section: 'מחיקת סעיף', edit_suggestion: 'עריכת הצעה' },
    statuses: { pending: 'פתוחה להצבעה', accepted: 'התקבלה', rejected: 'נדחתה', discussion: 'בדיון' },
  },
  ar: {
    proposalIn: 'اقتراح في المستند',
    signIn: 'تسجيل الدخول للتصويت',
    open: 'فتح الاقتراح',
    proposedText: 'النص المقترح',
    support: 'مؤيد',
    oppose: 'معارض',
    types: { new_section: 'بند جديد', edit_section: 'تعديل بند', delete_section: 'حذف بند', edit_suggestion: 'تعديل اقتراح' },
    statuses: { pending: 'مفتوح للتصويت', accepted: 'مقبول', rejected: 'مرفوض', discussion: 'قيد النقاش' },
  },
  en: {
    proposalIn: 'Proposal in',
    signIn: 'Sign in to vote',
    open: 'Open the proposal',
    proposedText: 'Proposed text',
    support: 'for',
    oppose: 'against',
    types: { new_section: 'New clause', edit_section: 'Clause edit', delete_section: 'Clause deletion', edit_suggestion: 'Edit proposal' },
    statuses: { pending: 'Open for voting', accepted: 'Accepted', rejected: 'Rejected', discussion: 'In discussion' },
  },
};

/** Invitation to vote on one proposal. */
export default function InviteProposalView({ id, user, authLoading, language }) {
  const labels = LABELS[language] || LABELS.en;

  const { data, isLoading } = useQuery({
    queryKey: ['inviteProposal', id],
    queryFn: async () => {
      const suggestion = await base44.entities.Suggestion.get(id).catch(() => null);
      if (!suggestion) return { suggestion: null, document: null, restricted: false };
      const docs = await base44.entities.Document.filter({ id: suggestion.documentId }).catch(() => []);
      const document = docs?.[0] || null;
      // A proposal inside a hidden group's document is never revealed by a link.
      const group = document?.groupId
        ? (await base44.entities.Group.filter({ id: document.groupId }).catch(() => []))?.[0] || null
        : null;
      return { suggestion, document, restricted: group?.status === 'hidden' };
    },
    enabled: !!id,
    retry: 1,
    staleTime: 60 * 1000,
  });

  if (isLoading) {
    return (
      <Card className="shadow-xl border-slate-200">
        <CardContent className="p-6 md:p-8 space-y-4">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    );
  }

  const suggestion = data?.suggestion;
  if (!suggestion || data?.restricted) return <InviteUnavailable language={language} />;

  const explanation = textSnippet(suggestion.explanation, 200);
  const proposedText = suggestion.type === 'delete_section' ? '' : textSnippet(suggestion.newContent, 260);
  const typeLabel = labels.types[suggestion.type] || labels.types.new_section;
  const statusLabel = labels.statuses[suggestion.status] || labels.statuses.pending;

  return (
    <Card className="shadow-xl border-slate-200">
      <CardContent className="p-6 md:p-8 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{typeLabel}</Badge>
          <Badge variant="outline">{statusLabel}</Badge>
        </div>

        <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-snug">{suggestion.title}</h1>

        {data?.document?.title && (
          <p className="flex items-center gap-1.5 text-sm text-slate-500">
            <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{labels.proposalIn} {data.document.title}</span>
          </p>
        )}

        {explanation && <p className="text-sm text-slate-600 leading-relaxed">{explanation}</p>}

        {proposedText && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500 mb-1">{labels.proposedText}</p>
            <p className="text-slate-800 leading-relaxed">{proposedText}</p>
          </div>
        )}

        <div className="flex items-center gap-4 text-sm text-slate-600 border-t border-slate-200 pt-4">
          <span className="inline-flex items-center gap-1.5">
            <ThumbsUp className="w-4 h-4 text-green-600" aria-hidden="true" />
            {suggestion.proVotes || 0} {labels.support}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ThumbsDown className="w-4 h-4 text-red-500" aria-hidden="true" />
            {suggestion.conVotes || 0} {labels.oppose}
          </span>
        </div>

        <InviteActions
          user={user}
          authLoading={authLoading}
          destination={buildDestinationPath('proposal', id)}
          signInLabel={labels.signIn}
          openLabel={labels.open}
          language={language}
        />
      </CardContent>
    </Card>
  );
}