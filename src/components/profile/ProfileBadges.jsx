import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FileCheck, ThumbsUp, Languages, Shield, Heart } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";

const BADGE_META = {
  accepted_proposals: {
    icon: FileCheck,
    title: { he: "הצעה שאושרה", en: "Accepted proposal", ar: "اقتراح تمت الموافقة عليه" },
    long: {
      he: "הצעות שקיבלו תמיכה קהילתית ואושרו. ההצעה שינתה את המסמך וקידמה את הקבוצה להסכמה.",
      en: "Proposals that earned community support and were accepted. The proposal changed the document and moved the group toward agreement.",
      ar: "اقتراحات حصلت على دعم المجتمع وتمت الموافقة عليها. غيّر الاقتراح المستند ودفع المجموعة نحو الاتفاق.",
    },
  },
  decided_votes: {
    icon: ThumbsUp,
    title: { he: "הצבעה שהשפיעה", en: "Deciding vote", ar: "تصويت مؤثر" },
    long: {
      he: "הצבעה על הצעות שהגיעו להכרעה, בין אם התקבלו ובין אם נדחו. ההצבעה עזרה לקבוצה להגיע להחלטה.",
      en: "Voting on proposals that reached a decision, whether accepted or rejected. The vote helped the group reach a decision.",
      ar: "التصويت على اقتراحات وصلت إلى قرار، سواء قُبلت أو رُفضت. ساعد التصويت المجموعة على الوصول إلى قرار.",
    },
  },
  translation_approved: {
    icon: Languages,
    title: { he: "תרגום שאושר", en: "Approved translation", ar: "ترجمة معتمدة" },
    long: {
      he: "הצעת תרגום שאושרה והפכה לגרסה הרשמית של טקסט במסמך או בממשק, כך שעוד אנשים יכולים להשתתף.",
      en: "A translation suggestion that was approved as the official version of a text in a document or in the interface, so more people can take part.",
      ar: "اقتراح ترجمة تمت الموافقة عليه ليصبح النسخة الرسمية لنص في مستند أو في الواجهة، ليتمكن المزيد من المشاركة.",
    },
  },
  minority_voice: {
    icon: Shield,
    title: { he: "קול המיעוט", en: "Minority voice", ar: "صوت الأقلية" },
    long: {
      he: "הצבעה נגד הצעה שהתקבלה היא חלק לגיטימי מהדיון ומגנה על קול המיעוט.",
      en: "Voting against a proposal that passed is a legitimate part of the discussion and protects the minority voice.",
      ar: "التصويت ضد اقتراح تم قبوله جزء مشروع من النقاش ويحمي صوت الأقلية.",
    },
  },
  community_voice: {
    icon: Heart,
    title: { he: "קול בקהילה", en: "Community voice", ar: "صوت المجتمع" },
    long: {
      he: "תגובות שקיבלו לייקים מהקהילה. הדיון עזר לאחרים להבין את ההצעה.",
      en: "Comments that received likes from the community. The discussion helped others understand the proposal.",
      ar: "تعليقات حصلت على إعجابات من المجتمع. ساعد النقاش الآخرين على فهم الاقتراح.",
    },
  },
};

