import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ThumbsUp, ThumbsDown, Clock, ShieldX, Timer, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { useLanguage } from "@/components/LanguageContext";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import CounterTooltip from "./CounterTooltip";
import { parseUserDate } from "@/components/utils/dateFormatter";

// Boundary-aligned countdown: instead of a per-card setInterval(60s) that
// re-renders every card every minute regardless of distance to expiry, this
// schedules a single setTimeout at the next display-granularity boundary.
// A card showing "3d" won't re-render for ~24h; "5h" won't re-render for ~1h;
// only sub-hour cards update per-minute. Eliminates N concurrent intervals.
function useTimeRemaining(timerEndsAt) {
  const [remaining, setRemaining] = React.useState(() => {
    if (!timerEndsAt) return null;
    return Math.max(0, new Date(timerEndsAt) - Date.now());
  });

  useEffect(() => {
    if (!timerEndsAt) {setRemaining(null);return;}

    let timer;
    const scheduleNext = () => {
      const ms = Math.max(0, new Date(timerEndsAt) - Date.now());
      setRemaining(ms);
      if (ms <= 0) return; // expired — no more updates

      const totalMinutes = Math.floor(ms / 60000);
      const hours = Math.floor(totalMinutes / 60);
      const days = Math.floor(hours / 24);
      let granularity;
      if (days >= 2) granularity = 24 * 60 * 60 * 1000; // day boundary
      else if (hours >= 1) granularity = 60 * 60 * 1000; // hour boundary
      else granularity = 60000; // minute boundary

      let delay = ms % granularity || granularity;
      delay = Math.max(delay, 1000); // never tighter than 1s
      timer = setTimeout(scheduleNext, delay);
    };

    scheduleNext();
    return () => clearTimeout(timer);
  }, [timerEndsAt]);

  return remaining;
}

