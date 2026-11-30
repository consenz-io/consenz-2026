import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Button } from "@/components/ui/button";
import { MapPin, HeartHandshake, Users, Briefcase, GraduationCap, BookOpen, School, MessagesSquare, Megaphone, ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/components/LanguageContext";

const audiences = {
  he: [
    { icon: MapPin, name: 'קהילות מקומיות', benefit: 'קובעים יחד סדרי עדיפויות ליוזמות ולצרכים של השכונה' },
    { icon: HeartHandshake, name: 'עמותות וארגוני חברה אזרחית', benefit: 'מגבשים עמדות ותוכניות פעולה עם החברים והמתנדבים' },
    { icon: Users, name: 'קואופרטיבים ואגודות', benefit: 'מעדכנים תקנון וכללי עבודה בהחלטה משותפת' },
    { icon: Briefcase, name: 'ארגוני עובדים ואיגודים', benefit: 'מנסחים דרישות ומסכמים סדרי עדיפויות משותפים' },
    { icon: BookOpen, name: 'קהילות מקצועיות', benefit: 'יוצרים קווים מנחים וסטנדרטים בשיתוף החברים' },
    { icon: GraduationCap, name: 'קבוצות סטודנטים', benefit: 'מחליטים על יוזמות, תקציבים ופעילויות בקמפוס' },
    { icon: School, name: 'בתי ספר וקהילות הורים', benefit: 'מגבשים כללים והצעות עם הורים, מורים ותלמידים' },
    { icon: MessagesSquare, name: 'קהילות מקוונות', benefit: 'קובעים כללי קהילה ומדיניות יחד עם המשתתפים' },
    { icon: Megaphone, name: 'יוזמות אזרחיות ותנועות', benefit: 'בונים מצע ועמדות משותפות בתהליך שקוף' },
  ],
  ar: [
    { icon: MapPin, name: 'مجتمعات محلية', benefit: 'تحددون معاً أولويات المبادرات والاحتياجات في الحي' },
    { icon: HeartHandshake, name: 'جمعيات ومنظمات مجتمع مدني', benefit: 'تصوغون مواقف وخطط عمل مع الأعضاء والمتطوعين' },
    { icon: Users, name: 'تعاونيات وجمعيات', benefit: 'تحدّثون النظام الأساسي وقواعد العمل بقرار مشترك' },
    { icon: Briefcase, name: 'منظمات عمالية ونقابات', benefit: 'تصوغون المطالب وتتفقون على أولويات مشتركة' },
    { icon: BookOpen, name: 'مجتمعات مهنية', benefit: 'تبنون إرشادات ومعايير بمشاركة الأعضاء' },
    { icon: GraduationCap, name: 'مجموعات طلابية', benefit: 'تقررون المبادرات والميزانيات والأنشطة في الحرم' },
    { icon: School, name: 'مدارس ومجتمعات أولياء أمور', benefit: 'تصوغون قواعد ومقترحات مع الأهل والمعلمين والطلاب' },
    { icon: MessagesSquare, name: 'مجتمعات رقمية', benefit: 'تضعون قواعد المجتمع والسياسات مع المشاركين' },
    { icon: Megaphone, name: 'مبادرات وحركات مدنية', benefit: 'تبنون برنامجاً ومواقف مشتركة في عملية شفافة' },
  ],
  en: [
    { icon: MapPin, name: 'Local communities', benefit: 'Set priorities for neighborhood initiatives and needs together' },
    { icon: HeartHandshake, name: 'Nonprofits and civic organizations', benefit: 'Shape positions and action plans with members and volunteers' },
    { icon: Users, name: 'Cooperatives and associations', benefit: 'Update bylaws and working rules by shared decision' },
    { icon: Briefcase, name: 'Labor organizations and unions', benefit: 'Draft demands and agree on shared priorities' },
    { icon: BookOpen, name: 'Professional communities', benefit: 'Create guidelines and standards together with members' },
    { icon: GraduationCap, name: 'Student groups', benefit: 'Decide on campus initiatives, budgets, and activities' },
    { icon: School, name: 'Schools and parent communities', benefit: 'Shape rules and proposals with parents, teachers, and students' },
    { icon: MessagesSquare, name: 'Online communities', benefit: 'Set community rules and policies together with participants' },
    { icon: Megaphone, name: 'Civic initiatives and movements', benefit: 'Build a shared platform and positions in a transparent process' },
  ],
};

const labels = {
  he: { heading: 'למי Consenz יכולה לעזור?', sub: 'אם מקבלים החלטות יחד — בקהילה, בעמותה, בקואופרטיב או ביוזמה — היא יכולה לעזור', cta: 'איך זה יכול לעזור לקבוצה שלנו?' },
  ar: { heading: 'لمن يمكن أن تساعد Consenz؟', sub: 'إذا كنتم تتخذون قرارات معاً — في مجتمع أو جمعية أو مبادرة — فهي يمكن أن تساعدكم', cta: 'كيف يمكن أن يساعد مجموعتنا؟' },
  en: { heading: 'Who can Consenz help?', sub: 'If you make decisions together — in a community, nonprofit, cooperative, or initiative — it can help', cta: 'How can this help our group?' },
};

export default function AudienceSection() {
  const { language, isRTL } = useLanguage();
  const items = audiences[language] || audiences.en;
  const copy = labels[language] || labels.en;
  const Arrow = isRTL ? ArrowLeft : ArrowRight;

  return (
    <section id="audience-section" className="max-w-7xl mx-auto px-6 py-16" aria-labelledby="audience-heading">
      <div className="mb-8 text-center">
        <h2 id="audience-heading" className="text-3xl font-bold text-slate-900">
          {copy.heading}
        </h2>
        <p className="text-slate-600 mt-2">{copy.sub}</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((audience) => (
          <div
            key={audience.name}
            className="flex items-start gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md hover:border-blue-300 transition-all duration-200"
          >
            <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center text-white">
              <audience.icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 text-sm md:text-base leading-snug">{audience.name}</h3>
              <p className="text-slate-600 text-xs md:text-sm leading-relaxed mt-1">{audience.benefit}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 text-center">
        <Button asChild size="lg" className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white">
          <Link to={createPageUrl("LearnMore")}>
            {copy.cta}
            <Arrow className="w-4 h-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}