import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { CheckCircle, X, UserPlus, PartyPopper, Compass, Layers } from 'lucide-react';
import { tTutorial } from './tutorialSteps';
import { useLanguage } from '@/components/LanguageContext';
import { base44 } from '@/api/base44Client';
import { scrollBubbleIntoView } from './scrollBubbleIntoView';
import { resolveTutorialTarget } from './targetElement';
import { useNavigate } from 'react-router-dom';

const TOOLTIP_WIDTH = 320;
const TOOLTIP_HEIGHT = 200; // fallback estimate before the bubble is measured
const ARROW_SIZE = 10;
const MARGIN = 16;

function isMobileViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 768;
}

// Available gap (in px) on each side between the target and the viewport edge.
function sideGaps(rect, vw, vh) {
  return {
    top: rect.top - ARROW_SIZE - MARGIN,
    bottom: vh - rect.bottom - ARROW_SIZE - MARGIN,
    left: rect.left - ARROW_SIZE - MARGIN,
    right: vw - rect.right - ARROW_SIZE - MARGIN
  };
}

// Pick a side for the bubble. `bubbleH` is the REAL measured height once known
// (falls back to the estimate before first render) so that long English text
// never makes a side falsely "fit" and end up overlapping the target.
function computePosition(rect, preferred, isRTL, bubbleH = TOOLTIP_HEIGHT) {
  // 'sidebar' is a special virtual position — resolved by the caller
  if (preferred === 'sidebar') return isRTL ? 'left' : 'right';

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gaps = sideGaps(rect, vw, vh);

  // Does the WHOLE bubble fit in the gap on each side WITHOUT overlapping the target?
  const fits = {
    top: gaps.top >= bubbleH,
    bottom: gaps.bottom >= bubbleH,
    left: gaps.left >= TOOLTIP_WIDTH,
    right: gaps.right >= TOOLTIP_WIDTH
  };

  if (preferred !== 'auto' && fits[preferred]) return preferred;

  // Auto-flip priority — try every side until one fits without hiding the target.
  // Prefer vertical placement (bottom/top) first, then horizontal.
  const priority = ['bottom', 'top', 'right', 'left'];
  const found = priority.find((p) => fits[p]);
  if (found) return found;

  // Nothing fits the full bubble. Never overlap the target — instead pick the
  // side with the LARGEST gap and let getTooltipStyle cap the bubble's height
  // (top/bottom) to that gap so the bubble stays strictly outside the target.
  // A horizontal side (left/right) only counts when it can hold the bubble's
  // full width — otherwise the bubble would be pushed off the viewport edge
  // (it cannot be shrunk horizontally the way top/bottom are capped).
  const usable = ['top', 'bottom', 'left', 'right'].filter(
    (p) => (p === 'left' || p === 'right' ? gaps[p] >= TOOLTIP_WIDTH : true)
  );
  return usable.reduce((a, b) => gaps[b] > gaps[a] ? b : a, 'bottom');
}

// `bubbleH` is the measured bubble height (fallback to estimate). The bubble is
// always placed strictly OUTSIDE the target. When a side's gap is smaller than
// the bubble, a `maxHeight` is returned so the bubble shrinks (and scrolls
// internally) instead of overflowing back onto the target.
function getTooltipStyle(rect, position, bubbleH = TOOLTIP_HEIGHT) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const gaps = sideGaps(rect, vw, vh);

  // Clamp horizontal so the bubble never runs off the left/right edges.
  const clampX = (x) => Math.max(8, Math.min(vw - TOOLTIP_WIDTH - 8, x));

  switch (position) {
    case 'top':{
        // Bubble sits ABOVE the target: its bottom edge is just above target.top.
        // Cap its height to the gap above so it never reaches into the target.
        const gap = Math.max(80, gaps.top);
        const h = Math.min(bubbleH, gap);
        const bottom = rect.top - ARROW_SIZE - 8;
        return {
          left: clampX(centerX - TOOLTIP_WIDTH / 2),
          top: Math.max(8, bottom - h),
          maxHeight: gap
        };
      }
    case 'bottom':{
        // Bubble sits BELOW the target: its top edge is just below target.bottom.
        // Cap its height to the gap below so it never reaches into the target.
        const gap = Math.max(80, gaps.bottom);
        return {
          left: clampX(centerX - TOOLTIP_WIDTH / 2),
          top: rect.bottom + ARROW_SIZE + 8,
          maxHeight: gap
        };
      }
    case 'left':
      // Keep the translated bubble fully on-screen.
      return {
        left: Math.max(TOOLTIP_WIDTH + 8, rect.left - ARROW_SIZE - 8),
        top: Math.max(8, Math.min(vh - bubbleH - 8, centerY - bubbleH / 2)),
        transform: 'translateX(-100%)'
      };
    case 'right':
      return {
        left: Math.min(vw - TOOLTIP_WIDTH - 8, rect.right + ARROW_SIZE + 8),
        top: Math.max(8, Math.min(vh - bubbleH - 8, centerY - bubbleH / 2))
      };
    default:
      return { left: clampX(centerX - TOOLTIP_WIDTH / 2), top: rect.bottom + ARROW_SIZE + 8 };
  }
}

