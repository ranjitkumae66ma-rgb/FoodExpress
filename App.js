import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  Image, Alert, Animated, Easing, Platform, StatusBar as RNStatusBar, KeyboardAvoidingView
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

const STATUS = {
  pending: 'नया ऑर्डर', accepted: 'स्वीकार', preparing: 'बन रहा है', ready: 'तैयार',
  out_for_delivery: 'रास्ते में', delivered: 'डिलीवर हो गया', cancelled: 'रद्द'
};
const NEXT = { pending: 'accepted', accepted: 'preparing', preparing: 'ready' };

function imageUri(value) {
  if (!value) return null;
  if (value.startsWith('http')) return value;
  return supabase.storage.from('menu-images').getPublicUrl(value).data.publicUrl;
}

function Button({ title, onPress, disabled, light }) {
  return (
    <TouchableOpacity
      style={[styles.button, light && styles.buttonLight, disabled && { opacity: 0.5 }]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.buttonText, light && styles.buttonTextLight]}>{title}</Text>
    </TouchableOpacity>
  );
}

// ZESTO के अक्षर एक-एक करके खुलते हैं और कुछ देर बाद दोबारा
function AnimatedLogo() {
  const letters = useRef('ZESTO'.split('').map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.stagger(350, letters.map(value => Animated.timing(value, {
        toValue: 1, duration: 600, easing: Easing.out(Easing.back(2)), useNativeDriver: true
      }))),
      Animated.delay(3000),
      Animated.parallel(letters.map(value => Animated.timing(value, {
        toValue: 0, duration: 300, useNativeDriver: true
      }))),
      Animated.delay(200)
    ]));
    loop.start();
    return () => loop.stop();
  }, [letters]);

  return (
    <View style={styles.logoRow} accessible accessibilityLabel="ZESTO">
      {letters.map((value, i) => (
        <Animated.Text key={i} style={[styles.logo, {
          opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [
            { perspective: 600 },
            { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
            { rotateY: value.interpolate({ inputRange: [0, 1], outputRange: ['90deg', '0deg'] }) },
            { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }
          ]
        }]}>{'ZESTO'[i]}</Animated.Text>
      ))}
    </View>
  );
}

function Field(props) {
  return <TextInput style={styles.input} placeholderTextColor="#999" {...props} />;
}

function Login() {
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async () => {
    if (!/^[6-9]\d{9}$/.test(phone)) return setMessage('सही 10 अंकों का मोबाइल नंबर डालें।');
    if (sent && otp.length !== 6) return setMessage('6 अंकों का OTP डालें।');
    setBusy(true);
    setMessage('');
    const number = '+91' + phone;
    const { error } = sent
      ? await supabase.auth.verifyOtp({ phone: number, token: otp, type: 'sms' })
      : await supabase.auth.signInWithOtp({ phone: number });
    setBusy(false);
    if (error) setMessage('लॉगिन नहीं हो पाया: ' + error.message);
    else if (!sent) setSent(true);
  };

  return (
    <View>
      <AnimatedLogo />
      <Image source={require('./assets/background.jpg')} style={styles.hero} />
      <View style={styles.card}>
        <Text style={styles.title}>मोबाइल लॉगिन</Text>
        <Field
          placeholder="10 अंकों का मोबाइल नंबर"
          keyboardType="phone-pad"
          maxLength={10}
          value={phone}
          onChangeText={v => { setPhone(v); setSent(false); setOtp(''); }}
        />
        {sent && (
          <Field placeholder="OTP दर्ज करें" keyboardType="number-pad" maxLength={6}
            value={otp} onChangeText={setOtp} />
        )}
        <Button disabled={busy} onPress={submit}
          title={busy ? 'रुकिए…' : sent ? 'OTP सत्यापित करें' : 'OTP भेजें'} />
        {!!message && <Text style={styles.muted}>{message}</Text>}
      </View>
    </View>
  );
}

function useMenu(all) {
  const [items, setItems] = useState(null);
  const load = useCallback(async () => {
    let query = supabase.from('menu_items')
      .select('id, restaurant_id, name, description, price, image_url, is_available')
      .order('name');
    if (!all) query = query.eq('is_available', true);
    const { data, error } = await query;
    if (error) Alert.alert('मेन्यू नहीं खुला', error.message);
    setItems(data || []);
  }, [all]);
  useEffect(() => { load(); }, [load]);
  return [items, load];
}

