import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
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
    long: {
      he: "הצעות שקיבלו תמיכה קהילתית ואושרו. התג מוענק כששלוש הצעות שאושרו.",
      en: "Proposals that earned community support and were accepted. Awarded for 3 accepted proposals.",
      ar: "اقتراحات حصلت على دعم المجتمع وتمت الموافقة عليها. تُمنح عند الموافقة على 3 اقتراحات.",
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
    long: {
      he: "הצבעה על הצעות שהגיעו להכרעה, בין אם התקבלו ובין אם נדחו. התג מוענק אחרי 20 הצבעות כאלה.",
      en: "Voting on proposals that reached a decision, whether accepted or rejected. Awarded after 20 such votes.",
      ar: "التصويت على اقتراحات وصلت إلى قرار، سواء قُبلت أو رُفضت. تُمنح بعد 20 تصويتًا من هذا النوع.",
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
    long: {
      he: "הצעת תרגום שאושרה והפכה לגרסה הרשמית של טקסט במסמך או בממשק.",
      en: "A translation suggestion that was approved as the official version of a text in a document or in the interface.",
      ar: "اقتراح ترجمة تمت الموافقة عليه ليصبح النسخة الرسمية لنص في مستند أو في الواجهة.",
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
    long: {
      he: "הצבעה נגד הצעה שהתקבלה היא חלק לגיטימי מהדיון ומגנה על קול המיעוט. התג מוענק על הצבעה כזו.",
      en: "Voting against a proposal that passed is a legitimate part of the discussion and protects the minority voice. Awarded for such a vote.",
      ar: "التصويت ضد اقتراح تم قبوله جزء مشروع من النقاش ويحمي صوت الأقلية. تُمنح على تصويت كهذا.",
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
    long: {
      he: "תגובות שקיבלו לייקים מהקהילה. התג מוענק אחרי 5 לייקים.",
      en: "Comments that received likes from the community. Awarded after 5 likes.",
      ar: "تعليقات حصلت على إعجابات من المجتمع. تُمنح بعد 5 إعجابات.",
    },
  },
};

export default function ProfileBadges({ userId }) {
  const { language } = useLanguage();
  const lang = language === "he" ? "he" : language === "ar" ? "ar" : "en";
  const [selected, setSelected] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["userBadges", userId],
    queryFn: () => base44.functions.invoke("getUserBadges", { userId }).then((res) => res.data),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  const badges = data?.badges || [];
  const selectedMeta = selected ? BADGE_META[selected.key] : null;

  return (
    <Card className="bg-white overflow-hidden w-full max-w-full">
      <div className="flex items-center gap-3 px-3 py-2 md:px-4 md:py-2.5 overflow-x-auto">
        <span className="text-sm md:text-base font-bold text-slate-900 whitespace-nowrap shrink-0">
          {lang === "he" ? "אותות" : lang === "ar" ? "أوسمة" : "Recognition"}
        </span>
        {isLoading ? (
          <div className="flex items-center gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="w-9 h-9 rounded-full shrink-0" />
            ))}
          </div>
        ) : (
          <TooltipProvider delayDuration={200}>
            <div className="flex items-center gap-2">
              {badges.map((badge) => {
                const meta = BADGE_META[badge.key];
                if (!meta) return null;
                const Icon = meta.icon;
                const progress = Math.min(badge.value, badge.target);
                return (
                  <Tooltip key={badge.key}>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setSelected(badge)}
                        aria-label={meta.title[lang]}
                        className={`w-9 h-9 rounded-full flex items-center justify-center border-2 shrink-0 transition-transform hover:scale-110 focus-visible:scale-110 ${
                          badge.earned
                            ? "bg-amber-500 border-amber-500 text-white"
                            : "bg-slate-100 border-slate-200 text-slate-400"
                        }`}
                      >
                        {badge.earned ? (
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="top" className="text-center max-w-[220px]">
                      <p className="font-bold text-sm">{meta.title[lang]}</p>
                      <p className="text-xs">
                        {meta.desc[lang]}
                        {!badge.earned && ` · ${progress}/${badge.target}`}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </TooltipProvider>
        )}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && selectedMeta && (
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    selected.earned ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {selected.earned ? (
                    <selectedMeta.icon className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
                {selectedMeta.title[lang]}
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600">
                {selectedMeta.desc[lang]}
                {" · "}
                {selected.earned
                  ? lang === "he" ? "הושג" : lang === "ar" ? "تم التحقيق" : "Earned"
                  : `${Math.min(selected.value, selected.target)}/${selected.target}`}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm text-slate-700 leading-relaxed">{selectedMeta.long[lang]}</p>
            {!selected.earned && (
              <p className="text-xs font-semibold text-amber-700">
                {lang === "he"
                  ? `עוד ${selected.target - Math.min(selected.value, selected.target)} כדי להשלים את האות`
                  : lang === "ar"
                  ? `بقي ${selected.target - Math.min(selected.value, selected.target)} لإكمال الوسام`
                  : `${selected.target - Math.min(selected.value, selected.target)} more to earn this recognition`}
              </p>
            )}
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}