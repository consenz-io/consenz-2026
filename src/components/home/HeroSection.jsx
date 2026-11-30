import React from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, Users, Vote, Handshake } from "lucide-react";
import TourScrollButton from "@/components/tutorial/TourScrollButton";
import { useLanguage } from "@/components/LanguageContext";
import SingleLineHeroTitle from "@/components/home/SingleLineHeroTitle";
import TranslatablePlatformText from "@/components/translation/TranslatablePlatformText";

export default function HeroSection() {
  const { t, isRTL, language } = useLanguage();
  const [expandedCard, setExpandedCard] = React.useState(null);

  const tourLabel = { he: 'לסיור בפלטפורמה', ar: 'جولة في المنصة', en: 'Tour the Platform' };

  const moreLabel = { he: 'עוד..', ar: 'المزيد..', en: 'More..' };
  const lessLabel = { he: 'פחות', ar: 'أقل', en: 'Less' };

  const features = {
    he: [
    { icon: FileText, title: 'מהשכונה ועד המדינה', subtitle: 'יש מסמכים שמשפיעים על חיינו', tags: ['תקנון ועד בית', 'תקציב עירוני', 'תכנית מתאר', 'חוקים', 'חוקה'], longDesc: 'המסמכים שקובעים איך מתנהלים חיינו נכתבים לרוב הרחק מאלה שהם נוגעים להם. ב-Consenz כל מי שמושפע ממסמך יכול להשפיע על הניסוח שלו, בכל רמה: מהקהילה המקומית ועד הרמה הארצית.' },
    { icon: Users, title: 'עריכה משותפת בקבוצה גדולה', subtitle: 'כאן תוכלו לערוך אותם יחד גם בקבוצות גדולות', longDesc: 'כל משתתף יכול להציע סעיף חדש, עריכה של סעיף קיים או מחיקה שלו. כל הצעה נפתחת לדיון ולהצבעה, וכל קול נספר. המסמך מתעדכן עם ההחלטות של המשתתפים, לא רק של מי שמנהל אותו.' },
    { icon: Vote, title: 'כל הצעה עולה להצבעה', subtitle: 'הצבעה שקופה על כל שינוי', longDesc: 'כל משתתף רואה את ההצעות הפתוחות ומצביע בעד או נגד. ההצבעה גלויה, וכל אחד יכול לראות כמה תמיכה יש לכל הצעה לפני שהוא מחליט.' },
    { icon: Handshake, title: 'מגיעים להסכמה', subtitle: 'המסמך מתעדכן רק כשנבנית תמיכה רחבה', longDesc: 'הצעה מתקבלת כשהפער בין בעד ונגד מגיע לרף הנדרש. הרף מתעדכן לפי רמת ההסכמה שנבנתה במסמך, כך שהכללים מתפתחים עם הקהילה ומעודדים ניסוחים שמגייסים תמיכה רחבה.' }],

    ar: [
    { icon: FileText, title: 'من الحي إلى الدولة', subtitle: 'هناك وثائق تؤثر في حياتنا', tags: ['نظام لجنة الحي', 'ميزانية البلدية', 'المخطط الهيكلي', 'قوانين', 'دستور'], longDesc: 'الوثائق التي تحدد كيف تسير حياتنا تُكتب غالباً بعيداً عن من تمسّهم. في Consenz كل من تتأثر حياته بوثيقة يمكنه التأثير في صياغتها، على كل المستويات: من المجتمع المحلي حتى المستوى الوطني.' },
    { icon: Users, title: 'تحرير مشترك في مجموعة كبيرة', subtitle: 'هنا يمكنكم تحريرها معاً حتى في المجموعات الكبيرة', longDesc: 'يمكن لكل مشارك أن يقترح بنداً جديداً أو تعديل بند قائم أو حذفه. كل اقتراح يُفتح للنقاش والتصويت، ويُحسب كل صوت. وتتحدّث الوثيقة بقرارات المشاركين، لا بقرار من يديرها فقط.' },
    { icon: Vote, title: 'كل اقتراح يُطرح للتصويت', subtitle: 'تصويت شفاف على كل تغيير', longDesc: 'يرى كل مشارك الاقتراحات المفتوحة ويصوّت مؤيداً أو معارضاً. التصويت مكشوف، ويمكن لكل واحد أن يرى حجم التأييد لكل اقتراح قبل أن يقرر.' },
    { icon: Handshake, title: 'نصل إلى توافق', subtitle: 'لا تتحدّث الوثيقة إلا عندما يُبنى تأييد واسع', longDesc: 'يُقبل الاقتراح عندما يبلغ الفارق بين المؤيدين والمعارضين العتبة المطلوبة. وتُحدَّث العتبة وفق مستوى التوافق الذي بُني في الوثيقة، فتتطور القواعد مع المجتمع وتشجع على صياغات تحظى بتأييد واسع.' }],

    en: [
    { icon: FileText, title: 'From the neighborhood to the nation', subtitle: 'Some documents shape our lives', tags: ['Building committee bylaws', 'Municipal budget', 'Zoning plan', 'Laws', 'Constitution'], longDesc: 'The documents that decide how our lives are run are usually written far from the people they affect. On Consenz, everyone affected by a document can shape its wording, at every level: from the local community to the national one.' },
    { icon: Users, title: 'Editing together in a large group', subtitle: 'Here you can edit them together, even in large groups', longDesc: 'Every participant can propose a new clause, an edit to an existing one, or a deletion. Each proposal opens for discussion and voting, and every vote counts. The document updates with the decisions of its participants, not only whoever manages it.' },
    { icon: Vote, title: 'Every proposal goes to a vote', subtitle: 'A transparent vote on every change', longDesc: 'Every participant sees the open proposals and votes for or against. Voting is open, and each person can see how much support a proposal has before deciding.' },
    { icon: Handshake, title: 'Reaching agreement', subtitle: 'The document updates only when broad support is built', longDesc: 'A proposal is accepted when the gap between votes for and against reaches the required threshold. That threshold updates with the level of agreement the document has built, so the rules evolve with the community and reward wording that earns broad support.' }]

  };

  const startTutorial = () => {
    const STORAGE_KEY = 'consenz_tutorial';
    const fresh = { active: true, homeStepSeen: false, currentStep: 0, completedSteps: [] };
    try {localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));} catch {}
    if (window.restartTutorial) {
      window.restartTutorial('home');
    } else {
      window.location.reload();
    }
  };

  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-heading">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 via-indigo-600/10 to-purple-600/10" />
      {/* Background watermark logo — absolutely positioned, doesn't affect content flow */}
      <div className="absolute top-0 left-0 right-0 flex justify-center pt-8 md:pt-10 pointer-events-none select-none" aria-hidden="true">
        <div className="flex items-center gap-2 md:gap-3 opacity-[0.8]">
          <img src="https://media.base44.com/images/public/69ef99e5583af6a64ca3772e/5569749ec_image.png" alt="" className="w-9 h-9 md:w-16 md:h-16 shrink-0" />
          <span className="text-2xl md:text-6xl font-bold text-slate-900 tracking-tight">consenz</span>
        </div>
      </div>
      <div className="relative max-w-7xl md:py-24 py-14 px-5">
        <div className="text-center space-y-3 md:space-y-6">
          <Badge className="bg-blue-100 text-blue-700 border-blue-200 px-4 py-2">
            <TranslatablePlatformText tKey="democraticCollaboration" />
          </Badge>
          <h1 id="hero-heading" className="font-bold leading-tight">
            <SingleLineHeroTitle>{t('buildConsensusTitle')}</SingleLineHeroTitle>
            <br />
            <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent text-base md:text-4xl">
              {t('draftTogetherTitle')}
            </span>
          </h1>
          <div className="max-w-4xl mx-auto py-1 md:py-2 px-2 md:px-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-2 md:gap-3">
              {(features[language] || features.en).map((feature, idx) =>
              <div key={idx} className="flex flex-col h-full bg-white/85 border border-slate-200 rounded-xl p-3 md:p-4 shadow-sm hover:shadow-md transition-shadow text-start">
                <div className="flex items-start gap-2 sm:gap-3">
                  <div className="flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center text-white">
                    <feature.icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-slate-900 text-[13px] md:text-base leading-[1.15]">{feature.title}</h3>
                    <p className="text-slate-700 font-medium text-xs md:text-sm leading-relaxed mt-0.5">{feature.subtitle}</p>
                  </div>
                </div>
                {feature.tags &&
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {feature.tags.map((tag) =>
                  <span key={tag} className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 text-[10px] md:text-xs font-medium">
                    {tag}
                  </span>
                  )}
                </div>
                }
                <button
                  onClick={() => setExpandedCard(expandedCard === idx ? null : idx)}
                  className="self-start text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline transition-colors mt-auto pt-2"
                  aria-expanded={expandedCard === idx}>
                  {expandedCard === idx ? (lessLabel[language] || lessLabel.en) : (moreLabel[language] || moreLabel.en)}
                </button>
                {expandedCard === idx &&
                <p className="text-slate-600 text-xs md:text-sm leading-relaxed mt-2 pt-2 border-t border-slate-200">
                  {feature.longDesc}
                </p>
                }
              </div>
              )}
            </div>
          </div>
          <div className="flex gap-4 justify-center flex-wrap">
            <TourScrollButton
              label={tourLabel[language] || tourLabel.en}
              onClick={startTutorial} />
            <Button asChild size="lg" variant="outline" className="w-full md:w-auto">
              <Link to={createPageUrl("LearnMore")}>{t('learnMore')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>);

}