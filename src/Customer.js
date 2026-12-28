import React, { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Image, Linking, TouchableOpacity, View } from 'react-native';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import OrderCard from './OrderCard';
import { Body, Button, Card, Input, Note, Status, Tabs, Title, money, confirm, showError, useBack, useLoad } from './ui';

const PAY_LINK = 'https://razorpay.me/@ranjitdbhagat';

export default function Customer({ profile }) {
  const { t } = useLang();
  const [tab, setTab] = useState('food');
  const [restaurant, setRestaurant] = useState(null);
  const [cart, setCart] = useState({});

  useBack(tab === 'food' && !!restaurant, useCallback(() => setRestaurant(null), []));
  useBack(tab !== 'food', useCallback(() => setTab('food'), []));

  const open = r => {
    if (restaurant?.id !== r.id) setCart({});
    setRestaurant(r);
  };
  const add = (item, step) => setCart(c => {
    const quantity = Math.min(50, (c[item.id]?.quantity || 0) + step);
    const next = { ...c, [item.id]: { item, quantity } };
    if (quantity <= 0) delete next[item.id];
    return next;
  });
  const count = Object.values(cart).reduce((n, l) => n + l.quantity, 0);

  return (
    <View>
      <Tabs value={tab} onChange={setTab} items={[
        ['food', t('खाना', 'Food')],
        ['cart', t('कार्ट', 'Cart') + (count ? ` (${count})` : '')],
        ['orders', t('मेरे ऑर्डर', 'My orders')],
        ['profile', t('प्रोफ़ाइल', 'Profile')]
      ]} />
      {tab === 'food' && (restaurant
        ? <Menu restaurant={restaurant} cart={cart} add={add} back={() => setRestaurant(null)} />
        : <Restaurants open={open} />)}
      {tab === 'cart' && <Cart restaurant={restaurant} cart={cart} add={add}
        done={() => { setCart({}); setTab('orders'); }} />}
      {tab === 'orders' && <Orders userId={profile.id} />}
      {tab === 'profile' && <Profile profile={profile} />}
    </View>
  );
}

function Restaurants({ open }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('restaurants').select('*').eq('is_active', true).order('name'));
  return (
    <>
      <Status {...q} />
      {q.data?.map(r => (
        <Card key={r.id}>
          <Title>{r.name}</Title>
          <Body>{[r.address, r.city].filter(Boolean).join(', ')}</Body>
          <Button title={t('मेनू देखें', 'View menu')} onPress={() => open(r)} />
        </Card>
      ))}
    </>
  );
}

function Menu({ restaurant, cart, add, back }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('menu_items').select('*')
    .eq('restaurant_id', restaurant.id).eq('is_available', true).order('name'), [restaurant.id]);
  const categories = useLoad(() => supabase.from('categories').select('*')
    .eq('restaurant_id', restaurant.id).order('sort_order'), [restaurant.id]);
  const [category, setCategory] = useState('all');
  const items = q.data?.filter(i => category === 'all' || i.category_id === category);
  return (
    <>
      <TouchableOpacity onPress={back}><Note>{'‹ ' + restaurant.name}</Note></TouchableOpacity>
      <Status {...q} empty={t('मेनू अभी खाली है', 'The menu is empty')} />
      {!!categories.data?.length && <Tabs value={category} onChange={setCategory}
        items={[['all', t('सभी', 'All')], ...categories.data.map(x => [x.id, x.name])]} />}
      {items?.map(item => (
        <Card key={item.id}>
          <Image source={item.image_url ? { uri: item.image_url } : require('../assets/dish.png')}
            style={{ width: '100%', height: 160, borderRadius: 10, marginBottom: 8 }} />
          <Title>{item.name}</Title>
          {!!item.description && <Body>{item.description}</Body>}
          <Body>{money(item.price)}</Body>
          {cart[item.id] && <Body>{t('कार्ट में', 'In cart')}: {cart[item.id].quantity}</Body>}
          <Button title={t('जोड़ें', 'Add')} onPress={() => add(item, 1)} />
        </Card>
      ))}
    </>
  );
}

