import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import CopyLinkField from './CopyLinkField';
import { useLanguage } from '@/components/LanguageContext';

const NOTE = {
  he: 'כל מי שפותח את הקישור רואה את דף ההזמנה ויכול להתחבר כדי להשתתף.',
  ar: 'كل من يفتح الرابط يرى صفحة الدعوة ويمكنه تسجيل الدخول للمشاركة.',
  en: 'Anyone who opens the link sees the invitation page and can sign in to take part.',
};

/** Generic share dialog: one invitation link, with a copy button. */
export default function ShareLinkDialog({ open, onOpenChange, title, description, url }) {
  const { language } = useLanguage();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <CopyLinkField url={url} />
        <p className="text-xs text-slate-500">{NOTE[language] || NOTE.en}</p>
      </DialogContent>
    </Dialog>
  );
}