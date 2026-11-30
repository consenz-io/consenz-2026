import React from 'react';
import { ThumbsUp, PenLine, Eye } from 'lucide-react';

const LABELS = {
  he: {
    headlines: {
      proposal: 'ההצעה הזו מחכה גם לקול שלך',
      document: 'המסמך הזה נכתב ביחד, ואפשר להצטרף',
      group: 'הקבוצה מנסחת ביחד, ואתה מוזמן',
    },
    points: [
      'מצביעים בעד או נגד כל הצעה',
      'מציעים ניסוח אחר לכל סעיף',
      'רואים בדיוק איך כל החלטה התקבלה',
    ],
  },
  ar: {
    headlines: {
      proposal: 'هذا الاقتراح ينتظر صوتك أيضاً',
      document: 'هذه الوثيقة تُكتب معاً، ويمكنك الانضمام',
      group: 'المجموعة تصوغ معاً، وأنت مدعو',
    },
    points: [
      'تصوّت مع أو ضد كل اقتراح',
      'تقترح صياغة أخرى لأي بند',
      'ترى بالضبط كيف اتُّخذ كل قرار',
    ],
  },
  en: {
    headlines: {
      proposal: 'This proposal is waiting for your vote too',
      document: 'This document is being written together, and you can join',
      group: 'The group drafts together, and you are invited',
    },
    points: [
      'Vote for or against each proposal',
      'Suggest different wording for any clause',
      'See exactly how every decision was made',
    ],
  },
};

const ICONS = [ThumbsUp, PenLine, Eye];

/** Short, scannable reasons to join, shown to a visitor who is not signed in. */
export default function InviteMotivation({ kind, language }) {
  const labels = LABELS[language] || LABELS.en;
  const headline = labels.headlines[kind] || labels.headlines.document;

  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
      <p className="font-semibold text-slate-900 mb-3 leading-snug">{headline}</p>
      <ul className="space-y-2">
        {labels.points.map((point, index) => {
          const Icon = ICONS[index];
          return (
            <li key={point} className="flex items-start gap-2 text-sm text-slate-700">
              <Icon className="w-4 h-4 mt-0.5 shrink-0 text-blue-600" aria-hidden="true" />
              <span className="leading-snug">{point}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}