function Cart({ restaurant, cart, add, done }) {
  const { t } = useLang();
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [payment, setPayment] = useState('cash');
  const lines = Object.values(cart);
  useEffect(() => {
    AsyncStorage.getItem('address').then(v => v && setAddress(a => a || v)).catch(() => {});
  }, []);
  const total = lines.reduce((n, l) => n + l.quantity * Number(l.item.price), 0);
  if (!lines.length) return <Note>{t('कार्ट खाली है', 'Your cart is empty')}</Note>;

  async function place() {
    setBusy(true);
    const { error } = await supabase.rpc('place_order', {
      p_restaurant: restaurant.id,
      p_items: lines.map(l => ({ menu_item_id: l.item.id, quantity: l.quantity })),
      p_address: address,
      p_payment_method: payment
    });
    setBusy(false);
    if (error) return showError(error);
    AsyncStorage.setItem('address', address.trim()).catch(() => {});
    Alert.alert('ZESTO', t('ऑर्डर भेज दिया गया', 'Order placed'));
    done();
  }

  return (
    <Card>
      <Title>{restaurant.name}</Title>
      {lines.map(({ item, quantity }) => (
        <View key={item.id}>
          <Body>{quantity} × {item.name} — {money(quantity * item.price)}</Body>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button light title="−" onPress={() => add(item, -1)} /></View>
            <View style={{ flex: 1 }}><Button light title="+" onPress={() => add(item, 1)} /></View>
          </View>
        </View>
      ))}
      <Input placeholder={t('नवसारी का पूरा डिलीवरी पता', 'Full delivery address in Navsari')} multiline value={address} onChangeText={setAddress} />
      <Body>{t('कुल', 'Total')}: {money(total)}</Body>
      {[['cash', t('कैश ऑन डिलीवरी', 'Cash on delivery')], ['upi', t('UPI / Razorpay', 'UPI / Razorpay')]].map(([id, label]) => (
        <Button key={id} light={payment !== id} title={label} onPress={() => setPayment(id)} />
      ))}
      <Button title={t('ऑर्डर करें', 'Place order')} disabled={busy || !address.trim()} onPress={place} />
    </Card>
  );
}

function Orders({ userId }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('orders').select('*, order_items(*)')
    .eq('customer_id', userId).order('created_at', { ascending: false }).limit(30), [userId], 15000);
  return (
    <>
      <Status {...q} />
      {q.data?.map(order => (
        <OrderCard key={order.id} order={order}>
          {!['delivered', 'cancelled'].includes(order.status) && <DeliveryOtp orderId={order.id} />}
          {order.payment_method === 'upi' && order.payment_status !== 'paid'
            && ['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(order.status) && (
            <>
              <Body>{t('Razorpay पर यह रकम डालें', 'Enter this amount on Razorpay')}: {money(order.total_amount)} (#{order.id.slice(0, 8)})</Body>
              <Body>{t('पैसे दे चुके हैं तो दोबारा न दें। डिलीवरी वाले को payment दिखाएँ।', 'Already paid? Do not pay again. Show the payment to the delivery partner.')}</Body>
              <Button title={t('Razorpay से अभी भुगतान करें', 'Pay now with Razorpay')}
                onPress={() => Linking.openURL(PAY_LINK).catch(showError)} />
            </>
          )}
          {order.status === 'pending' && (
            <Button light title={t('ऑर्डर रद्द करें', 'Cancel order')}
              onPress={() => confirm(t, t('यह order रद्द करें?', 'Cancel this order?'), async () => {
                const { error } = await supabase.rpc('cancel_my_order', { p_order: order.id });
                if (error) showError(error); else q.reload();
              })} />
          )}
        </OrderCard>
      ))}
    </>
  );
}

function DeliveryOtp({ orderId }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.rpc('get_delivery_otp', { p_order: orderId }), [orderId]);
  if (!q.data) return null;
  return <Title>{t('डिलीवरी OTP', 'Delivery OTP')}: {q.data}</Title>;
}

function Profile({ profile }) {
  const { t } = useLang();
  const [name, setName] = useState(profile.full_name || '');
  return (
    <Card>
      <Body>{profile.phone}</Body>
      <Input placeholder={t('आपका नाम', 'Your name')} value={name} onChangeText={setName} />
      <Button title={t('सेव करें', 'Save')} disabled={!name.trim()} onPress={async () => {
        const { error } = await supabase.rpc('update_my_name', { p_name: name });
        if (error) showError(error); else Alert.alert('ZESTO', t('सेव हो गया', 'Saved'));
      }} />
    </Card>
  );
}
