import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Loader2 } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";
import { formatLocalDate } from "@/components/utils/dateFormatter";
import { resolveCommentUrl } from "@/components/profile/resolveCommentUrl";
import { translateTransactionDescription } from "@/components/points/translateTransaction";

const actionLabels = {
  suggestion_created: { he: 'הצעה נוצרה', ar: 'تم إنشاء مقترح', en: 'Suggestion created' },
  vote_received: { he: 'התקבלה הצבעה', ar: 'تم استلام تصويت', en: 'Vote received' },
  vote_canceled: { he: 'הצבעה בוטלה', ar: 'تم إلغاء تصويت', en: 'Vote canceled' },
  suggestion_accepted: { he: 'הצעה התקבלה', ar: 'تم قبول مقترح', en: 'Suggestion accepted' },
  vote_influenced_acceptance: { he: 'הצבעה השפיעה על קבלה', ar: 'أثر التصويت على القبول', en: 'Vote influenced acceptance' },
  vote_influenced_rejection: { he: 'הצבעה השפיעה על דחייה', ar: 'أثر التصويت على الرفض', en: 'Vote influenced rejection' },
  comment_like_received: { he: 'קיבלת לייק על תגובה', ar: 'حصلت على إعجاب على تعليق', en: 'Comment like received' },
  comment_like_removed: { he: 'בוטל לייק על תגובה', ar: 'تم إلغاء إعجاب على تعليق', en: 'Comment like removed' },
  points_transferred_out: { he: 'העברת נקודות', ar: 'تحويل نقاط', en: 'Points transferred' },
  points_transferred_in: { he: 'קיבלת נקודות', ar: 'نقاط مستلمة', en: 'Points received' },
  admin_points_granted: { he: 'מענק נקודות', ar: 'منح نقاط', en: 'Points granted' },
};

export default function PointsHistoryList({ transactions = [], truncated = false }) {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const [resolvingId, setResolvingId] = useState(null);

  const handleClick = async (tx) => {
    // Fast path — pre-computed URL from the backend
    if (tx.actionUrl) {
      navigate(tx.actionUrl);
      return;
    }
    // Fallback — legacy transaction without actionUrl; resolve the comment URL
    if (tx.relatedEntityType === 'comment' && tx.relatedEntityId) {
      setResolvingId(tx.id);
      try {
        const url = await resolveCommentUrl(tx.relatedEntityId);
        if (url) navigate(url);
      } finally {
        setResolvingId(null);
      }
    }
  };

  if (transactions.length === 0) {
    return (
      <p className="text-slate-500 text-sm text-center py-8">
        {language === 'he' ? 'אין היסטוריית נקודות עדיין' : language === 'ar' ? 'لا يوجد تاريخ نقاط بعد' : 'No points history yet'}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {transactions.map((tx) => {
        const isPositive = (tx.amount || 0) > 0;
        const label = actionLabels[tx.action]?.[language] || actionLabels[tx.action]?.en || tx.action;
        const isCommentLike = tx.action === 'comment_like_received' || tx.action === 'comment_like_removed';
        const isClickable = isCommentLike && (tx.actionUrl || (tx.relatedEntityType === 'comment' && tx.relatedEntityId));
        const isResolving = resolvingId === tx.id;
        return (
          <div
            key={tx.id}
            onClick={() => isClickable && !isResolving && handleClick(tx)}
            className={`flex items-center justify-between gap-3 p-3 rounded-lg border bg-white transition-all ${
              isClickable ? 'cursor-pointer hover:shadow-sm hover:border-blue-300' : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className={`flex items-center justify-center w-8 h-8 rounded-full flex-shrink-0 ${
                isPositive ? 'bg-green-100' : 'bg-red-100'
              }`}>
                {isResolving
                  ? <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                  : isPositive
                  ? <TrendingUp className="w-4 h-4 text-green-600" />
                  : <TrendingDown className="w-4 h-4 text-red-600" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <Badge variant="outline" className="text-xs font-semibold">
                    {label}
                  </Badge>
                  <span className="text-xs text-slate-500">
                    {formatLocalDate(tx.created_date, 'DD/MM/YYYY')}
                  </span>
                </div>
                {tx.description && (
                  <p className="text-sm text-slate-700 truncate">{translateTransactionDescription(tx, language)}</p>
                )}
              </div>
            </div>
            <span className={`text-sm font-bold flex-shrink-0 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
              {isPositive ? '+' : ''}{tx.amount}
            </span>
          </div>
        );
      })}
      {truncated && (
        <p className="text-xs text-slate-500 text-center pt-2">
          {language === 'he' ? 'מוצגות 200 הפעולות האחרונות' : language === 'ar' ? 'يتم عرض آخر 200 عملية' : 'Showing the latest 200 entries'}
        </p>
      )}
    </div>
  );
}