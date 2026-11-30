import React from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, Trophy, CheckCircle, MessageSquare } from "lucide-react";
import TourScrollButton from "@/components/tutorial/TourScrollButton";
import { useLanguage } from "@/components/LanguageContext";
import StatsCards from "./StatsCards";
import SingleLineHeroTitle from "@/components/home/SingleLineHeroTitle";
import TranslatablePlatformText from "@/components/translation/TranslatablePlatformText";

const scrollToGroups = () => {
  const el = window.document?.getElementById('recent-documents-section');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

export default function HeroSection({ documentsCount, displayedUsers, publicProfilesLoading, averageConsensus, onContributorsClick, contributorsCount }) {
  const { t, isRTL, language } = useLanguage();
  const [expandedCard, setExpandedCard] = React.useState(null);

  const tourLabel = { he: 'לסיור בפלטפורמה', ar: 'جولة في المنصة', en: 'Tour the Platform' };

  const moreLabel = { he: 'עוד..', ar: 'المزيد..', en: 'More..' };
  const lessLabel = { he: 'פחות', ar: 'أقل', en: 'Less' };

  const features = {
    he: [
    { icon: Users, title: 'להשפיע על החלטות', desc: 'מציעים שינויים ומצביעים על מה שחשוב', longDesc: 'כל משתתף יכול להציע סעיף חדש, עריכה או מחיקה. כל הצעה נפתחת לדיון ולהצבעה, וכל קול נספר. כך ההחלטות נקבעות על ידי מי שהן נוגעות לו, ולא רק על ידי מי שמנהל את המסמך.' },
    { icon: CheckCircle, title: 'להפוך הצבעות להסכמות', desc: 'הצעות שמקבלות תמיכה מצטרפות למסמך', longDesc: 'הצעה מתקבלת כשהפער בין בעד ונגד מגיע לרף הנדרש. הרף מתעדכן לפי רמת ההסכמה שנבנתה במסמך, כך שהכללים מתפתחים עם הקהילה ומעודדים ניסוחים שמגייסים תמיכה רחבה.' },
    { icon: MessageSquare, title: 'לתת מקום לקולות רבים', desc: 'דנים בסעיפים שונים ומתקדמים יחד', longDesc: 'הדיונים מחולקים לפי סעיפים, כך שאפשר לקדם נושאים שונים במקביל. כל משתתף בוחר מתי ואיפה להשתתף, גם כשהקהילה גדלה, וההצבעות מרכזות את ההכרעות למסמך אחד.' },
    { icon: Trophy, title: 'לעקוב אחרי הדרך', desc: 'רואים אילו הצעות התקבלו ואיך', longDesc: 'כל שינוי שהתקבל נשמר בהיסטוריית הגרסאות, עם ההסבר וההצבעה שהובילו אליו. אפשר לראות איך המסמך התפתח, מה התקבל ומה נדחה, ולחזור לכל שלב בדרך.' }],

    ar: [
    { icon: Users, title: 'التأثير في القرارات', desc: 'تقترح تغييرات وتصوّت على ما يهمك', longDesc: 'يمكن لكل مشارك أن يقترح بنداً جديداً أو تعديلاً أو حذفاً. كل اقتراح يُفتح للنقاش والتصويت، ويُحسب كل صوت. وهكذا تُحدَّد القرارات من قبل من تمسّه، لا من قبل من يدير الوثيقة فقط.' },
    { icon: CheckCircle, title: 'تحويل الأصوات إلى توافق', desc: 'الاقتراحات التي تحظى بدعم تنضم إلى الوثيقة', longDesc: 'يُقبل الاقتراح عندما يبلغ الفارق بين المؤيدين والمعارضين العتبة المطلوبة. وتُحدَّث العتبة وفق مستوى التوافق الذي بُني في الوثيقة، فتتطور القواعد مع المجتمع وتشجع على صياغات تحظى بتأييد واسع.' },
    { icon: MessageSquare, title: 'إفساح المجال لأصوات كثيرة', desc: 'نناقش بنوداً مختلفة ونتقدم معاً', longDesc: 'تُنظَّم النقاشات بحسب البنود، فيمكن العمل على قضايا مختلفة بالتوازي. يختار كل مشارك متى وأين يشارك، حتى مع نمو المجتمع، ويجمع التصويت القرارات في وثيقة واحدة.' },
    { icon: Trophy, title: 'متابعة الطريق', desc: 'ترى أي اقتراحات قُبلت وكيف', longDesc: 'كل تغيير مقبول يُحفظ في تاريخ الإصدارات، مع التفسير والتصويت اللذين أدّيا إليه. يمكنك أن ترى كيف تطورت الوثيقة، وما قُبل وما رُفض، والعودة إلى أي مرحلة من الطريق.' }],

    en: [
    { icon: Users, title: 'Influence decisions', desc: 'Propose changes and vote on what matters', longDesc: 'Every participant can propose a new clause, an edit, or a deletion. Each proposal opens for discussion and voting, and every vote counts. Decisions are made by the people they affect, not only by whoever manages the document.' },
    { icon: CheckCircle, title: 'Turn votes into agreement', desc: 'Proposals that gain support join the document', longDesc: 'A proposal is accepted when the gap between votes for and against reaches the required threshold. That threshold updates with the level of agreement the document has built, so the rules evolve with the community and reward wording that earns broad support.' },
    { icon: MessageSquare, title: 'Make room for many voices', desc: 'Discuss different clauses and move forward together', longDesc: 'Discussions are organized by clause, so different issues can move forward in parallel. Each participant chooses when and where to take part, even as the community grows, and voting brings the decisions together into one document.' },
    { icon: Trophy, title: 'Follow the path', desc: 'See which proposals were accepted, and how', longDesc: 'Every accepted change is kept in the version history, with the explanation and the vote that led to it. You can see how the document developed, what was accepted and what was rejected, and return to any step along the way.' }]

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
      <div className="relative max-w-7xl md:py-32 py-20 px-5">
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
          <div className="max-w-3xl mx-auto py-1 md:py-3 px-2 md:px-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:gap-3">
              {(features[language] || features.en).map((feature, idx) =>
              <div key={idx} className="flex flex-col bg-white/85 border border-slate-200 rounded-xl p-3 md:p-3.5 shadow-sm hover:shadow-md transition-shadow text-start">
                <div className="flex items-start gap-2 sm:gap-3">
                  <div className="flex-shrink-0 w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center text-white">
                    <feature.icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-slate-900 text-[13px] md:text-base leading-[1.15]">{feature.title}</h3>
                    <p className="text-slate-600 text-xs md:text-sm leading-relaxed mt-0.5 inline">{feature.desc}</p>
                    <button
                      onClick={() => setExpandedCard(expandedCard === idx ? null : idx)}
                      className="inline text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline transition-colors mr-1"
                      aria-expanded={expandedCard === idx}>
                      {expandedCard === idx ? (lessLabel[language] || lessLabel.en) : (moreLabel[language] || moreLabel.en)}
                    </button>
                  </div>
                </div>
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

        <StatsCards
          documentsCount={documentsCount}
          displayedUsers={displayedUsers}
          publicProfilesLoading={publicProfilesLoading}
          averageConsensus={averageConsensus}
          onContributorsClick={onContributorsClick}
          onDocumentsClick={scrollToGroups}
          contributorsCount={contributorsCount} />
        
      </div>
    </section>);

}