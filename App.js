import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, SafeAreaView
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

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

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>ZESTO</Text>
          <Text style={styles.tagline}>खाना पसंद का, डिलीवरी फटाफट!</Text>
        </View>

        {!role ? (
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
              setRole(null); setOtpSent(false); setOtp('');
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
              onChangeText={setPhone}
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
              onPress={() => {
                if (phone.length !== 10) return;
                setOtpSent(true);
              }}
            >
              <Text style={styles.buttonText}>
                {otpSent ? 'OTP सत्यापित करें' : 'आगे बढ़ें'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.note}>
              यह शुरुआती स्क्रीन है। वास्तविक OTP सत्यापन अभी जोड़ा नहीं गया है।
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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