function formatRemaining(ms, language) {
  if (ms === null) return null;
  if (ms <= 0) return language === 'he' ? 'פג תוקף' : language === 'ar' ? 'انتهت' : 'Expired';
  const totalMinutes = Math.floor(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const days = Math.floor(hours / 24);
  if (days >= 2) return language === 'he' ? `${days} ימים` : language === 'ar' ? `${days} أيام` : `${days}d`;
  if (hours >= 1) return language === 'he' ? `${hours} שע'` : language === 'ar' ? `${hours} س` : `${hours}h`;
  return language === 'he' ? `${totalMinutes} דק'` : language === 'ar' ? `${totalMinutes} د` : `${totalMinutes}m`;
}

/**
 * VotingProgressSection
 * Shows a progress bar toward the acceptance threshold + full-width vote buttons.
 */
export default function VotingProgressSection({ suggestion, document, userVote, voteMutation, isRTL, readOnly = false, onLoginRequired, acceptedDate, rejectedDate, rejectedByAdmin, sourceSuggestion }) {
  const { t, language } = useLanguage();
  const msRemaining = useTimeRemaining(suggestion?.timerEndsAt);
  const timeLabel = formatRemaining(msRemaining, language);
  const isUrgent = msRemaining !== null && msRemaining > 0 && msRemaining < 6 * 60 * 60 * 1000; // < 6 hours

  // Check if timer has expired on the frontend (even if status is still 'pending' — cron may not have run yet)
  const isTimerExpired = suggestion?.timerEndsAt && new Date(suggestion.timerEndsAt) <= new Date();
  // Treat as effectively read-only when the suggestion is closed (accepted/rejected)
  // OR the timer has expired. `readOnly` (e.g. user not logged in) alone should NOT
  // freeze the display — the suggestion is still open, so non-logged-in users should
  // see the active "supporters needed" message and blue bar, with buttons that
  // redirect to login on click.
  const isClosed = suggestion?.status && suggestion.status !== 'pending';
  const effectiveReadOnly = isClosed || isTimerExpired;

  // For accepted suggestions, freeze the threshold at what it was at acceptance time.
  // At the moment of acceptance, delta >= threshold exactly, so delta itself is the frozen threshold.
  const isAccepted = suggestion?.status === 'accepted';
  const isAdminAccepted = suggestion?.approvedByAdmin && suggestion?.status === 'accepted';
  const isAdminRejected = suggestion?.rejectedByAdmin && suggestion?.status === 'rejected';
  // delete_section type — the suggestion represents a community vote to remove a section
  const isDeleteSection = suggestion?.type === 'delete_section';
  // Existing section (passed as a plain section without a suggestion status) —
  // already part of the document, so display it as accepted rather than "did not reach threshold".
  const isExistingSection = !suggestion?.status;

  // For an existing section whose content came from an accepted suggestion,
  // use that suggestion's vote counts for the display.
  const proVotes = isExistingSection ?
  sourceSuggestion?.proVotes || 0 :
  suggestion.proVotes || 0;
  const conVotes = isExistingSection ?
  sourceSuggestion?.conVotes || 0 :
  suggestion.conVotes || 0;
  // For delete_section: swap display so "pro" = section supporters, "con" = section opponents
  const displayProVotes = isDeleteSection ? conVotes : proVotes;
  const displayConVotes = isDeleteSection ? proVotes : conVotes;
  const delta = proVotes - conVotes;

  // For rejected suggestions, freeze the threshold at what it was required
  // at rejection time (thresholdAtRejection). Only when an admin returns the
  // suggestion to voting is that field cleared, so the live document.threshold
  // takes over again. Legacy rejected suggestions without the field fall back
  // to the live document threshold.
  const isRejected = suggestion?.status === 'rejected';
  const threshold = isAccepted ?
  Math.max(2, delta) :
  isRejected && suggestion?.thresholdAtRejection != null ?
  Math.max(2, suggestion.thresholdAtRejection) :
  Math.max(2, document?.threshold || 2);

  // How many more pro votes needed
  const votesNeeded = isExistingSection ? 0 : Math.max(0, threshold - delta);
  const passed = isExistingSection || isDeleteSection && isAccepted || delta >= threshold;

  // Progress: 0% = delta of 0 (or negative), 100% = delta >= threshold
  // Map [0, threshold] to [0%, 100%], clamped
  const progressPercent = isExistingSection || isDeleteSection && isAccepted ?
  100 :
  Math.min(100, Math.max(0, delta / threshold * 100));

  // Simulate what a pro/con vote would do
  const afterProDelta = delta + (userVote?.vote === 'pro' ? 0 : userVote?.vote === 'con' ? 2 : 1);
  const afterConDelta = delta + (userVote?.vote === 'con' ? 0 : userVote?.vote === 'pro' ? -2 : -1);
  const afterProProgress = Math.min(100, Math.max(0, afterProDelta / threshold * 100));
  const afterConProgress = Math.min(100, Math.max(0, afterConDelta / threshold * 100));

  const [hoverVote, setHoverVote] = React.useState(null); // 'pro' | 'con' | null

  const displayProgress = hoverVote === 'pro' ?
  afterProProgress :
  hoverVote === 'con' ?
  afterConProgress :
  progressPercent;

  const barColor = isAdminAccepted ?
  (isDeleteSection ? 'bg-red-500' : 'bg-green-500') :
  passed ?
  isDeleteSection ? 'bg-red-500' : 'bg-green-500' :
  effectiveReadOnly ?
  'bg-red-400' :
  hoverVote === 'pro' ?
  'bg-blue-500' :
  hoverVote === 'con' ?
  'bg-red-400' :
  'bg-blue-400';

  const createdByText = language === 'he' ? 'נוצר על ידי מנהל/ת' : language === 'ar' ? 'أنشئ بواسطة المشرف' : 'Created by admin';
  const acceptedLabel = language === 'he' ? 'התקבלה' : language === 'ar' ? 'تم القبول' : 'Accepted';
  const deletedLabel = language === 'he' ? 'נמחק בהצבעת קהילה' : language === 'ar' ? 'حذف بتصويت المجتمع' : 'Deleted by community vote';
  const adminAcceptedLabel = language === 'he' ? 'אושרה על ידי מנהל' : language === 'ar' ? 'تمت الموافقة من المشرف' : 'Approved by admin';
  const adminRejectedLabel = language === 'he' ? 'נדחתה על ידי מנהל' : language === 'ar' ? 'تم رفضها من المشرف' : 'Rejected by admin';
  const datePrefix = language === 'he' ? 'ב-' : language === 'ar' ? 'في ' : 'on ';
  const acceptedVotesText = language === 'he' ?
  `✓ התקבלה — ${proVotes} בעד, ${conVotes} נגד` :
  language === 'ar' ?
  `✓ تم القبول — ${proVotes} مع, ${conVotes} ضد` :
  `✓ Accepted — ${proVotes} pro, ${conVotes} con`;
  const passedText = language === 'he' ? '✓ עבר את סף הקונצנזוס!' : language === 'ar' ? '✓ تجاوز عتبة الإجماع!' : '✓ Passed consensus threshold!';

  // For passed/existing sections the full label + date is shown below the bar,
  // so the status text only carries the checkmark here.
  const passedStatusText = '✓';

  // Does the hovered pro vote reach the threshold? If so, this is the deciding vote.
  const proWouldPass = hoverVote === 'pro' && afterProDelta >= threshold && !passed;

  // Close to the threshold — surface the remaining gap as a prominent banner.
  const isClose = !effectiveReadOnly && !passed && !isExistingSection && votesNeeded > 0 && votesNeeded <= 2;

  // Date formatter for below-bar status text (accepted/rejected/admin labels + date)
  const formatStatusDate = (date) => parseUserDate(date).toLocaleString(
    language === 'he' ? 'he-IL' : language === 'ar' ? 'ar-SA' : 'en-GB',
    { timeZone: 'Asia/Jerusalem', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
  );

  const statusText = isAdminAccepted ?
  passedStatusText :
  isAdminRejected ?
  '✗' :
  effectiveReadOnly ?
  isExistingSection ?
  passedStatusText :
  passed ?
  passedStatusText :
  isTimerExpired && !readOnly ?
  language === 'he' ? `פג תוקף ההצבעה — חסרו ${votesNeeded} תומכים` : language === 'ar' ? `انتهت مدة التصويت — نقص ${votesNeeded} مؤيدين` : `Voting period ended — ${votesNeeded} supporters short` :
  language === 'he' ? `לא הגיע לסף — חסרו ${votesNeeded} תומכים` : language === 'ar' ? `لم يصل للعتبة — نقص ${votesNeeded} مؤيدين` : `Did not reach threshold — ${votesNeeded} supporters short` :
  passed ?
  passedStatusText :
  hoverVote === 'pro' && userVote?.vote === 'pro' ?
  language === 'he' ? 'הצבעת בעד • לחץ/י שוב לביטול' : language === 'ar' ? 'صوتك مع • اضغط مجدداً للإلغاء' : 'You voted pro • click again to remove' :
  hoverVote === 'con' && userVote?.vote === 'con' ?
  language === 'he' ? 'הצבעת נגד • לחץ/י שוב לביטול' : language === 'ar' ? 'صوتك ضد • اضغط مجدداً للإلغاء' : 'You voted con • click again to remove' :
  hoverVote === 'pro' ?
  proWouldPass ?
  isDeleteSection ?
  language === 'he' ? 'הצבעתך תכריע ותוביל למחיקת הסעיף!' : language === 'ar' ? 'سيحسم صوتك ويحذف القسم!' : 'Your vote will decide and delete this section!' :
  language === 'he' ? 'הצבעתך תכריע ותוביל לאישור ההצעה!' : language === 'ar' ? 'سيحسم صوتك ويعتمد الاقتراح!' : 'Your vote will decide and approve this proposal!' :
  language === 'he' ? `הצבעתך תקרב את ההצעה לאישור` : language === 'ar' ? 'سيقرب صوتك الاقتراح من القبول' : 'Your vote will help pass this proposal' :
  hoverVote === 'con' ?
  language === 'he' ? `הצבעתך תרחיק את ההצעה מאישור` : language === 'ar' ? 'سيبعد صوتك الاقتراح عن القبول' : 'Your vote will push back the proposal' :
  votesNeeded === 1 ?
  language === 'he' ? `עוד הצבעת בעד אחת וההצעה עוברת!` : language === 'ar' ? 'صوت مؤيد واحد فقط ويُقبل الاقتراح!' : '1 more pro vote and it passes!' :
  language === 'he' ? `עוד ${votesNeeded} הצבעות בעד וההצעה עוברת!` : language === 'ar' ? `${votesNeeded} أصوات مؤيدة إضافية ويُقبل الاقتراح!` : `${votesNeeded} more pro votes and it passes!`;

  // Below-bar date line: "Created by admin on <date>" or "Accepted on <date>"
  const belowBarInfo = (() => {
    if (isAdminAccepted) {
      const date = acceptedDate || suggestion?.updated_date;
      if (!date) return null;
      return { label: adminAcceptedLabel, date };
    }
    if (isAdminRejected) {
      const date = rejectedDate || suggestion?.updated_date;
      if (!date) return null;
      return { label: adminRejectedLabel, date };
    }
    if (isExistingSection && !sourceSuggestion) {
      const date = suggestion?.created_date;
      if (!date) return null;
      return { label: createdByText, date };
    }
    if (passed) {
      const date = isDeleteSection ?
      suggestion?.timerEndsAt || acceptedDate || suggestion?.updated_date :
      isExistingSection ?
      sourceSuggestion?.updated_date || acceptedDate :
      acceptedDate || suggestion?.updated_date;
      if (!date) return null;
      return { label: isDeleteSection ? deletedLabel : acceptedLabel, date };
    }
    return null;
  })();

  // Merged status text for below-bar display: full label + date for closed states,
  // dynamic statusText for pending/active states. Always rendered below the bar, centered.
  const belowBarStatusText = belowBarInfo ?
    `${isAdminRejected ? '✗' : '✓'} ${belowBarInfo.label} ${datePrefix}${formatStatusDate(belowBarInfo.date)}` :
    statusText;

  return (
    <div className="space-y-3">
      {/* Progress bar section */}
      <CounterTooltip
        text={language === 'he' ?
        `${displayProVotes} הצבעות בעד ו-${displayConVotes} הצבעות נגד, ורף התמיכה הדרוש הוא ${threshold} • לחצו למידע נוסף על חישוב מד הקונסנזוס` :
        language === 'ar' ?
        `${displayProVotes} أصوات مع و-${displayConVotes} أصوات ضد، وعتبة الدعم المطلوبة هي ${threshold} • انقروا لمزيد من المعلومات حول حساب مقياس الإجماع` :
        `${displayProVotes} pro votes and ${displayConVotes} con votes, support threshold is ${threshold} • Click for more info on consensus meter calculation`}>
        <Link
          to={`${createPageUrl("UnderstandingConsensus")}?id=${document?.id}`}
          className="block group">

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 group-hover:border-blue-200 transition-colors" data-tutorial="support-threshold">
            {timeLabel && !effectiveReadOnly &&
            <div className="flex justify-center mb-2">
              <span className={`text-xs font-medium flex items-center gap-1 ${isUrgent ? 'text-red-500' : 'text-slate-400'}`}>
                <Clock className="w-3 h-3" />
                {timeLabel}
              </span>
            </div>
            }

            {/* Progress bar */}
            <div className="relative h-2 bg-slate-200 rounded-full overflow-hidden">
              <motion.div
                className={`absolute inset-y-0 ${isRTL ? 'right-0' : 'left-0'} rounded-full ${barColor}`}
                initial={{ width: 0 }}
                animate={{ width: `${displayProgress}%` }}
                transition={{ duration: 0.4, ease: "easeOut" }} />
              
            </div>

            {/* Vote counts and threshold */}
            <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <ThumbsUp className="w-3 h-3" />
                {displayProVotes}
              </span>
              <span className="font-medium">
                {language === 'he' ? `סף: ${threshold}` : language === 'ar' ? `العتبة: ${threshold}` : `Threshold: ${threshold}`}
              </span>
              <span className="flex items-center gap-1">
                {displayConVotes}
                <ThumbsDown className="w-3 h-3" />
              </span>
            </div>

            {/* Status text — below bar, centered (all statuses: pending, accepted, rejected, admin) */}
            {isClose ?
            <div className="mt-3 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-center" data-tutorial="votes-needed">
              <p className="text-base md:text-lg font-extrabold text-amber-900 leading-snug" dir={isRTL ? 'rtl' : 'ltr'}>
                {belowBarStatusText}
              </p>
            </div> :
            <p className="text-xs mt-2 font-medium text-slate-500 text-center" dir={isRTL ? 'rtl' : 'ltr'}>
              {belowBarStatusText}
            </p>
            }
          </div>
      </Link>
      </CounterTooltip>

      {/* Vote buttons - disabled in read-only mode or when timer expired */}
      {effectiveReadOnly ?
      <div className="space-y-2">
        {isTimerExpired && !readOnly &&
        <div className="flex items-center justify-center gap-1.5 py-1.5 px-3 bg-slate-100 border border-slate-200 rounded-lg">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-xs font-medium text-slate-500">
              {language === 'he' ? 'תקופת ההצבעה הסתיימה' : language === 'ar' ? 'انتهت فترة التصويت' : 'Voting period ended'}
            </span>
          </div>
        }
        <div className="flex gap-2 w-full min-w-0">
          <button
            disabled
            className={`flex-1 min-w-0 h-10 md:h-12 text-sm md:text-base font-semibold rounded-xl px-2 md:px-4 flex items-center justify-center gap-2 border-2 transition-none cursor-not-allowed
              ${userVote?.vote === 'pro' ?
            'bg-green-50 border-green-400 text-green-700 opacity-90' :
            'bg-slate-50 border-slate-200 text-slate-400 opacity-60'}`
            }>
            
            <ThumbsUp className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="truncate">{t('votePro')}</span>
            <span className="text-xs md:text-sm shrink-0">({displayProVotes})</span>

          </button>
          <button
            disabled
            className={`flex-1 min-w-0 h-10 md:h-12 text-sm md:text-base font-semibold rounded-xl px-2 md:px-4 flex items-center justify-center gap-2 border-2 transition-none cursor-not-allowed
              ${userVote?.vote === 'con' ?
            'bg-red-50 border-red-400 text-red-700 opacity-90' :
            'bg-slate-50 border-slate-200 text-slate-400 opacity-60'}`
            }>
            
            <ThumbsDown className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="truncate">{t('voteCon')}</span>
            <span className="text-xs md:text-sm shrink-0">({displayConVotes})</span>

          </button>
        </div>
        </div> :

      <div className="relative">
        <div className="flex gap-2 w-full min-w-0">
          <Button
            variant={userVote?.vote === 'pro' ? 'default' : 'outline'}
            disabled={voteMutation?.isPending || voteMutation?.isAccepting}
            onClick={() => voteMutation.mutate('pro')}
            onMouseEnter={() => setHoverVote('pro')}
            onMouseLeave={() => setHoverVote(null)}
            className={`flex-1 min-w-0 h-10 md:h-12 text-sm md:text-base font-semibold rounded-xl transition-all duration-200 px-2 md:px-4 ${
            userVote?.vote === 'pro' ?
            'bg-green-600 hover:bg-green-700 text-white shadow-md shadow-green-200' :
            'border-2 border-green-200 text-green-700 hover:bg-green-50 hover:border-green-400'}`
            }>
            
            <ThumbsUp className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="truncate">{t('votePro')}</span>
            {proVotes > 0 &&
            <span className="text-xs md:text-sm opacity-80 shrink-0">({proVotes})</span>
            }
          </Button>
          <Button
            variant={userVote?.vote === 'con' ? 'default' : 'outline'}
            disabled={voteMutation?.isPending || voteMutation?.isAccepting}
            onClick={() => voteMutation.mutate('con')}
            onMouseEnter={() => setHoverVote('con')}
            onMouseLeave={() => setHoverVote(null)}
            className={`flex-1 min-w-0 h-10 md:h-12 text-sm md:text-base font-semibold rounded-xl transition-all duration-200 px-2 md:px-4 ${
            userVote?.vote === 'con' ?
            'bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-200' :
            'border-2 border-red-200 text-red-700 hover:bg-red-50 hover:border-red-400'}`
            }>
            
            <ThumbsDown className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="truncate">{t('voteCon')}</span>
            {conVotes > 0 &&
            <span className="text-xs md:text-sm opacity-80 shrink-0">({conVotes})</span>
            }
          </Button>
          </div>

          {(voteMutation?.isPending || voteMutation?.isAccepting) &&
        <div className="flex items-center justify-center gap-2 py-2 px-3 bg-blue-50 border border-blue-200 rounded-lg">
            <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
            <span className="text-sm font-medium text-blue-700">
              {language === 'he' ? 'מעדכן את המסמך…' : language === 'ar' ? 'جارٍ تحديث المستند…' : 'Updating document…'}
            </span>
          </div>
        }
          </div>
      }
          </div>);

}