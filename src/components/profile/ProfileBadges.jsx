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
    title: { he: "מנסח", en: "Drafter", ar: "صيّاغ" },
    desc: {
      he: "3 הצעות שהצעת התקבלו",
      en: "3 of your proposals were accepted",
      ar: "قُبلت 3 من اقتراحاتك",
    },
  },
  decided_votes: {
    icon: ThumbsUp,
    title: { he: "מכריע", en: "Decider", ar: "حاسم" },
    desc: {
      he: "הצבעת על 20 הצעות שהגיעו להכרעה",
      en: "Voted on 20 proposals that reached a decision",
      ar: "صوّتت على 20 اقتراحًا وصلت إلى قرار",
    },
  },
  translation_approved: {
    icon: Languages,
    title: { he: "מתרגם", en: "Translator", ar: "مترجم" },
    desc: {
      he: "תרגום שהצעת אושר",
      en: "A translation you proposed was approved",
      ar: "تمت الموافقة على ترجمة اقترحتها",
    },
  },
  minority_voice: {
    icon: Shield,
    title: { he: "שומר על המיעוט", en: "Minority voice", ar: "صوت الأقلية" },
    desc: {
      he: "הצבעת נגד הצעה שהתקבלה",
      en: "Voted against a proposal that was accepted",
      ar: "صوّتت ضد اقتراح تم قبوله",
    },
  },
  community_voice: {
    icon: Heart,
    title: { he: "קול בקהילה", en: "Community voice", ar: "صوت المجتمع" },
    desc: {
      he: "5 לייקים על התגובות שלך",
      en: "5 likes on your comments",
      ar: "5 إعجابات على تعليقاتك",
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
      <CardHeader className="p-3 md:p-6">
        <CardTitle className="break-words">
          {lang === "he" ? "תגים" : lang === "ar" ? "شارات" : "Badges"}
        </CardTitle>
        <CardDescription className="break-words">
          {lang === "he"
            ? `תגים על התנהגות שמקדמת דיון ומסמכים משותפים, לא על כמות. הושגו ${earnedCount} מתוך ${badges.length || 5}.`
            : lang === "ar"
            ? `شارات على السلوك الذي يعزز النقاش والمستندات المشتركة، وليس على الكمية. تم تحقيق ${earnedCount} من ${badges.length || 5}.`
            : `Badges for behaviour that advances discussion and shared documents, not volume. ${earnedCount} of ${badges.length || 5} earned.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-3 md:p-6 pt-0 md:pt-0">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {badges.map((badge) => {
              const meta = BADGE_META[badge.key];
              if (!meta) return null;
              const Icon = meta.icon;
              const progress = Math.min(badge.value, badge.target);
              return (
                <div
                  key={badge.key}
                  className={`flex items-start gap-3 rounded-xl border-2 p-3 ${
                    badge.earned
                      ? "border-amber-300 bg-amber-50"
                      : "border-slate-200 bg-slate-50 opacity-80"
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      badge.earned ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-400"
                    }`}
                  >
                    {badge.earned ? (
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-bold text-sm ${
                        badge.earned ? "text-amber-900" : "text-slate-600"
                      }`}
                    >
                      {meta.title[lang]}
                    </p>
                    <p className="text-xs text-slate-600 leading-snug">{meta.desc[lang]}</p>
                    {!badge.earned && (
                      <p className="text-xs font-semibold text-slate-500 mt-1">
                        {progress}/{badge.target}
                      </p>
                    )}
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