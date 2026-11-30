import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy, Check, Share2 } from 'lucide-react';
import { useLanguage } from '@/components/LanguageContext';

const LABELS = {
  he: { copy: 'העתקה', copied: 'הקישור הועתק', share: 'שיתוף', field: 'קישור השיתוף' },
  ar: { copy: 'نسخ', copied: 'تم نسخ الرابط', share: 'مشاركة', field: 'رابط المشاركة' },
  en: { copy: 'Copy', copied: 'Link copied', share: 'Share', field: 'Share link' },
};

/** Read-only share link with a copy button (and native share when available). */
export default function CopyLinkField({ url }) {
  const { language } = useLanguage();
  const labels = LABELS[language] || LABELS.en;
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Older browsers: select the field so the visitor can copy manually.
      const input = document.getElementById('share-link-field');
      input?.select();
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share;

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id="share-link-field"
          value={url}
          readOnly
          dir="ltr"
          aria-label={labels.field}
          className="flex-1 text-xs"
          onFocus={(e) => e.target.select()}
        />
        <Button type="button" variant="outline" onClick={handleCopy} className="shrink-0 gap-2" aria-label={labels.copy}>
          {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
          <span className="hidden sm:inline">{copied ? labels.copied : labels.copy}</span>
        </Button>
        {canNativeShare && (
          <Button
            type="button"
            variant="outline"
            className="shrink-0"
            aria-label={labels.share}
            onClick={() => navigator.share({ url }).catch(() => {})}
          >
            <Share2 className="w-4 h-4" />
          </Button>
        )}
      </div>
      <p className="text-xs text-green-700 min-h-[1rem]" role="status">
        {copied ? labels.copied : ''}
      </p>
    </div>
  );
}