const TEXT = {
  he: {
    ownTitle: "התרומה שלך",
    otherTitle: (name) => `התרומה של ${name}`,
    ownSubtitle: "התגים שלך מוענקים כהוקרה על פעולות שתרמו לקידום מסמכים והחלטות משותפות.",
    otherSubtitle: (name) => `התגים של ${name} מוענקים כהוקרה על פעולות שתרמו לקידום מסמכים והחלטות משותפות.`,
    badgeLabel: "תג על תרומה לקהילה",
    accepted: "הצעות שאושרו",
    decided: "הצבעות שהכריעו",
    emptyOwn: "עדיין אין לך תגים. תגים מוענקים על פעולות שתורמות לקהילה.",
    emptyOther: (name) => `עדיין אין ל${name} תגים על תרומה לקהילה.`,
  },
  en: {
    ownTitle: "Your contribution",
    otherTitle: (name) => `${name}'s contribution`,
    ownSubtitle: "Your badges are awarded in recognition of actions that helped move documents and shared decisions forward.",
    otherSubtitle: (name) => `${name}'s badges are awarded in recognition of actions that helped move documents and shared decisions forward.`,
    badgeLabel: "Badge for contributing to the community",
    accepted: "Accepted proposals",
    decided: "Deciding votes",
    emptyOwn: "No badges yet. Badges are awarded for actions that contribute to the community.",
    emptyOther: (name) => `${name} has no contribution badges yet.`,
  },
  ar: {
    ownTitle: "مساهمتك",
    otherTitle: (name) => `مساهمة ${name}`,
    ownSubtitle: "شاراتك تُمنح تقديرًا لأفعال ساعدت في دفع المستندات والقرارات المشتركة قدمًا.",
    otherSubtitle: (name) => `شارات ${name} تُمنح تقديرًا لأفعال ساعدت في دفع المستندات والقرارات المشتركة قدمًا.`,
    badgeLabel: "شارة على المساهمة في المجتمع",
    accepted: "اقتراحات تمت الموافقة عليها",
    decided: "تصويتات حاسمة",
    emptyOwn: "لا توجد شارات بعد. تُمنح الشارات على أفعال تساهم في المجتمع.",
    emptyOther: (name) => `ليس لدى ${name} شارات مساهمة بعد.`,
  },
};

export default function ProfileBadges({ userId, userName, isOwnProfile }) {
  const { language } = useLanguage();
  const lang = language === "he" ? "he" : language === "ar" ? "ar" : "en";
  const text = TEXT[lang];
  const [selected, setSelected] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["userBadges", userId],
    queryFn: () => base44.functions.invoke("getUserBadges", { userId }).then((res) => res.data),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  const allBadges = data?.badges || [];
  const earned = allBadges.filter((b) => b.earned && BADGE_META[b.key]);
  const valueOf = (key) => allBadges.find((b) => b.key === key)?.value || 0;
  const acceptedCount = valueOf("accepted_proposals");
  const decidedCount = valueOf("decided_votes");
  const selectedMeta = selected ? BADGE_META[selected.key] : null;

  return (
    <Card className="bg-white w-full max-w-full p-3 md:p-5">
      <h2 className="text-base md:text-lg font-bold text-slate-900">
        {isOwnProfile ? text.ownTitle : text.otherTitle(userName || "")}
      </h2>
      <p className="text-xs md:text-sm text-slate-600 mt-1">
        {isOwnProfile ? text.ownSubtitle : text.otherSubtitle(userName || "")}
      </p>

      {!isLoading && (
        <div className="flex flex-wrap gap-2 mt-3">
          <div className="flex items-baseline gap-1.5 rounded-lg bg-green-50 border border-green-200 px-3 py-1.5">
            <span className="text-lg md:text-xl font-bold text-green-800">{acceptedCount}</span>
            <span className="text-xs md:text-sm font-medium text-green-900">{text.accepted}</span>
          </div>
          <div className="flex items-baseline gap-1.5 rounded-lg bg-blue-50 border border-blue-200 px-3 py-1.5">
            <span className="text-lg md:text-xl font-bold text-blue-800">{decidedCount}</span>
            <span className="text-xs md:text-sm font-medium text-blue-900">{text.decided}</span>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 mt-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8 w-28 rounded-full" />
          ))}
        </div>
      ) : earned.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {earned.map((badge) => {
            const meta = BADGE_META[badge.key];
            const Icon = meta.icon;
            return (
              <button
                key={badge.key}
                type="button"
                onClick={() => setSelected(badge)}
                aria-label={meta.title[lang]}
                className="flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border border-amber-300 bg-amber-50 text-slate-800 hover:bg-amber-100 transition-colors"
              >
                <span className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="text-xs md:text-sm font-semibold whitespace-nowrap">{meta.title[lang]}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs md:text-sm text-slate-500 mt-3">
          {isOwnProfile ? text.emptyOwn : text.emptyOther(userName || "")}
        </p>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}>
        {selected && selectedMeta && (
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-amber-500 text-white">
                  <selectedMeta.icon className="w-5 h-5" aria-hidden="true" />
                </span>
                {selectedMeta.title[lang]}
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600">
                {text.badgeLabel}
              </DialogDescription>
            </DialogHeader>
            <p className="text-sm text-slate-700 leading-relaxed">{selectedMeta.long[lang]}</p>
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}