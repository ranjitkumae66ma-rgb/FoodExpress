import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const Ctx = createContext({ lang: 'hi', t: (hi) => hi, toggle: () => {} });

export function LangProvider({ children }) {
  const [lang, setLang] = useState('hi');
  useEffect(() => {
    AsyncStorage.getItem('lang').then(v => v && setLang(v)).catch(() => {});
  }, []);
  const toggle = () => {
    const next = lang === 'hi' ? 'en' : 'hi';
    setLang(next);
    AsyncStorage.setItem('lang', next).catch(() => {});
  };
  const t = (hi, en) => (lang === 'hi' ? hi : en);
  return <Ctx.Provider value={{ lang, t, toggle }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