// Render body text with quoted button names highlighted as "lit up" badges.
// Matches text wrapped in Hebrew quote marks (״…״), standard quotes ("…"),
// Hebrew geresh (׳…׳), or single quotes ('…').
// Pro-vote terms (בעד/for/مع) get green styling; con-vote terms (נגד/against/ضد) get red.
function renderBodyWithButtonHighlight(body) {
  const parts = body.split(/(״[^״]+״|"[^"]+"|׳[^׳]+׳|'[^']+')/g);
  const proTerms = ['בעד', 'for', 'مع'];
  const conTerms = ['נגד', 'against', 'ضد'];
  return parts.map((part, i) => {
    if (part.startsWith('״') || part.startsWith('"') || part.startsWith('׳') || part.startsWith("'")) {
      const inner = part.slice(1, -1);
      const isPro = proTerms.includes(inner);
      const isCon = conTerms.includes(inner);
      const colorClasses = isPro ?
      'bg-green-100 text-green-800 border-green-400' :
      isCon ?
      'bg-red-100 text-red-800 border-red-400' :
      'bg-blue-100 text-blue-800 border-blue-300';
      return (
        <span
          key={i}
          className={`inline-flex items-center ${colorClasses} font-bold px-1.5 py-0.5 rounded border shadow-sm mx-0.5`}>
          
          {part}
        </span>);

    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function ArrowEl({ position, isRTL }) {
  const base = 'absolute w-0 h-0 border-solid';
  const styles = {
    top: {
      className: `${base} border-l-[10px] border-r-[10px] border-t-[10px] border-l-transparent border-r-transparent border-b-transparent border-t-white`,
      style: { bottom: -10, left: '50%', transform: 'translateX(-50%)' }
    },
    bottom: {
      className: `${base} border-l-[10px] border-r-[10px] border-b-[10px] border-l-transparent border-r-transparent border-t-transparent border-b-white`,
      style: { top: -10, left: '50%', transform: 'translateX(-50%)' }
    },
    left: {
      className: `${base} border-t-[10px] border-b-[10px] border-l-[10px] border-t-transparent border-b-transparent border-r-transparent border-l-white`,
      style: { right: -10, top: '50%', transform: 'translateY(-50%)' }
    },
    right: {
      className: `${base} border-t-[10px] border-b-[10px] border-r-[10px] border-t-transparent border-b-transparent border-l-transparent border-r-white`,
      style: { left: -10, top: '50%', transform: 'translateY(-50%)' }
    }
  };
  const s = styles[position] || styles.bottom;
  return <div className={s.className} style={s.style} />;
}

export default function TutorialTooltip({
  step,
  stepIndex,
  totalSteps,
  onNext,
  onBack,
  onSkip,
  practiceCompleted,
  showSuccess,
  showSignupPrompt,
  isAuthenticated,
  isRTL,
  isSummary,
  isInterstitial,
  onOpenPointsModal,
  onRequestSkip
}) {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const heading = tTutorial(step.heading, language);
  const body = tTutorial(step.body, language);
  const successMessage = tTutorial(step.successMessage, language);

  // Close the tour, then open the Learn More page
  const goToLearnMore = () => {
    onSkip();
    navigate('/LearnMore');
  };

  const [pos, setPos] = useState(null);
  const [resolvedPosition, setResolvedPosition] = useState('bottom');
  // If parent provides onRequestSkip, delegate confirm to parent; otherwise handle locally
  const hasExternalConfirm = typeof onRequestSkip === 'function';
  const [showConfirm, setShowConfirm] = useState(false);
  const handleSkipRequest = () => {
    if (hasExternalConfirm) {
      onRequestSkip();
    } else {
      setShowConfirm(true);
    }
  };
  const tooltipRef = useRef(null);

  useEffect(() => {
    if (isInterstitial) return;
    let pollInterval = null;
    let pollAttempts = 0;
    const MAX_POLL_ATTEMPTS = 20; // 20 × 150ms = 3s max wait
    let settleRaf = null;
    let settleTimer = null;

    function applyPosition(el) {
      const rect = el.getBoundingClientRect();
      // Use the real bubble height once it's been rendered/measured so the
      // side choice + anchoring account for long (English) content and never
      // overlap the target.
      const bubbleH = tooltipRef.current?.getBoundingClientRect().height || TOOLTIP_HEIGHT;
      const rp = computePosition(rect, step.tooltipPosition, isRTL, bubbleH);
      const nextPos = getTooltipStyle(rect, rp, bubbleH);
      setResolvedPosition((prev) => (prev === rp ? prev : rp));
      // Same coordinates → keep the previous object so React skips the render.
      setPos((prev) =>
        prev && prev.left === nextPos.left && prev.top === nextPos.top ? prev : nextPos
      );
    }

    function update() {
      // Special 'sidebar' position — no DOM target needed
      if (step.tooltipPosition === 'sidebar') {
        const rp = isRTL ? 'left' : 'right';
        setResolvedPosition(rp);
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const top = Math.max(80, vh / 2 - TOOLTIP_HEIGHT / 2);
        const left = Math.max(8, vw / 2 - TOOLTIP_WIDTH / 2);
        setPos({ left, top });
        return;
      }

      const el = resolveTutorialTarget(step.targetSelector);
      if (!el) return; // keep pos=null until element appears
      applyPosition(el);
    }

    // After scrolling, the target's rect keeps changing until the smooth scroll
    // settles. Poll the rect and only measure the final tooltip position once it
    // stops moving — this prevents the bubble from being placed over the target
    // based on a stale (mid-scroll) measurement.
    function measureWhenSettled(el) {
      let lastTop = null;
      let stableCount = 0;
      const tick = () => {
        const top = el.getBoundingClientRect().top;
        if (lastTop !== null && Math.abs(top - lastTop) < 1) {
          stableCount += 1;
        } else {
          stableCount = 0;
        }
        lastTop = top;
        // Two consecutive stable frames → scroll finished
        if (stableCount >= 2) {
          applyPosition(el);
          // After positioning, ensure the tooltip bubble itself is fully
          // visible in the viewport (not just the target element).
          requestAnimationFrame(() => scrollBubbleIntoView());
          return;
        }
        settleTimer = setTimeout(() => {
          settleRaf = requestAnimationFrame(tick);
        }, 60);
      };
      // Apply an initial position immediately so the bubble appears, then refine.
      applyPosition(el);
      settleRaf = requestAnimationFrame(tick);
    }

    function tryInit() {
      if (step.tooltipPosition === 'sidebar') {
        update();
        return true;
      }
      const el = resolveTutorialTarget(step.targetSelector);
      if (!el) return false;
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      measureWhenSettled(el);
      return true;
    }

    if (!tryInit()) {
      // Poll until the target appears in the DOM (handles async data loading / page transitions)
      pollInterval = setInterval(() => {
        pollAttempts++;
        if (tryInit() || pollAttempts >= MAX_POLL_ATTEMPTS) {
          clearInterval(pollInterval);
          pollInterval = null;
        }
      }, 150);
    }

    // One reposition per animation frame — the scroll listener fires many times
    // per frame and each call re-renders the bubble while the page scrolls.
    let scrollFrame = null;
    const onScroll = () => {
      if (scrollFrame !== null) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = null;
        update();
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update);
    // The spotlight overlay re-measures the target every 300ms (it can move or
    // resize without a scroll event — hover-revealed buttons, carousel views,
    // late layout). Re-measure the bubble on the same cadence so the bubble and
    // the spotlight never point at different places.
    const followInterval = setInterval(update, 300);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
      clearInterval(followInterval);
      if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
      if (pollInterval) clearInterval(pollInterval);
      if (settleRaf) cancelAnimationFrame(settleRaf);
      if (settleTimer) clearTimeout(settleTimer);
    };
  }, [step, isRTL]);

  // After the bubble renders with real content, its actual height is finally
  // known. Re-run the FULL positioning (side choice + anchoring) with that real
  // height so long (English) content re-flips to a side that fits and stays
  // flush against the target instead of overlapping it. The fixed
  // TOOLTIP_HEIGHT estimate under-measures long translations, which previously
  // let a "top"/"bottom" side falsely "fit" and cover the target.
  // Track whether we've already done the real-height reposition + scroll for
  // the current step. Prevents a feedback loop when pos changes on every scroll.
  const repositionedForStepRef = useRef(null);

  useEffect(() => {
    if (isInterstitial) return;
    if (!pos || !tooltipRef.current) return;
    if (step.tooltipPosition === 'sidebar') return;
    // Only reposition once per step — the first time pos is set with real content
    if (repositionedForStepRef.current === step.id) return;
    repositionedForStepRef.current = step.id;

    const el = resolveTutorialTarget(step.targetSelector);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const bubbleH = tooltipRef.current.getBoundingClientRect().height || TOOLTIP_HEIGHT;
    const rp = computePosition(rect, step.tooltipPosition, isRTL, bubbleH);
    const next = getTooltipStyle(rect, rp, bubbleH);
    setResolvedPosition((prevRp) => prevRp === rp ? prevRp : rp);
    setPos((prev) => {
      if (!prev) return next;
      if (prev.top === next.top && prev.left === next.left && prev.transform === next.transform) return next;
      return next;
    });
    // After repositioning with the real height, scroll the bubble into view
    // in case the new position is off-screen.
    requestAnimationFrame(() => scrollBubbleIntoView());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, heading, body, language, step]);

  const isPractice = step.type === 'practice';
  const isEncourage = step.type === 'encourage';
  const nextDisabled = isPractice && !practiceCompleted;
  const ctaLabel = step.ctaLabel ? tTutorial(step.ctaLabel, language) : null;

  const mobile = isMobileViewport();

  // Don't render until we have a valid position (target element found in DOM)
  if (!pos && !isSummary && !isInterstitial && !mobile) return null;

  // Summary step — centered card, no arrow, finish button
  if (isSummary) {
    const summaryStyle = mobile ?
    { left: 0, right: 0, bottom: 0, top: 'auto', width: '100%', borderRadius: '16px 16px 0 0', transform: 'none' } :
    { width: TOOLTIP_WIDTH + 40, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' };
    return createPortal(
      <>
      {!hasExternalConfirm && showConfirm &&
        <div className="fixed inset-0 z-[10010] flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xs w-full p-6 flex flex-col gap-4" dir={isRTL ? 'rtl' : 'ltr'}>
            <p className="text-slate-800 font-semibold text-center text-base">
              {tTutorial('ui.exitPrompt', language)}
            </p>
            <p className="text-slate-500 text-sm text-center">
              {tTutorial('ui.exitHint', language)}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setShowConfirm(false)}>
                {tTutorial('ui.continue', language)}
              </Button>
              <Button className="flex-1 bg-red-500 hover:bg-red-600 text-white" onClick={() => {setShowConfirm(false);onSkip();}}>
                {tTutorial('ui.exit', language)}
              </Button>
            </div>
          </div>
        </div>
        }
      <div
          className="fixed shadow-2xl border-2 border-blue-300 p-5 text-center"
          style={{ borderRadius: mobile ? '16px 16px 0 0' : '16px', zIndex: 99999, background: 'linear-gradient(135deg, #ffffff 0%, #f0f4ff 100%)', ...summaryStyle }}
          dir={isRTL ? 'rtl' : 'ltr'}
          role="dialog"
          aria-modal="false"
          aria-label={heading}>
          
        <button
            onClick={handleSkipRequest}
            className="absolute top-3 end-3 text-slate-400 hover:text-slate-600 transition-colors"
            aria-label={isRTL ? 'סגור' : 'Close'}>
            
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center gap-3">
          <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center shadow-lg">
            <PartyPopper className="w-7 h-7 text-white" />
          </div>
          <h3 className="font-bold text-slate-900 text-lg leading-snug">{heading}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{body}</p>

          <p className="text-xs text-slate-500 leading-relaxed">
            {tTutorial('tour.summary.learnMoreInvite', language)}{' '}
            <button
              type="button"
              onClick={goToLearnMore}
              className="font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900">
              {tTutorial('tour.summary.learnMoreCta', language)}
            </button>
          </p>

          {/* Progress dots */}
          <div className="flex items-center gap-1.5 justify-center mt-1">
            {Array.from({ length: totalSteps }).map((_, i) =>
              <div
                key={i}
                className={`rounded-full transition-all duration-200 ${
                i === stepIndex ?
                'w-4 h-2 bg-blue-600' :
                i < stepIndex ?
                'w-2 h-2 bg-blue-300' :
                'w-2 h-2 bg-slate-200'}`
                } />

              )}
          </div>

          <div className="flex items-center gap-2 w-full mt-1">
            <Button
                variant="ghost"
                size="sm"
                onClick={onBack}
                className="flex-1 text-slate-500">
                
              {tTutorial('ui.back', language)}
            </Button>
            <Button
                size="sm"
                onClick={onNext}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold">
                
              {tTutorial('ui.finish', language)}
            </Button>
          </div>
        </div>
      </div>
      </>,
      document.body
    );
  }

  return createPortal(
    <>
    {/* Confirm skip dialog — only rendered when not delegated to parent */}
    {!hasExternalConfirm && showConfirm &&
      <div className="fixed inset-0 z-[10010] flex items-center justify-center bg-black/40 p-4">
        <div className="bg-white rounded-2xl shadow-2xl max-w-xs w-full p-6 flex flex-col gap-4" dir={isRTL ? 'rtl' : 'ltr'}>
          <p className="text-slate-800 font-semibold text-center text-base">
            {tTutorial('ui.exitPrompt', language)}
          </p>
          <p className="text-slate-500 text-sm text-center">
            {tTutorial('ui.exitHint', language)}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setShowConfirm(false)}>
              {tTutorial('ui.continue', language)}
            </Button>
            <Button className="flex-1 bg-red-500 hover:bg-red-600 text-white" onClick={() => {setShowConfirm(false);onSkip();}}>
              {tTutorial('ui.exit', language)}
            </Button>
          </div>
        </div>
      </div>
      }

    <div
        ref={tooltipRef}
        className="fixed shadow-2xl border-l-4 border-blue-500 tutorial-highlight-bubble flex flex-col"
        style={isInterstitial ?
        { width: 380, left: '50%', top: '50%', transform: 'translate(-50%, -50%)', maxWidth: 'calc(100vw - 32px)', maxHeight: 'calc(100vh - 32px)', borderRadius: '16px', padding: '24px', zIndex: 10002, background: 'linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)' } :
        mobile ?
        { left: 0, right: 0, bottom: 0, top: 'auto', width: '100%', borderRadius: '16px 16px 0 0', padding: '20px 16px 24px', zIndex: 99999, background: 'linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)', borderLeft: '4px solid #3b82f6', maxHeight: 'calc(100vh - 16px)' } :
        { width: TOOLTIP_WIDTH, borderRadius: '12px', padding: '18px', zIndex: 10002, background: 'linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)', maxHeight: 'calc(100vh - 16px)', ...pos }
        }
        dir={isRTL ? 'rtl' : 'ltr'}
        role="dialog"
        aria-modal={isInterstitial ? 'true' : 'false'}
        aria-label={step.heading}>
        
      {/* Tour identifier badge */}
      <div className="flex items-center gap-1 mb-2 text-blue-600 flex-shrink-0">
        <Compass className="w-3.5 h-3.5" />
        <span className="text-xs font-bold uppercase tracking-wide">{tTutorial('ui.guidedTour', language)}</span>
      </div>

      {/* Close button */}
      <button
          onClick={handleSkipRequest}
          className="absolute top-3 end-3 text-slate-400 hover:text-slate-600 transition-colors z-10"
          aria-label={isRTL ? 'סגור' : 'Close'}>
          
        <X className="w-4 h-4" />
      </button>
      {!mobile && !isInterstitial && <ArrowEl position={resolvedPosition} isRTL={isRTL} />}

      {/* Success state */}
      {showSuccess && successMessage ?
        <div className="flex flex-col items-center gap-2 py-3 text-center">
          <CheckCircle className="w-10 h-10 text-green-500" />
          <p className="font-semibold text-green-700">{successMessage}</p>
        </div> :
        showSignupPrompt ?
        <div className="flex flex-col items-center gap-3 py-2 text-center">
          <UserPlus className="w-9 h-9 text-blue-500" />
          <h3 className="font-bold text-slate-900 text-base">{tTutorial('signup.prompt.heading', language)}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{tTutorial('signup.prompt.body', language)}</p>
          <Button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
            onClick={() => base44.auth.redirectToLogin(window.location.href)}>
            
            {tTutorial('signup.prompt.cta', language)}
          </Button>
        </div> :

        <>
          {/* Scrollable content area — grows as needed, scrolls when the bubble
                hits its max height, so the pinned footer stays visible. */}
          <div className="flex-1 min-h-0 overflow-y-auto">
             {/* Heading */}
             <h3 className="font-bold text-slate-900 text-lg mb-2 text-center">{heading}</h3>

            {/* Body */}
            {body &&
            <p className="text-sm text-slate-600 mb-3 leading-relaxed text-center">
                {step.highlightButton ?
              renderBodyWithButtonHighlight(body) :
              body}
              </p>
            }

            {/* Extra hint for points step */}
            {step.id === 'points-ranking-explain' &&
            <p className="text-xs text-slate-500 italic mb-3">
                {tTutorial('ui.clickPointsInfo', language)}
              </p>
            }

            {/* Points table */}
            {step.table && step.table.length > 0 &&
            <table className="w-full text-xs mb-3 border-collapse">
                <tbody>
                  {step.table.map((row, i) => {
                  const isCost = row.value.startsWith('−') || row.value.startsWith('-');
                  return (
                    <tr key={i} className="border-b border-slate-100 last:border-0">
                        <td className="py-1 text-slate-600 text-start">{tTutorial(row.label, language)}</td>
                        <td className={`py-1 font-bold text-end ${isCost ? 'text-red-600' : 'text-green-600'}`}>
                          {row.value}
                        </td>
                      </tr>);

                })}
                </tbody>
              </table>
            }
          </div>

          {/* Pinned footer — progress dots + navigation, always visible */}
          <div className="flex-shrink-0 pt-3">
            {/* Progress dots */}
            <div className="flex items-center gap-1.5 justify-center mb-3">
              {Array.from({ length: totalSteps }).map((_, i) =>
              <div
                key={i}
                className={`rounded-full transition-all duration-200 ${
                i === stepIndex ?
                'w-4 h-2 bg-blue-600' :
                i < stepIndex ?
                'w-2 h-2 bg-blue-300' :
                'w-2 h-2 bg-slate-200'}`
                } />

              )}
            </div>

            {/* Footer */}
            {ctaLabel && nextDisabled ?
            <div className="mt-1">
                <div className="w-full py-2 px-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-sm font-medium text-center leading-snug">
                  {ctaLabel}
                </div>
              </div> :

            <div className="flex items-center gap-2">
                <Button
                variant="ghost"
                size="sm"
                onClick={onBack}
                disabled={stepIndex === 0}
                className="flex-1 text-slate-500">
                
                  {tTutorial('ui.back', language)}
                </Button>

                {isPractice && nextDisabled ?
              <Button
                variant="outline"
                size="sm"
                disabled
                className="flex-1 text-slate-400 cursor-not-allowed opacity-60">
                
                    {tTutorial('ui.next', language)}
                  </Button> :

              <Button
                size="sm"
                onClick={onNext}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                
                    {stepIndex === totalSteps - 1 ?
                tTutorial('ui.finish', language) :
                tTutorial('ui.next', language)}
                  </Button>
              }
              </div>
            }
          </div>
        </>
        }

    </div>
    </>,
    document.body
  );
}