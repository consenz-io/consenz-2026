import React from "react";
import { motion } from "framer-motion";
import { TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/components/LanguageContext";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

const VotesNeededCounter = React.memo(function VotesNeededCounter({ suggestion, document, sectionId }) {
  const { t } = useLanguage();

  // The participants count used by this badge comes from the document's stored
  // threshold (document.threshold), which is refreshed server-side whenever a
  // suggestion is accepted. No platform-wide voting/profile data is needed here —
  // it used to be loaded once per suggestion card, once per render.

  // חישוב כמה הצבעות נדרשות
  const calculateVotesNeeded = () => {
    if (!document || !suggestion) return 1;
    
    const proVotes = suggestion.proVotes || 0;
    const conVotes = suggestion.conVotes || 0;
    
    // שימוש ב-threshold הקבוע של המסמך (לא חישוב דינמי!)
    // ה-threshold מתעדכן רק כשהצעה מתקבלת
    const threshold = Math.max(2, document.threshold || 2);

    // חישוב הדלתא הנוכחית
    const currentDelta = proVotes - conVotes;
    
    // אם כבר עברנו את הסף, לא צריך הצבעות נוספות
    if (currentDelta >= threshold) {
      return 0;
    }

    // כמה הצבעות בעד נוספות נדרשות
    return threshold - currentDelta;
  };

  const { language } = useLanguage();
  const votesNeeded = calculateVotesNeeded();

  if (!suggestion || suggestion.status !== 'pending') {
    return null;
  }

  if (votesNeeded === 0 && suggestion.status === 'accepted') {
    return (
      <Badge className="bg-green-100 text-green-800 border-green-300 flex items-center gap-1">
        <TrendingUp className="w-3 h-3" />
        {t('passedConsensusThreshold')}
      </Badge>
    );
  }

  // Build return URL with scroll position
  const returnParams = new URLSearchParams();
  returnParams.set('id', document?.id);
  if (sectionId) returnParams.set('scrollTo', sectionId);
  if (suggestion?.id) returnParams.set('openSuggestion', suggestion.id);
  const returnUrl = `${createPageUrl("DocumentView")}?${returnParams.toString()}`;

  const threshold = Math.max(2, document?.threshold || 2);
  const proVotes = suggestion.proVotes || 0;
  const conVotes = suggestion.conVotes || 0;
  const delta = proVotes - conVotes;
  const progressPercent = Math.min(100, Math.max(0, (delta / threshold) * 100));
  const statusText = votesNeeded === 0
    ? (language === 'he' ? 'ההצעה עברה את הסף!' : language === 'ar' ? 'تجاوز الاقتراح العتبة!' : 'The proposal passed the threshold!')
    : votesNeeded === 1
    ? (language === 'he' ? 'עוד הצבעת בעד אחת וההצעה עוברת!' : language === 'ar' ? 'صوت مؤيد واحد فقط ويُقبل الاقتراح!' : '1 more pro vote and it passes!')
    : (language === 'he' ? `עוד ${votesNeeded} הצבעות בעד וההצעה עוברת!` : language === 'ar' ? `${votesNeeded} أصوات مؤيدة إضافية ويُقبل الاقتراح!` : `${votesNeeded} more pro votes and it passes!`);
  const isClose = votesNeeded > 0 && votesNeeded <= 2;

  return (
    <Link
      to={`${createPageUrl("UnderstandingConsensus")}?id=${document?.id}&returnUrl=${encodeURIComponent(returnUrl)}`}
      className="block group"
    >
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 group-hover:border-blue-200 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-600">
            {language === 'he' ? 'התקדמות לאישור' : language === 'ar' ? 'تقدم نحو القبول' : 'Progress to acceptance'}
          </span>
          <span className="text-xs font-bold text-slate-500">
            {`${Math.max(0, delta)}/${threshold}`}
          </span>
        </div>
        <div className="relative h-3 bg-slate-200 rounded-full overflow-hidden">
          <motion.div
            className={`h-full rounded-full transition-colors duration-300 ${isClose ? 'bg-amber-500' : 'bg-blue-400'}`}
            initial={false}
            animate={{ width: `${progressPercent}%` }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          />
        </div>
        {isClose ?
        <div className="mt-2 rounded-lg border-2 border-amber-300 bg-amber-50 px-2 py-1.5 text-center">
          <p className="text-sm md:text-base font-extrabold text-amber-900 leading-tight">{statusText}</p>
        </div> :
        <p className="text-xs mt-2 text-center font-medium text-slate-500">
          {statusText}
        </p>
        }
      </div>
    </Link>
  );
});

export default VotesNeededCounter;