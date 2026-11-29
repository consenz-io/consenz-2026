import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Coins, HelpCircle, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/components/LanguageContext";
import { formatLocalDateTime } from "@/components/utils/dateFormatter";
import { Link, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { toast } from "sonner";
import PointsInfoModal from "./PointsInfoModal";
import { resolveCommentUrl } from "@/components/profile/resolveCommentUrl";
import { translateTransactionDescription } from "./translateTransaction";

// Display priority within a same-minute cluster: the suggestion-acceptance reward
// (+500, the headline result) is shown above the pro-vote reward (+10, its trigger).
const ACTION_PRIORITY = { suggestion_accepted: 0, vote_received: 2, vote_influenced_acceptance: 2, vote_influenced_rejection: 2 };
const getActionPriority = (action) => (action in ACTION_PRIORITY ? ACTION_PRIORITY[action] : 1);

function AnimatedCounter({ value }) {
  const [displayValue, setDisplayValue] = React.useState(value);
  // Mirror of the rendered value so the animation effect can read the starting
  // point WITHOUT depending on displayValue. Depending on it restarted the
  // interval on every step (clear + recreate every 20ms) and re-ran the whole
  // effect ~20 times per change.
  const displayRef = React.useRef(value);

  React.useEffect(() => {
    displayRef.current = displayValue;
  }, [displayValue]);

  React.useEffect(() => {
    const start = displayRef.current;
    if (start === value) return;

    const difference = value - start;
    const steps = Math.max(1, Math.min(Math.abs(difference), 20));
    const stepValue = difference / steps;
    let current = 0;

    const interval = setInterval(() => {
      current++;
      if (current >= steps) {
        clearInterval(interval);
        setDisplayValue(value);
        return;
      }
      setDisplayValue(Math.round(start + stepValue * current));
    }, 20);

    return () => clearInterval(interval);
  }, [value]);

  return <span className="font-bold text-sm tabular-nums">{displayValue}</span>;
}

export default function FloatingPointsBadge() {
  const { language, isRTL } = useLanguage();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showInfoModal, setShowInfoModal] = React.useState(false);
  const [resolvingTxId, setResolvingTxId] = React.useState(null);
  const [popoverOpen, setPopoverOpen] = React.useState(false);

  const handleCommentClick = async (transaction) => {
    if (resolvingTxId) return;
    setPopoverOpen(false);
    // Fast path — pre-computed URL from the backend
    if (transaction.actionUrl) {
      navigate(transaction.actionUrl);
      return;
    }
    // Fallback — legacy transaction without actionUrl
    if (transaction.relatedEntityType === 'comment' && transaction.relatedEntityId) {
      setResolvingTxId(transaction.id);
      try {
        const url = await resolveCommentUrl(transaction.relatedEntityId);
        if (url) navigate(url);
      } finally {
        setResolvingTxId(null);
      }
    }
  };

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
    retry: false,
  });

  // The badge only needs a recent summary, but it used to refetch the user's
  // ENTIRE points history (no limit, staleTime: 0) on every mount — i.e. on
  // every page navigation — and that payload grows forever with usage.
  // Limited to the recent window and given its own cache key so it does not
  // truncate the full history the Profile page loads.
  const { data: pointsTransactions = [], isLoading: isLoadingTransactions } = useQuery({
    queryKey: ['pointsTransactionsRecent', user?.id],
    queryFn: () => base44.entities.PointsTransaction
      .filter({ userId: user.id }, { sort: '-created_date', limit: 100 })
      .then((page) => page.items),
    enabled: !!user?.id,
    // No initialData here: seeding the cache with [] marks the query as freshly
    // fetched, so with staleTime and refetchOnWindowFocus:false it never actually
    // requests the history and the feed stays empty.
    staleTime: 60 * 1000,
  });

  const lastPointsVisit = user?.lastPointsVisit;

  const newPointsTransactions = React.useMemo(() => {
    if (!lastPointsVisit) {
      // If no last visit, show all transactions
      return pointsTransactions;
    }
    const lastVisitDate = new Date(lastPointsVisit);
    const filtered = pointsTransactions.filter(t => new Date(t.created_date) > lastVisitDate);
    // If no new transactions, fall back to showing all recent ones
    return filtered.length > 0 ? filtered : pointsTransactions;
  }, [pointsTransactions, lastPointsVisit]);

  const totalNewPoints = React.useMemo(() => {
    if (!lastPointsVisit) return 0; // Don't show badge highlight on first visit
    const lastVisitDate = new Date(lastPointsVisit);
    return pointsTransactions
      .filter(t => new Date(t.created_date) > lastVisitDate)
      .reduce((sum, t) => sum + (t.amount || 0), 0);
  }, [pointsTransactions, lastPointsVisit]);

  const hasNewPoints = totalNewPoints > 0;
  const currentPoints = user?.points || 1000;

  // Balance per transaction, computed from the true chronological order (newest first)
  // so balances stay accurate even though the display order is adjusted below.
  const balanceByTxId = React.useMemo(() => {
    const map = {};
    let cumulative = 0;
    for (const t of newPointsTransactions) {
      map[t.id] = currentPoints - cumulative;
      cumulative += t.amount || 0;
    }
    return map;
  }, [newPointsTransactions, currentPoints]);

  // Display order: within each same-minute cluster, float suggestion_accepted above
  // vote_received / vote_influenced_acceptance. Other events keep their chronological order.
  const displayTransactions = React.useMemo(() => {
    const result = [];
    let cluster = [];
    let clusterKey = null;
    const flush = () => {
      if (cluster.length) {
        cluster.sort((a, b) => getActionPriority(a.action) - getActionPriority(b.action));
        result.push(...cluster);
        cluster = [];
      }
    };
    for (const tx of newPointsTransactions) {
      const key = formatLocalDateTime(tx.created_date, 'DD/MM HH:mm');
      if (key !== clusterKey) {
        flush();
        clusterKey = key;
      }
      cluster.push(tx);
    }
    flush();
    return result;
  }, [newPointsTransactions]);

  React.useEffect(() => {
    if (hasNewPoints && lastPointsVisit) {
      // Show toast notification when new points are earned
      toast.success(
        language === 'he' 
          ? `🎉 קיבלת ${totalNewPoints} נקודות חדשות!` 
          : language === 'ar'
          ? `🎉 لقد حصلت على ${totalNewPoints} نقاط جديدة!`
          : `🎉 You earned ${totalNewPoints} new points!`,
        { duration: 5000 }
      );
    }
  }, [hasNewPoints, lastPointsVisit, totalNewPoints, language]);

  const markAsViewedMutation = useMutation({
    mutationFn: async () => {
      await base44.auth.updateMe({ lastPointsVisit: new Date().toISOString() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUser'] });
    },
  });

  if (!user) return null;

  return (
    <>
    <Popover open={popoverOpen} onOpenChange={(isOpen) => {
      setPopoverOpen(isOpen);
      if (isOpen && hasNewPoints) {
        markAsViewedMutation.mutate();
      }
    }}>
      <TooltipProvider delayDuration={400}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                className={`user-points-badge bg-gradient-to-br from-amber-500 to-orange-600 text-white rounded-full p-3 shadow-lg hover:shadow-xl transition-all hover:scale-110 focus:ring-4 focus:ring-amber-300 ${hasNewPoints ? 'animate-pulse scale-110' : ''}`}
                aria-label={language === 'he' ? `${currentPoints} נקודות` : language === 'ar' ? `${currentPoints} نقاط` : `${currentPoints} points`}
              >
                <div className="flex items-center gap-1.5">
                  <Coins className="w-5 h-5" aria-hidden="true" />
                  <AnimatedCounter value={currentPoints} />
                </div>
                {hasNewPoints && (
                  <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full w-6 h-6 flex items-center justify-center animate-bounce">
                    +{totalNewPoints > 99 ? '99' : totalNewPoints}
                  </span>
                )}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-[240px] text-center font-medium">
            {language === 'he'
              ? 'נקודות מעודדות תרומה איכותית למסמכים. לחץ לפרטים נוספים ולהיסטוריית הנקודות שלך'
              : language === 'ar'
              ? 'النقاط تكافئ المساهمات عالية الجودة في الوثائق. انقر لمعرفة المزيد وعرض سجل نقاطك'
              : 'Points reward quality contributions to documents. Click to learn more and view your points history'}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent 
        className="w-80 p-0 flex flex-col" 
        style={{ maxHeight: '24rem' }}
        align={isRTL ? 'start' : 'end'}
        side="top"
      >
        {/* Scrollable feed */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-semibold text-slate-900">
              {hasNewPoints 
                ? (language === 'he' ? 'נקודות חדשות' : language === 'ar' ? 'نقاط جديدة' : 'New Points')
                : (language === 'he' ? 'הנקודות שלך' : language === 'ar' ? 'نقاطك' : 'Your Points')
              }
            </h3>
            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-lg font-bold">
              {currentPoints}
            </Badge>
          </div>

          {hasNewPoints && (
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 p-3 rounded-lg border border-green-200">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-green-800">
                  {language === 'he' ? 'נקודות חדשות' : language === 'ar' ? 'نقاط جديدة' : 'New Points'}
                </span>
                <span className="text-xl font-bold text-green-600">+{totalNewPoints}</span>
              </div>
            </div>
          )}

          {isLoadingTransactions && (
            <p className="text-slate-400 text-sm text-center py-4">
              {language === 'he' ? 'טוען...' : language === 'ar' ? 'جارٍ التحميل...' : 'Loading...'}
            </p>
          )}

          {!isLoadingTransactions && newPointsTransactions.length > 0 && (
            <div className="space-y-2">
              {displayTransactions.slice(0, 10).map((transaction) => {
                const balanceAtTime = balanceByTxId[transaction.id] ?? currentPoints;
                
                const isCommentLike = transaction.action === 'comment_like_received' || transaction.action === 'comment_like_removed';
                const suggestionUrl = transaction.relatedEntityType === 'suggestion'
                  ? createPageUrl('suggestiondetail') + `?id=${transaction.relatedEntityId}`
                  : null;
                const commentClickable = isCommentLike && (transaction.actionUrl || (transaction.relatedEntityType === 'comment' && transaction.relatedEntityId));
                const isResolving = resolvingTxId === transaction.id;

                const itemClasses = `block p-3 rounded-lg border transition-all ${
                  (suggestionUrl || commentClickable) ? 'cursor-pointer hover:shadow-md' : ''
                } ${
                  transaction.amount > 0 
                    ? 'bg-green-50 border-green-200' 
                    : 'bg-red-50 border-red-200'
                }`;

                const innerContent = (
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className={`text-xs font-semibold ${
                          transaction.amount > 0 
                            ? 'bg-green-100 text-green-800 border-green-300' 
                            : 'bg-red-100 text-red-800 border-red-300'
                        }`}>
                          {transaction.amount > 0 ? '+' : ''}{transaction.amount}
                        </Badge>
                        <span className="text-xs text-slate-400">
                          ({balanceAtTime})
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatLocalDateTime(transaction.created_date, 'DD/MM HH:mm')}
                        </span>
                        {isResolving && <Loader2 className="w-3 h-3 text-blue-600 animate-spin" />}
                      </div>
                      <p className="text-sm text-slate-700 font-medium">{translateTransactionDescription(transaction, language)}</p>
                    </div>
                  </div>
                );

                if (suggestionUrl) {
                  return (
                    <Link key={transaction.id} to={suggestionUrl} className={itemClasses} onClick={() => setPopoverOpen(false)}>
                      {innerContent}
                    </Link>
                  );
                }
                if (commentClickable) {
                  return (
                    <div
                      key={transaction.id}
                      onClick={() => !isResolving && handleCommentClick(transaction)}
                      className={itemClasses}
                    >
                      {innerContent}
                    </div>
                  );
                }
                return (
                  <div key={transaction.id} className={itemClasses}>
                    {innerContent}
                  </div>
                );
              })}
            </div>
          )}

          {!isLoadingTransactions && newPointsTransactions.length === 0 && pointsTransactions.length === 0 && (
            <div className="block p-3 rounded-lg border bg-green-50 border-green-200">
              <div className="flex items-center gap-2 mb-1">
                <Badge variant="outline" className="text-xs font-semibold bg-green-100 text-green-800 border-green-300">
                  +1000
                </Badge>
                <span className="text-xs text-slate-400">(1000)</span>
              </div>
              <p className="text-sm text-slate-700 font-medium">
                {language === 'he' ? 'מענק הצטרפות' : language === 'ar' ? 'مكافأة الانضمام' : 'Welcome bonus'}
              </p>
            </div>
          )}
        </div>

        {/* Fixed footer button */}
        <div className="border-t p-2 bg-white shrink-0">
          <Button
            variant="outline"
            className="w-full"
            size="sm"
            onClick={() => setShowInfoModal(true)}
          >
            <HelpCircle className="w-4 h-4 mr-1" />
            {language === 'he' ? 'איך צוברים נקודות?' : language === 'ar' ? 'كيف تكسب النقاط؟' : 'How to Earn Points?'}
          </Button>
        </div>
      </PopoverContent>
    </Popover>

    <PointsInfoModal open={showInfoModal} onClose={() => setShowInfoModal(false)} />
    </>
  );
}