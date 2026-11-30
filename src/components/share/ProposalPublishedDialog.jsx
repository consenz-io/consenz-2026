import React from 'react';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CheckCircle2 } from 'lucide-react';
import { useLanguage } from '@/components/LanguageContext';
import CopyLinkField from './CopyLinkField';
import { buildInviteUrl } from './shareLinks';

const LABELS = {
  he: {
    title: 'ההצעה פורסמה',
    subtitle: 'כדי שההצעה תעבור, צריך תומכים. שלח את הקישור למשתתפים.',
    view: 'להצעה',
    close: 'סגירה',
  },
  ar: {
    title: 'تم نشر الاقتراح',
    subtitle: 'لكي يُقبل الاقتراح يحتاج إلى مؤيدين. أرسل الرابط إلى المشاركين.',
    view: 'فتح الاقتراح',
    close: 'إغلاق',
  },
  en: {
    title: 'Proposal published',
    subtitle: 'A proposal needs supporters to pass. Send the link to participants.',
    view: 'Open the proposal',
    close: 'Close',
  },
};

/** Success screen shown right after a proposal is published, with its share link. */
export default function ProposalPublishedDialog({ suggestionId, onClose }) {
  const { language } = useLanguage();
  const labels = LABELS[language] || LABELS.en;

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-w-md">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-green-600" aria-hidden="true" />
          </div>
          <DialogHeader className="space-y-2 text-center">
            <DialogTitle className="text-center">{labels.title}</DialogTitle>
            <DialogDescription className="text-center">{labels.subtitle}</DialogDescription>
          </DialogHeader>
        </div>

        <CopyLinkField url={buildInviteUrl('proposal', suggestionId)} />

        <div className="flex flex-col sm:flex-row gap-2">
          <Button asChild variant="outline" className="flex-1">
            <Link to={`/suggestiondetail?id=${suggestionId}`}>{labels.view}</Link>
          </Button>
          <Button onClick={onClose} className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600">
            {labels.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}