import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { PenLine, FileCheck, ThumbsUp, Clock, ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";

/**
 * The logged-in user's personal mark on this document: accepted clauses they
 * proposed, votes that matched a decision, and their open proposals.
 */
export default function DocumentUserMark({ suggestions = [], allVotes = [], user }) {
  const { language, isRTL } = useLanguage();
  if (!user?.id) return null;

  const mySuggestions = suggestions.filter(
    (s) => s.created_by_id === user.id && s.type !== "edit_suggestion"
  );
  const acceptedCount = mySuggestions.filter((s) => s.status === "accepted").length;
  const pendingCount = mySuggestions.filter((s) => s.status === "pending").length;

  const statusById = new Map(suggestions.map((s) => [s.id, s.status]));
  const decidedVoteIds = new Set();
  allVotes.forEach((v) => {
    if (v.userId !== user.id) return;
    const st = statusById.get(v.suggestionId);
    if ((v.vote === "pro" && st === "accepted") || (v.vote === "con" && st === "rejected")) {
      decidedVoteIds.add(v.suggestionId);
    }
  });
  const alignedVotes = decidedVoteIds.size;

  if (acceptedCount === 0 && alignedVotes === 0 && pendingCount === 0) return null;

  const t = (en, he, ar) => (language === "he" ? he : language === "ar" ? ar : en);

  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  return (
    <Link
      to={`${createPageUrl("Profile")}#activity`}
      className="w-full rounded-xl border border-blue-200 bg-blue-50/70 p-3 flex flex-wrap items-center gap-x-4 gap-y-2 hover:bg-blue-100 hover:border-blue-400 transition-colors cursor-pointer"
      dir={isRTL ? "rtl" : "ltr"}
      aria-label={t("Open your contribution on your profile", "מעבר לתרומה שלך בעמוד הפרופיל", "فتح مساهمتك في صفحة الملف الشخصي")}
    >
      <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-900">
        <PenLine className="w-4 h-4" aria-hidden="true" />
        {t("Your contribution on this document", "התרומה שלך במסמך", "مساهمتك في هذا المستند")}
        <Chevron className="w-4 h-4 text-blue-700" aria-hidden="true" />
      </span>

      {acceptedCount > 0 && (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-800">
          <FileCheck className="w-4 h-4 text-green-600" aria-hidden="true" />
          {acceptedCount === 1
            ? t("1 clause you proposed was accepted", "סעיף אחד שהצעת התקבל", "قُبل بند واحد اقترحته")
            : t(
                `${acceptedCount} clauses you proposed were accepted`,
                `${acceptedCount} סעיפים שהצעת התקבלו`,
                `قُبلت ${acceptedCount} بنود اقترحتها`
              )}
        </span>
      )}

      {alignedVotes > 0 && (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-800">
          <ThumbsUp className="w-4 h-4 text-blue-600" aria-hidden="true" />
          {alignedVotes === 1
            ? t("1 of your votes matched a decision", "הצבעה אחת שלך השפיעה על הכרעה", "صوت واحد لك أثّر في قرار")
            : t(
                `${alignedVotes} of your votes matched decisions`,
                `${alignedVotes} הצבעות שלך השפיעו על הכרעות`,
                `${alignedVotes} أصوات لك أثّرت في قرارات`
              )}
        </span>
      )}

      {pendingCount > 0 && (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-800">
          <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
          {pendingCount === 1
            ? t("1 of your proposals is open for voting", "הצעה אחת שלך פתוחה להצבעה", "اقتراح واحد لك مفتوح للتصويت")
            : t(
                `${pendingCount} of your proposals are open for voting`,
                `${pendingCount} הצעות שלך פתוחות להצבעה`,
                `${pendingCount} اقتراحات لك مفتوحة للتصويت`
              )}
        </span>
      )}
    </Link>
  );
}