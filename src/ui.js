import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { Alert, BackHandler, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useLang } from './i18n';

export const C = { maroon: '#681C28', gold: '#F2C66D', cream: '#FFF8EC', ink: '#2B1B17', muted: '#775B50' };
export const money = n => '₹' + Number(n || 0).toFixed(2);

const HINDI = {
  'Too many pending orders': 'आपके 3 order पहले से इंतज़ार में हैं',
  'Restaurant not available': 'रेस्टोरेंट अभी बंद है',
  'Some items are not available': 'कुछ item अब उपलब्ध नहीं हैं',
  'Order cannot be cancelled': 'यह order अब रद्द नहीं हो सकता',
  'Order already taken': 'यह order किसी और ने ले लिया',
  'Order not available': 'यह order अब उपलब्ध नहीं है',
  'Finish your current deliveries first': 'पहले अपनी चालू delivery पूरी करें',
  'Too many attempts, contact owner': 'OTP कई बार गलत हुआ, मालिक से बात करें',
  'User must log in once first': 'पहले वह व्यक्ति app में एक बार login करे',
  'Network request failed': 'Internet जाँचें'
};

export function showError(error) {
  const text = error?.message || String(error);
  Alert.alert('ZESTO', HINDI[text] ? `${HINDI[text]}\n${text}` : text);
}

export function confirm(t, message, action) {
  Alert.alert('ZESTO', message, [{ text: t('नहीं', 'No') }, { text: t('हाँ', 'Yes'), onPress: action }]);
}

// Android back button: go one step back inside the app instead of closing it.
export function useBack(active, goBack) {
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => sub.remove();
  }, [active, goBack]);
}

// Vibrates when a new id appears in a refreshed list (app must be open).
export function useNewAlert(ids) {
  const seen = useRef(null);
  useEffect(() => {
    if (!ids) return;
    if (seen.current && ids.some(id => !seen.current.has(id))) Vibration.vibrate(800);
    seen.current = new Set(ids);
  }, [ids && ids.join()]);
}

export function Button({ title, onPress, light, disabled }) {
  return (
    <TouchableOpacity disabled={disabled} onPress={onPress}
      style={[s.button, light && s.buttonLight, disabled && { opacity: 0.5 }]}>
      <Text style={[s.buttonText, light && { color: C.maroon }]}>{title}</Text>
    </TouchableOpacity>
  );
}

export function Input(props) {
  return <TextInput placeholderTextColor="#999" {...props} style={[s.input, props.style]} />;
}

export const Card = ({ children }) => <View style={s.card}>{children}</View>;
export const Title = ({ children }) => <Text style={s.title}>{children}</Text>;
export const Body = ({ children }) => <Text style={s.body}>{children}</Text>;
export const Note = ({ children }) => <Text style={s.note}>{children}</Text>;

export function Tabs({ items, value, onChange }) {
  return (
    <View style={s.tabs}>
      {items.map(([id, label]) => (
        <TouchableOpacity key={id} onPress={() => onChange(id)} style={[s.tab, value === id && s.tabOn]}>
          <Text style={{ color: value === id ? C.maroon : C.cream, fontWeight: 'bold' }}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// Loads data, and reloads every `every` ms for live order status.
export function useLoad(fetcher, deps = [], every) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const reload = useCallback(async () => {
    const res = await fetcher();
    if (res.error) setError(res.error.message);
    else { setData(res.data); setError(null); }
  }, deps);
  useEffect(() => {
    setData(null);
    reload();
    if (!every) return;
    const timer = setInterval(reload, every);
    return () => clearInterval(timer);
  }, [reload]);
  return { data, error, reload };
}

export function Status({ data, error, empty }) {
  const { t } = useLang();
  if (error) return <Note>{error}</Note>;
  if (!data) return <Note>{t('लोड हो रहा है…', 'Loading…')}</Note>;
  if (Array.isArray(data) && !data.length) return <Note>{empty || t('अभी कुछ नहीं है', 'Nothing here yet')}</Note>;
  return null;
}

const s = StyleSheet.create({
  button: { backgroundColor: C.maroon, padding: 13, borderRadius: 10, alignItems: 'center', marginTop: 8 },
  buttonLight: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.maroon },
  buttonText: { color: C.cream, fontWeight: 'bold', fontSize: 15 },
  input: { borderWidth: 1, borderColor: '#D8BDAA', borderRadius: 10, padding: 12, color: C.ink, backgroundColor: '#fff', fontSize: 16, marginTop: 8 },
  card: { backgroundColor: C.cream, borderRadius: 14, padding: 15, marginBottom: 12 },
  title: { color: C.maroon, fontSize: 17, fontWeight: 'bold', marginBottom: 4 },
  body: { color: C.ink, fontSize: 14, marginTop: 3 },
  note: { color: C.gold, fontSize: 14, textAlign: 'center', marginVertical: 12 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12 },
  tab: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: C.gold, marginRight: 8, marginBottom: 8 },
  tabOn: { backgroundColor: C.gold }
});
