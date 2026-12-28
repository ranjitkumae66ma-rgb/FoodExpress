import React, { useState } from 'react';
import { View } from 'react-native';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import OrderCard, { statusText } from './OrderCard';
import { Body, Button, Card, Input, Status, Tabs, Title, money, showError, useLoad } from './ui';

export default function Delivery({ profile }) {
  const { t } = useLang();
  const [tab, setTab] = useState('new');
  return (
    <View>
      <Tabs value={tab} onChange={setTab} items={[
        ['new', t('नए ऑर्डर', 'Available')],
        ['mine', t('मेरी डिलीवरी', 'My deliveries')],
        ['earn', t('कमाई', 'Earnings')]
      ]} />
      {tab === 'new' && <Available accepted={() => setTab('mine')} />}
      {tab === 'mine' && <Mine userId={profile.id} />}
      {tab === 'earn' && <Earnings userId={profile.id} />}
    </View>
  );
}

function Available({ accepted }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.rpc('available_orders'), [], 15000);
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
