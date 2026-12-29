import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, SafeAreaView, Image
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { supabase } from './supabase';

const roles = [
  { id: 'customer', title: 'Customer', hindi: 'ग्राहक', icon: '🛍️' },
  { id: 'owner', title: 'Owner / Admin', hindi: 'मालिक', icon: '🏪' },
  { id: 'staff', title: 'Staff', hindi: 'स्टाफ', icon: '👨‍🍳' },
  { id: 'delivery', title: 'Delivery Partner', hindi: 'डिलीवरी पार्टनर', icon: '🛵' },
];

export default function App() {
  const [role, setRole] = useState(null);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [session, setSession] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setMessage('सही 10 अंकों का मोबाइल नंबर डालें।');
      return;
    }
    if (otpSent && otp.length !== 6) {
      setMessage('6 अंकों का OTP डालें।');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const number = '+91' + phone;
      const { error } = otpSent
        ? await supabase.auth.verifyOtp({ phone: number, token: otp, type: 'sms' })
        : await supabase.auth.signInWithOtp({ phone: number });
      if (error) setMessage('लॉगिन नहीं हो पाया: ' + error.message);
      else if (!otpSent) setOtpSent(true);
    } catch (e) {
      setMessage('इंटरनेट कनेक्शन जाँचें: ' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setRole(null); setOtpSent(false); setOtp(''); setMessage('');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>ZESTO</Text>
          <Text style={styles.tagline}>खाना पसंद का, डिलीवरी फटाफट!</Text>
        </View>

        {session ? (
          <Menu onLogout={logout} />
        ) : !role ? (
          <>
            <Text style={styles.heading}>Welcome to ZESTO</Text>
            <Text style={styles.sub}>अपना विकल्प चुनें</Text>
            {roles.map(item => (
              <TouchableOpacity
                key={item.id}
                style={styles.role}
                onPress={() => setRole(item.id)}
              >
                <Text style={styles.emoji}>{item.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleTitle}>{item.title}</Text>
                  <Text style={styles.roleHindi}>{item.hindi}</Text>
                </View>
                <Text style={styles.arrow}>›</Text>
              </TouchableOpacity>
            ))}
          </>
        ) : (
          <View style={styles.login}>
            <TouchableOpacity onPress={() => {
              setRole(null); setOtpSent(false); setOtp(''); setMessage('');
            }}>
              <Text style={styles.back}>‹ वापस जाएँ</Text>
            </TouchableOpacity>

            <Text style={styles.heading}>मोबाइल लॉगिन</Text>
            <Text style={styles.sub}>
              {roles.find(r => r.id === role)?.title} के रूप में लॉगिन करें
            </Text>

            <Text style={styles.label}>मोबाइल नंबर</Text>
            <TextInput
              style={styles.input}
              placeholder="10 अंकों का मोबाइल नंबर"
              placeholderTextColor="#999"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onChangeText={value => { setPhone(value); setOtpSent(false); setOtp(''); }}
            />

            {otpSent && (
              <>
                <Text style={styles.label}>OTP</Text>
                <TextInput
                  style={styles.input}
                  placeholder="OTP दर्ज करें"
                  placeholderTextColor="#999"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={otp}
                  onChangeText={setOtp}
                />
              </>
            )}

            <TouchableOpacity
              style={styles.button}
              disabled={busy}
              onPress={submit}
            >
              <Text style={styles.buttonText}>
                {busy ? 'रुकिए…' : otpSent ? 'OTP सत्यापित करें' : 'OTP भेजें'}
              </Text>
            </TouchableOpacity>

            {!!message && <Text style={styles.note}>{message}</Text>}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function imageUri(value) {
  if (!value) return null;
  if (value.startsWith('http')) return value;
  return supabase.storage.from('menu-images').getPublicUrl(value).data.publicUrl;
}

function Menu({ onLogout }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    setItems(null);
    setError('');
    const result = await supabase
      .from('menu_items')
      .select('id, name, description, price, image_url')
      .eq('is_available', true)
      .order('name');
    if (result.error) setError(result.error.message);
    setItems(result.data || []);
  };

  useEffect(() => { load(); }, []);

  return (
    <View>
      <Text style={styles.heading}>मेन्यू</Text>
      {items === null && <Text style={styles.sub}>लोड हो रहा है…</Text>}
      {!!error && <Text style={styles.sub}>मेन्यू नहीं खुला: {error}</Text>}
      {items?.length === 0 && !error && (
        <Text style={styles.sub}>अभी मेन्यू में कोई आइटम नहीं है।</Text>
      )}
      {items?.map(item => (
        <View key={item.id} style={styles.card}>
          {!!item.image_url && (
            <Image source={{ uri: imageUri(item.image_url) }} style={styles.photo} />
          )}
          <Text style={styles.roleTitle}>{item.name}</Text>
          {!!item.description && <Text style={styles.roleHindi}>{item.description}</Text>}
          <Text style={styles.price}>₹{item.price}</Text>
        </View>
      ))}
      <TouchableOpacity style={styles.link} onPress={load}>
        <Text style={styles.sub}>दोबारा लोड करें</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.link} onPress={onLogout}>
        <Text style={styles.sub}>लॉगआउट</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF8EC', borderRadius: 14, padding: 14, marginBottom: 13 },
  photo: { width: '100%', height: 170, borderRadius: 10, marginBottom: 10 },
  price: { color: '#681C28', fontWeight: 'bold', fontSize: 18, marginTop: 8 },
  link: { alignItems: 'center', paddingTop: 10 },
  safe: { flex: 1, backgroundColor: '#681C28' },
  container: { flexGrow: 1, padding: 22, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: 35 },
  logo: { color: '#F2C66D', fontSize: 42, fontWeight: '900', letterSpacing: 4 },
  tagline: { color: '#FFF1D6', fontSize: 14, marginTop: 8 },
  heading: { color: '#FFF1D6', fontSize: 25, fontWeight: 'bold', marginBottom: 8 },
  sub: { color: '#E8C9C0', fontSize: 15, marginBottom: 22 },
  role: {
    backgroundColor: '#FFF8EC', borderRadius: 14, padding: 17,
    marginBottom: 13, flexDirection: 'row', alignItems: 'center'
  },
  emoji: { fontSize: 29, marginRight: 15 },
  roleTitle: { color: '#681C28', fontWeight: 'bold', fontSize: 17 },
  roleHindi: { color: '#775B50', marginTop: 3 },
  arrow: { color: '#681C28', fontSize: 30 },
  login: { backgroundColor: '#FFF8EC', borderRadius: 18, padding: 20 },
  back: { color: '#681C28', fontSize: 16, marginBottom: 22 },
  label: { color: '#681C28', fontWeight: 'bold', marginTop: 14, marginBottom: 7 },
  input: {
    borderWidth: 1, borderColor: '#D8BDAA', borderRadius: 10,
    padding: 14, color: '#222', fontSize: 16
  },
  button: {
    backgroundColor: '#681C28', padding: 16,
    borderRadius: 10, alignItems: 'center', marginTop: 22
  },
  buttonText: { color: '#FFF8EC', fontWeight: 'bold', fontSize: 16 },
  note: { color: '#775B50', fontSize: 12, marginTop: 15 }
});