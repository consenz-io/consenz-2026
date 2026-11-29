import React from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CheckCircle, AlertCircle } from 'lucide-react';

export default function ExtractionCompletenessNotice({ report, language, onReset }) {
  if (!report) return null;
  const copy = {
    he: ['לא זוהה תוכן חסר בבדיקה מול הקובץ המקורי.', 'זוהה תוכן חסר. אפשר להוסיף ידנית את החסר, או להעלות את הקובץ שוב.', 'לא ניתן לאשר את השלמות. אפשר להמשיך, אבל כדאי לעבור על הנושאים והסעיפים לפני יצירת המסמך.', 'עמוד', 'ניקוי ההעלאה והתחלה מחדש', 'מוצגים חלק מהממצאים בלבד.', 'הבדיקה מבוססת AI ואינה מבטיחה זיהוי של כל השמטה.'],
    ar: ['لم يُكتشف محتوى مفقود بالمقارنة مع الملف الأصلي.', 'اكتُشف محتوى مفقود. أضف الناقص يدويًا أو أعد رفع الملف.', 'تعذر تأكيد الاكتمال. يمكنك المتابعة، لكن راجع الموضوعات والبنود قبل إنشاء المستند.', 'صفحة', 'مسح الرفع والبدء من جديد', 'تُعرض بعض النتائج فقط.', 'الفحص يعتمد على الذكاء الاصطناعي ولا يضمن اكتشاف جميع الأجزاء المفقودة.'],
    en: ['No missing content detected against the original file.', 'Missing content detected. Add what is missing manually, or upload the file again.', 'Completeness could not be confirmed. You can continue, but review the topics and clauses before creating the document.', 'Page', 'Clear upload and start again', 'Only some findings are shown.', 'This AI-based check does not guarantee detection of every omission.']
  }[language] || ['No missing content detected.', 'Missing content detected. Add what is missing manually or upload again.', 'Verification unavailable. You can continue, but review the result first.', 'Page', 'Clear upload and start again', 'More findings exist.', 'AI verification may miss omissions.'];
  const passed = report.status === 'passed';
  const missing = report.status === 'missing';
  const Icon = passed ? CheckCircle : AlertCircle;
  return (
    <Alert variant={missing ? 'destructive' : 'default'} className={!passed && !missing ? 'bg-amber-50 border-amber-200' : ''} dir={language === 'en' ? 'ltr' : 'rtl'}>
      <Icon className="h-4 w-4" />
      <AlertDescription className="space-y-3">
        <p>{copy[passed ? 0 : report.status === 'missing' ? 1 : 2]}</p>
        {!!report.findings?.length && <ul className="list-disc list-inside space-y-2">{report.findings.map((finding, index) => <li key={index} dir="auto">{copy[3]} {finding.page}: {finding.excerpt}</li>)}</ul>}
        {report.pages?.filter(page => page.status !== 'complete').map(page => <p key={page.page} dir="auto">{copy[3]} {page.page}: {page.detail}</p>)}
        {report.hasMoreFindings && <p>{copy[5]}</p>}
        <p className="text-sm">{copy[6]}</p>
        {!passed && <Button type="button" variant="outline" onClick={onReset}>{copy[4]}</Button>}
      </AlertDescription>
    </Alert>
  );
}