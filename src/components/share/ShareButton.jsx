import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/components/LanguageContext';
import ShareLinkDialog from './ShareLinkDialog';
import { buildInviteUrl } from './shareLinks';

const LABELS = {
  he: {
    proposal: { button: 'שתף הצעה', title: 'שיתוף ההצעה', description: 'שלח קישור למי שתרצה שיצביע על ההצעה.' },
    document: { button: 'שתף מסמך', title: 'שיתוף המסמך', description: 'שלח קישור למי שתרצה שישתתף בעיצוב המסמך.' },
    group: { button: 'הזמנת משתתפים', title: 'הזמנת משתתפים', description: 'שלח קישור למי שתרצה שיצטרף לקבוצה.' },
  },
  ar: {
    proposal: { button: 'مشاركة الاقتراح', title: 'مشاركة الاقتراح', description: 'أرسل رابطاً لمن تريد أن يصوّت على الاقتراح.' },
    document: { button: 'مشاركة المستند', title: 'مشاركة المستند', description: 'أرسل رابطاً لمن تريد أن يشارك في صياغة المستند.' },
    group: { button: 'دعوة مشاركين', title: 'دعوة مشاركين', description: 'أرسل رابطاً لمن تريد أن ينضم إلى المجموعة.' },
  },
  en: {
    proposal: { button: 'Share proposal', title: 'Share the proposal', description: 'Send a link to anyone you want to vote on it.' },
    document: { button: 'Share document', title: 'Share the document', description: 'Send a link to anyone you want to take part in it.' },
    group: { button: 'Invite participants', title: 'Invite participants', description: 'Send a link to anyone you want to join the group.' },
  },
};

/**
 * Opens the share dialog for one of the three invitation kinds.
 * `kind`: 'proposal' | 'document' | 'group'.
 */
export default function ShareButton({ kind, id, token, label, variant = 'outline', size = 'sm', className }) {
  const { language, isRTL } = useLanguage();
  const [open, setOpen] = useState(false);
  const labels = (LABELS[language] || LABELS.en)[kind] || LABELS.en[kind];

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <Share2 className={`w-4 h-4 ${isRTL ? 'ml-2' : 'mr-2'}`} aria-hidden="true" />
        {label || labels.button}
      </Button>
      <ShareLinkDialog
        open={open}
        onOpenChange={setOpen}
        title={labels.title}
        description={labels.description}
        url={buildInviteUrl(kind, id, token)}
      />
    </>
  );
}