import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Users, Globe, Lock } from 'lucide-react';
import InviteActions from './InviteActions';
import InviteUnavailable from './InviteUnavailable';
import { buildDestinationPath } from '@/components/share/shareLinks';

const LABELS = {
  he: {
    badge: 'הזמנה לקבוצה',
    signIn: 'התחבר כדי להצטרף',
    join: 'הצטרף לקבוצה',
    open: 'לקבוצה',
    participants: 'משתתפים',
    public: 'ציבורית',
    private: 'פרטית',
  },
  ar: {
    badge: 'دعوة إلى مجموعة',
    signIn: 'تسجيل الدخول للانضمام',
    join: 'الانضمام إلى المجموعة',
    open: 'فتح المجموعة',
    participants: 'مشاركون',
    public: 'عامة',
    private: 'خاصة',
  },
  en: {
    badge: 'Group invitation',
    signIn: 'Sign in to join',
    join: 'Join the group',
    open: 'Open the group',
    participants: 'participants',
    public: 'Public',
    private: 'Private',
  },
};

/** Invitation to join a whole group — no specific proposal. */
export default function InviteGroupView({ id, token, user, authLoading, language }) {
  const labels = LABELS[language] || LABELS.en;

  const { data, isLoading } = useQuery({
    queryKey: ['inviteGroup', id],
    queryFn: async () => {
      const groups = await base44.entities.Group.filter({ id }).catch(() => []);
      const group = groups?.[0] || null;
      if (!group) return { group: null, memberCount: null };
      const members = await base44.entities.GroupMember.filter({ groupId: id }).catch(() => []);
      return { group, memberCount: members?.length ?? null };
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
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    );
  }

  const group = data?.group;
  // A hidden group is never revealed through a shared link.
  if (!group || group.status === 'hidden') return <InviteUnavailable language={language} />;

  const isPrivate = group.status === 'private';
  const StatusIcon = isPrivate ? Lock : Globe;

  return (
    <Card className="shadow-xl border-slate-200">
      <CardContent className="p-6 md:p-8 space-y-4">
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          <Users className="w-3.5 h-3.5 me-1" aria-hidden="true" />
          {labels.badge}
        </Badge>

        <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-snug">{group.name}</h1>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={isPrivate ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'}>
            <StatusIcon className="w-3 h-3 me-1" aria-hidden="true" />
            {isPrivate ? labels.private : labels.public}
          </Badge>
          {typeof data.memberCount === 'number' && (
            <Badge variant="outline">
              <Users className="w-3 h-3 me-1" aria-hidden="true" />
              {data.memberCount} {labels.participants}
            </Badge>
          )}
        </div>

        {group.description && <p className="text-slate-700 leading-relaxed">{group.description}</p>}

        <InviteActions
          user={user}
          authLoading={authLoading}
          destination={buildDestinationPath('group', id, token)}
          signInLabel={labels.signIn}
          openLabel={token ? labels.join : labels.open}
          language={language}
        />
      </CardContent>
    </Card>
  );
}