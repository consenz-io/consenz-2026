import React from 'react';
import { Link } from 'react-router-dom';

const LOGO = 'https://media.base44.com/images/public/69ef99e5583af6a64ca3772e/5569749ec_image.png';

const HOME_LABEL = { he: 'לדף הבית של Consenz', ar: 'إلى الصفحة الرئيسية لـ Consenz', en: 'Go to Consenz home' };

/** Standalone frame for the public invitation page: brand header, one card, footer. */
export default function InviteShell({ language, isRTL, children }) {
  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex flex-col">
      <header className="px-4 py-5">
        <Link to="/" className="flex items-center gap-2 w-fit mx-auto">
          <img src={LOGO} alt="" className="w-9 h-9 rounded-xl shadow" />
          <span className="font-bold text-lg text-slate-900">Consenz</span>
        </Link>
      </header>
      <main className="flex-1 flex items-start md:items-center justify-center px-4 pb-10">
        <div className="w-full max-w-lg">{children}</div>
      </main>
      <footer className="pb-6 text-center">
        <Link to="/" className="text-xs text-slate-500 hover:text-blue-600 transition-colors">
          {HOME_LABEL[language] || HOME_LABEL.en}
        </Link>
      </footer>
    </div>
  );
}