function Shop({ onOrdered, active }) {
  const [items, load] = useMenu(false);
  const [cart, setCart] = useState({});
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState('cash');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (active) load(); }, [active, load]);

  const chosen = (items || []).filter(i => cart[i.id]);
  const total = chosen.reduce((sum, i) => sum + Number(i.price) * cart[i.id], 0);

  const change = (item, step) => setCart(old => {
    const other = (items || []).find(i => old[i.id] && i.restaurant_id !== item.restaurant_id);
    if (step > 0 && other) {
      Alert.alert('एक बार में एक ही रेस्टोरेंट से ऑर्डर करें');
      return old;
    }
    const next = { ...old, [item.id]: Math.min(50, Math.max(0, (old[item.id] || 0) + step)) };
    if (!next[item.id]) delete next[item.id];
    return next;
  });

  const order = async () => {
    if (!address.trim()) return Alert.alert('डिलीवरी का पता लिखें');
    setBusy(true);
    const { error } = await supabase.rpc('place_order', {
      p_restaurant: chosen[0].restaurant_id,
      p_items: chosen.map(i => ({ menu_item_id: i.id, quantity: cart[i.id] })),
      p_address: address,
      p_payment_method: payment
    });
    setBusy(false);
    if (error) return Alert.alert('ऑर्डर नहीं हुआ', error.message);
    setCart({});
    Alert.alert('ऑर्डर हो गया', 'स्थिति "ऑर्डर" में देखें।');
    onOrdered();
  };

  return (
    <View>
      {items === null && <Text style={styles.info}>लोड हो रहा है…</Text>}
      {items?.length === 0 && <Text style={styles.info}>अभी मेन्यू में कोई आइटम नहीं है।</Text>}
      {items?.map(item => (
        <View key={item.id} style={styles.card}>
          {!!item.image_url && <Image source={{ uri: imageUri(item.image_url) }} style={styles.photo} />}
          <Text style={styles.title}>{item.name}</Text>
          {!!item.description && <Text style={styles.muted}>{item.description}</Text>}
          <View style={styles.row}>
            <Text style={styles.price}>₹{item.price}</Text>
            {cart[item.id] ? (
              <View style={styles.row}>
                <Button light title="−" onPress={() => change(item, -1)} />
                <Text style={styles.qty}>{cart[item.id]}</Text>
                <Button light title="+" onPress={() => change(item, 1)} />
              </View>
            ) : <Button title="जोड़ें +" onPress={() => change(item, 1)} />}
          </View>
        </View>
      ))}

      {chosen.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>आपका ऑर्डर</Text>
          {chosen.map(i => (
            <Text key={i.id} style={styles.muted}>{i.name} × {cart[i.id]} = ₹{Number(i.price) * cart[i.id]}</Text>
          ))}
          <Text style={styles.price}>कुल ₹{total}</Text>
          <Field placeholder="डिलीवरी का पूरा पता" multiline value={address} onChangeText={setAddress} />
          <View style={styles.row}>
            <Button light={payment !== 'cash'} title="Cash" onPress={() => setPayment('cash')} />
            <Button light={payment !== 'upi'} title="डिलीवरी पर UPI" onPress={() => setPayment('upi')} />
          </View>
          <Button disabled={busy} title={busy ? 'रुकिए…' : 'ऑर्डर करें'} onPress={order} />
        </View>
      )}
      <Button light title="मेन्यू दोबारा लोड करें" onPress={load} />
    </View>
  );
}

