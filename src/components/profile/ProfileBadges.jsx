import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FileCheck, ThumbsUp, Languages, Shield, Heart, Lock } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";

const BADGE_META = {
  accepted_proposals: {
    icon: FileCheck,
    title: { he: "ניסוח", en: "Drafter", ar: "صياغة" },
    desc: {
      he: "3 הצעות שאושרו",
      en: "3 accepted proposals",
      ar: "3 اقتراحات تمت الموافقة عليها",
    },
  },
  decided_votes: {
    icon: ThumbsUp,
    title: { he: "הכרעה", en: "Decider", ar: "حسم" },
    desc: {
      he: "הצבעה על 20 הצעות שהוכרעו",
      en: "Voted on 20 decided proposals",
      ar: "تصويت على 20 اقتراحًا حُسمت",
    },
  },
  translation_approved: {
    icon: Languages,
    title: { he: "תרגום", en: "Translator", ar: "ترجمة" },
    desc: {
      he: "תרגום שהוצע אושר",
      en: "An approved translation suggestion",
      ar: "ترجمة مقترحة تمت الموافقة عليها",
    },
  },
  minority_voice: {
    icon: Shield,
    title: { he: "קול המיעוט", en: "Minority voice", ar: "صوت الأقلية" },
    desc: {
      he: "הצבעה נגד הצעה שהתקבלה",
      en: "Voted against an accepted proposal",
      ar: "تصويت ضد اقتراح تم قبوله",
    },
  },
  community_voice: {
    icon: Heart,
    title: { he: "קול בקהילה", en: "Community voice", ar: "صوت المجتمع" },
    desc: {
      he: "5 לייקים על תגובות",
      en: "5 likes on comments",
      ar: "5 إعجابات على التعليقات",
    },
  },
};

export default function ProfileBadges({ userId }) {
  const { language } = useLanguage();
  const lang = language === "he" ? "he" : language === "ar" ? "ar" : "en";

  const { data, isLoading } = useQuery({
    queryKey: ["userBadges", userId],
    queryFn: () => base44.functions.invoke("getUserBadges", { userId }).then((res) => res.data),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  const badges = data?.badges || [];
  const earnedCount = badges.filter((b) => b.earned).length;

  return (
    <Card className="bg-white overflow-hidden w-full max-w-full">
      <CardHeader className="p-3 md:p-4 pb-2 md:pb-2">
        <CardTitle className="text-base md:text-lg break-words">
          {lang === "he" ? "תגים" : lang === "ar" ? "شارات" : "Badges"}
          <span className="ms-2 text-xs font-semibold text-amber-700">
            {earnedCount}/{badges.length || 5}
          </span>
        </CardTitle>
        <CardDescription className="text-xs md:text-sm break-words">
          {lang === "he"
            ? "על התנהגות שמקדמת דיון, לא על כמות"
            : lang === "ar"
            ? "على السلوك الذي يعزز النقاش، لا الكمية"
            : "For behaviour that advances discussion, not volume"}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-3 md:p-4 pt-0 md:pt-0">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {badges.map((badge) => {
              const meta = BADGE_META[badge.key];
              if (!meta) return null;
              const Icon = meta.icon;
              const progress = Math.min(badge.value, badge.target);
              return (
                <div
                  key={badge.key}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                    badge.earned
                      ? "border-amber-300 bg-amber-50"
                      : "border-slate-200 bg-slate-50 opacity-80"
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      badge.earned ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-400"
                    }`}
                  >
                    {badge.earned ? (
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p
                      className={`text-xs font-bold ${
                        badge.earned ? "text-amber-900" : "text-slate-600"
                      }`}
                    >
                      {meta.title[lang]}
                      {!badge.earned && (
                        <span className="ms-1.5 text-[11px] font-semibold text-slate-500">
                          {progress}/{badge.target}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600 leading-tight">{meta.desc[lang]}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}