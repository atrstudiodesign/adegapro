import { createContext, useContext, useState, type ReactNode } from 'react';
import { languages, preferenceKey, supportedLanguage, translate, type Language } from './messages';

const LanguageContext = createContext({ language: 'pt-BR' as Language, select: (_: Language) => {} });

export function LanguageProvider({children}:{children:ReactNode}) {
  const [language,setLanguage]=useState<Language>(() => {
    try { return supportedLanguage(window.localStorage.getItem(preferenceKey)); }
    catch { return 'pt-BR'; }
  });
  function select(next:Language){
    const valid=supportedLanguage(next);
    setLanguage(valid);
    try { window.localStorage.setItem(preferenceKey,valid); } catch { /* preference stays in memory */ }
  }
  return <LanguageContext.Provider value={{language,select}}>{children}</LanguageContext.Provider>;
}

export function useLanguage(){
  const {language,select}=useContext(LanguageContext);
  return {language,select,t:(text:string)=>translate(language,text)};
}

const names={ 'pt-BR':'Português', en:'English', es:'Español' };
export function LanguagePicker(){
  const {language,select,t}=useLanguage();
  return <select lang={language} aria-label={t('Idioma da interface')} value={language}
    onChange={e=>select(supportedLanguage(e.target.value))}
    className="max-w-full min-h-10 px-2 rounded-lg border border-neutral-600 bg-neutral-950 text-neutral-100 text-xs focus-visible:outline-2 focus-visible:outline-amber-400">
    {languages.map(code=><option key={code} value={code} lang={code}>{names[code]}</option>)}
  </select>;
}