function Orders({ userId, manage }) {
  const [orders, setOrders] = useState(null);

  const load = useCallback(async () => {
    let query = supabase.from('orders')
      .select('id, status, total_amount, payment_method, delivery_address, created_at, order_items(id, item_name, quantity)')
      .order('created_at', { ascending: false })
      .limit(50);
    if (!manage) query = query.eq('customer_id', userId);
    const { data, error } = await query;
    if (error) Alert.alert('ऑर्डर नहीं खुले', error.message);
    const list = data || [];
    if (!manage) {
      await Promise.all(list.filter(o => !['delivered', 'cancelled'].includes(o.status)).map(async o => {
        o.code = (await supabase.rpc('get_delivery_otp', { p_order: o.id })).data;
      }));
    }
    setOrders(list);
  }, [userId, manage]);
  useEffect(() => { load(); }, [load]);

  const run = async (name, args) => {
    const { error } = await supabase.rpc(name, args);
    if (error) Alert.alert('नहीं हो पाया', error.message);
    load();
  };

  return (
    <View>
      {orders === null && <Text style={styles.info}>लोड हो रहा है…</Text>}
      {orders?.length === 0 && <Text style={styles.info}>अभी कोई ऑर्डर नहीं है।</Text>}
      {orders?.map(o => (
        <View key={o.id} style={styles.card}>
          <Text style={styles.title}>{STATUS[o.status] || o.status} · ₹{o.total_amount}</Text>
          {o.order_items.map(i => <Text key={i.id} style={styles.muted}>{i.item_name} × {i.quantity}</Text>)}
          <Text style={styles.muted}>{o.delivery_address}</Text>
          <Text style={styles.muted}>{o.payment_method.toUpperCase()} · {new Date(o.created_at).toLocaleString('en-IN')}</Text>
          {!!o.code && <Text style={styles.price}>डिलीवरी OTP: {o.code}</Text>}
          {manage && NEXT[o.status] && (
            <Button title={STATUS[NEXT[o.status]] + ' करें'}
              onPress={() => run('set_order_status', { p_order: o.id, p_status: NEXT[o.status] })} />
          )}
          {manage && NEXT[o.status] && (
            <Button light title="रद्द करें"
              onPress={() => run('set_order_status', { p_order: o.id, p_status: 'cancelled' })} />
          )}
          {!manage && o.status === 'pending' && (
            <Button light title="ऑर्डर रद्द करें" onPress={() => run('cancel_my_order', { p_order: o.id })} />
          )}
        </View>
      ))}
      <Button light title="दोबारा लोड करें" onPress={load} />
    </View>
  );
}

const EMPTY = { id: null, name: '', price: '', description: '', image_url: null, is_available: true };

