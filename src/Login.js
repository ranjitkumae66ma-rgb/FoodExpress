import React, { useState } from 'react';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import { Body, Button, Card, Input, Title, showError } from './ui';

export default function Login() {
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const full = '+91' + phone;

  async function run(action) {
    setBusy(true);
    try {
      const { error } = await action();
      if (error) throw error;
      return true;
    } catch (e) {
      showError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const sendOtp = async () => {
    if (await run(() => supabase.auth.signInWithOtp({ phone: full }))) setSent(true);
  };
  const verify = () => run(() => supabase.auth.verifyOtp({ phone: full, token: otp, type: 'sms' }));

  return (
    <Card>
      <Title>{t('मोबाइल लॉगिन', 'Mobile login')}</Title>
      <Input placeholder={t('10 अंकों का मोबाइल नंबर', '10-digit mobile number')}
        keyboardType="number-pad" maxLength={10} value={phone} editable={!sent}
        onChangeText={v => setPhone(v.replace(/\D/g, ''))} />
      {sent ? (
        <>
          <Input placeholder="OTP" keyboardType="number-pad" maxLength={6} value={otp} onChangeText={setOtp} />
          <Button title={t('OTP सत्यापित करें', 'Verify OTP')} disabled={busy || otp.length < 6} onPress={verify} />
          <Button light title={t('नंबर बदलें', 'Change number')} onPress={() => { setSent(false); setOtp(''); }} />
        </>
      ) : (
        <Button title={t('OTP भेजें', 'Send OTP')} disabled={busy || phone.length !== 10} onPress={sendOtp} />
      )}
      <Body>{t('आपका panel आपके account के role से खुलेगा।', 'Your panel opens based on your account role.')}</Body>
    </Card>
  );
}
