import React, { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import OrderCard, { statusText } from './OrderCard';
import { Body, Button, Card, Input, Status, Tabs, Title, money, showError, useBack, useLoad, useNewAlert } from './ui';

export default function Delivery({ profile }) {
  const { t } = useLang();
  const [tab, setTab] = useState('new');
  useBack(tab !== 'new', useCallback(() => setTab('new'), []));
  return (
    <View>
      <Tabs value={tab} onChange={setTab} items={[
        ['new', t('नए ऑर्डर', 'Available')],
        ['mine', t('मेरी डिलीवरी', 'My deliveries')],
        ['earn', t('कमाई', 'Earnings')],
        ['bank', t('बैंक', 'Bank')]
      ]} />
      {tab === 'new' && <Available accepted={() => setTab('mine')} />}
      {tab === 'mine' && <Mine userId={profile.id} />}
      {tab === 'earn' && <Earnings userId={profile.id} />}
      {tab === 'bank' && <Bank userId={profile.id} />}
    </View>
  );
}

function Available({ accepted }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.rpc('available_orders'), [], 15000);
  useNewAlert(q.data?.map(o => o.order_id));
  async function accept(id) {
    const { error } = await supabase.rpc('accept_delivery', { p_order: id });
    if (error) { showError(error); q.reload(); } else accepted();
  }
  return (
    <>
      <Status {...q} />
      {q.data?.map(o => (
        <Card key={o.order_id}>
          <Title>{o.restaurant_name} · {statusText(t, o.status)}</Title>
          <Body>{o.pickup_address}</Body>
          <Body>{money(o.total_amount)}</Body>
          <Body>{t('स्वीकार करने के बाद ग्राहक का पता दिखेगा', 'Customer address shows after you accept')}</Body>
          <Button title={t('स्वीकार करें', 'Accept')} onPress={() => accept(o.order_id)} />
        </Card>
      ))}
    </>
  );
}

const loadMine = userId => supabase.from('delivery_assignments')
  .select('id, commission, delivered_at, orders(*, order_items(*), restaurants(name, address))')
  .eq('delivery_partner_id', userId);

function Mine({ userId }) {
  const q = useLoad(() => loadMine(userId), [userId], 15000);
  const active = q.data?.filter(a => a.orders && !['delivered', 'cancelled'].includes(a.orders.status));
  return (
    <>
      <Status data={active} error={q.error} />
      {active?.map(a => <Job key={a.id} order={a.orders} reload={q.reload} />)}
    </>
  );
}

function Job({ order, reload }) {
  const { t } = useLang();
  const [otp, setOtp] = useState('');
  const contact = useLoad(() => supabase.rpc('order_contact', { p_order: order.id }), [order.id]);
  const c = contact.data?.[0];

  async function pickUp() {
    const { error } = await supabase.rpc('pick_up_order', { p_order: order.id });
    if (error) showError(error);
    reload();
  }
  async function complete() {
    const { data, error } = await supabase.rpc('complete_delivery', { p_order: order.id, p_otp: otp });
    if (error) return showError(error);
    if (!data) return showError(t('OTP गलत है', 'Wrong OTP'));
    reload();
  }

  return (
    <OrderCard order={order}>
      <Body>{t('पिकअप', 'Pickup')}: {order.restaurants?.name}, {order.restaurants?.address}</Body>
      {c && <Body>{c.full_name || ''} {c.phone || ''}</Body>}
      {order.status === 'ready' && <Button title={t('ऑर्डर उठा लिया', 'Picked up')} onPress={pickUp} />}
      {order.status === 'out_for_delivery' && (
        <>
          {order.payment_method === 'upi' && order.payment_status !== 'paid' && (
            <Title>{t('OTP से पहले जाँचें कि पैसे मिले (UPI या Razorpay)', 'Before OTP, confirm money received (UPI or Razorpay)')}: {money(order.total_amount)}</Title>
          )}
          <Input placeholder={t('ग्राहक का 4 अंकों का OTP', "Customer's 4-digit OTP")} keyboardType="number-pad" maxLength={4} value={otp} onChangeText={setOtp} />
          <Button title={t('डिलीवरी पूरी करें', 'Complete delivery')} disabled={otp.length !== 4} onPress={complete} />
        </>
      )}
    </OrderCard>
  );
}

function Earnings({ userId }) {
  const { t } = useLang();
  const q = useLoad(() => loadMine(userId).eq('status', 'delivered').order('delivered_at', { ascending: false }), [userId]);
  if (!q.data) return <Status {...q} />;
  const total = q.data.reduce((n, a) => n + Number(a.commission), 0);
  return (
    <>
      <Card><Title>{t('कुल कमाई', 'Total earnings')}: {money(total)}</Title></Card>
      <Status {...q} />
      {q.data.map(a => (
        <Card key={a.id}>
          <Body>{new Date(a.delivered_at).toLocaleString()} · {money(a.commission)}</Body>
        </Card>
      ))}
    </>
  );
}

function Bank({ userId }) {
  const q = useLoad(() => supabase.from('delivery_bank_details').select('*').eq('partner_id', userId), [userId]);
  if (!q.data) return <Status {...q} />;
  return <BankForm userId={userId} saved={q.data[0]} />;
}

function BankForm({ userId, saved }) {
  const { t } = useLang();
  const [holder, setHolder] = useState(saved?.account_holder || '');
  const [account, setAccount] = useState(saved?.account_number || '');
  const [ifsc, setIfsc] = useState(saved?.ifsc || '');
  const valid = holder.trim() && /^\d{9,18}$/.test(account) && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc);
  async function save() {
    const { error } = await supabase.from('delivery_bank_details')
      .upsert({ partner_id: userId, account_holder: holder.trim(), account_number: account, ifsc });
    if (error) return showError(error);
    Alert.alert('ZESTO', t('सेव हो गया', 'Saved'));
  }
  return (
    <Card>
      <Title>{t('बैंक details', 'Bank details')}</Title>
      <Input placeholder={t('खाताधारक का नाम', 'Account holder name')} value={holder} onChangeText={setHolder} />
      <Input placeholder={t('खाता नंबर', 'Account number')} keyboardType="number-pad" maxLength={18}
        value={account} onChangeText={v => setAccount(v.replace(/\D/g, ''))} />
      <Input placeholder="IFSC" autoCapitalize="characters" maxLength={11} value={ifsc} onChangeText={v => setIfsc(v.toUpperCase())} />
      <Button title={t('सेव करें', 'Save')} disabled={!valid} onPress={save} />
    </Card>
  );
}