function Admin() {
  const [items, load] = useMenu(true);
  const [restaurants, setRestaurants] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  useEffect(() => {
    supabase.from('restaurants').select('id, name').order('created_at')
      .then(({ data }) => setRestaurants(data || []));
  }, []);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.6
    });
    if (!result.canceled) setPhoto(result.assets[0]);
  };

  const reset = () => { setForm(EMPTY); setPhoto(null); };

  const save = async () => {
    const price = Number(form.price);
    const restaurantId = form.restaurant_id || restaurants[0]?.id;
    if (!form.name.trim() || !String(form.price).trim() || !(price >= 0)) {
      return Alert.alert('नाम और सही दाम लिखें');
    }
    if (!restaurantId) return Alert.alert('कोई रेस्टोरेंट नहीं मिला');
    setBusy(true);
    try {
      let imageUrl = form.image_url;
      if (photo) {
        const type = photo.mimeType || 'image/jpeg';
        const path = restaurantId + '/' + Date.now() + '.' + (type.split('/')[1] || 'jpg');
        const body = await (await fetch(photo.uri)).arrayBuffer();
        const upload = await supabase.storage.from('menu-images').upload(path, body, { contentType: type });
        if (upload.error) throw upload.error;
        imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl;
      }
      const row = {
        restaurant_id: restaurantId, name: form.name.trim(), price,
        description: (form.description || '').trim() || null,
        image_url: imageUrl, is_available: form.is_available
      };
      const { error } = form.id
        ? await supabase.from('menu_items').update(row).eq('id', form.id).select().single()
        : await supabase.from('menu_items').insert(row).select().single();
      if (error) throw error;
      reset();
      load();
      Alert.alert('सेव हो गया');
    } catch (e) {
      Alert.alert('सेव नहीं हुआ', e.message);
    } finally {
      setBusy(false);
    }
  };

  const preview = photo?.uri || imageUri(form.image_url);

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.title}>{form.id ? 'आइटम बदलें' : 'नया आइटम जोड़ें'}</Text>
        {!!preview && <Image source={{ uri: preview }} style={styles.photo} />}
        <Button light title="फ़ोटो चुनें" onPress={pick} />
        <Field placeholder="नाम" value={form.name} onChangeText={v => set('name', v)} />
        <Field placeholder="दाम (₹)" keyboardType="decimal-pad" value={String(form.price)} onChangeText={v => set('price', v)} />
        <Field placeholder="विवरण (ज़रूरी नहीं)" multiline value={form.description || ''} onChangeText={v => set('description', v)} />
        <Button light title={form.is_available ? 'उपलब्ध है ✓' : 'अभी बंद है ✕'}
          onPress={() => set('is_available', !form.is_available)} />
        <Button disabled={busy} title={busy ? 'रुकिए…' : 'सेव करें'} onPress={save} />
        {!!form.id && <Button light title="बदलाव छोड़ें" onPress={reset} />}
      </View>
      <Text style={styles.info}>आइटम बदलने के लिए उस पर टैप करें</Text>
      {items?.map(item => (
        <TouchableOpacity key={item.id} style={styles.card} onPress={() => { setForm(item); setPhoto(null); }}>
          <Text style={styles.title}>{item.name} · ₹{item.price}</Text>
          {!item.is_available && <Text style={styles.muted}>अभी बंद है</Text>}
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Home({ userId }) {
  const [role, setRole] = useState(null);
  const [tab, setTab] = useState('menu');

  useEffect(() => {
    supabase.from('profiles').select('role').eq('id', userId).single()
      .then(({ data, error }) => {
        if (error) Alert.alert('प्रोफ़ाइल नहीं खुली', error.message);
        setRole(data?.role || 'customer');
      });
  }, [userId]);

  if (!role) return <Text style={styles.info}>लोड हो रहा है…</Text>;

  const tabs = [['menu', 'मेन्यू'], ['orders', 'ऑर्डर']];
  if (role === 'owner') tabs.push(['admin', 'एडमिन']);
  const manage = role === 'owner' || role === 'staff';

  return (
    <View>
      <AnimatedLogo />
      <View style={styles.row}>
        {tabs.map(([id, label]) => (
          <Button key={id} light={tab !== id} title={label} onPress={() => setTab(id)} />
        ))}
      </View>
      {role === 'delivery' && <Text style={styles.info}>डिलीवरी पैनल अभी बन रहा है।</Text>}
      <View style={tab === 'menu' ? null : { display: 'none' }}>
        {tab === 'menu' && <Text style={styles.info}>मनपसंद चीज़ चुनें</Text>}
        <Shop active={tab === 'menu'} onOrdered={() => setTab('orders')} />
      </View>
      {tab === 'orders' && <Orders userId={userId} manage={manage} />}
      {tab === 'admin' && <Admin />}
      <Button light title="लॉगआउट" onPress={() => supabase.auth.signOut()} />
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {session ? <Home userId={session.user.id} /> : <Login />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#4A080C' },
  container: { padding: 16, paddingTop: (RNStatusBar.currentHeight || 40) + 12, paddingBottom: 60 },
  hero: { width: '100%', height: undefined, aspectRatio: 639 / 942, borderRadius: 18, marginBottom: 14 },
  logoRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 8 },
  logo: {
    color: '#F2C66D', fontSize: 46, fontWeight: '900', fontStyle: 'italic', paddingHorizontal: 4,
    textShadowColor: '#000', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 6
  },
  info: { color: '#FFF1D6', textAlign: 'center', marginVertical: 12 },
  card: { backgroundColor: '#FFF8EC', borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#F2C66D' },
  title: { color: '#681C28', fontWeight: 'bold', fontSize: 17 },
  muted: { color: '#775B50', marginTop: 5 },
  price: { color: '#681C28', fontWeight: 'bold', fontSize: 18, marginTop: 8 },
  photo: { width: '100%', height: 170, borderRadius: 10, marginVertical: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 },
  qty: { color: '#681C28', fontSize: 18, fontWeight: 'bold', marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#D8BDAA', borderRadius: 10, padding: 12, color: '#222', fontSize: 16, marginTop: 10, backgroundColor: '#fff' },
  button: { backgroundColor: '#681C28', borderWidth: 1, borderColor: '#F2C66D', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 18, alignItems: 'center', marginTop: 10 },
  buttonLight: { backgroundColor: '#FFF1D6' },
  buttonText: { color: '#FFF8EC', fontWeight: 'bold', fontSize: 15 },
  buttonTextLight: { color: '#681C28' }
});
