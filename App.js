import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text as RNText, TextInput as RNTextInput, TouchableOpacity, StyleSheet, ScrollView,
  Image, Alert as RNAlert, Animated, Easing, Platform, StatusBar as RNStatusBar, KeyboardAvoidingView, BackHandler, Linking, Vibration, Share, RefreshControl
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { useKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { tr, setLang } from './i18n';

function Text({ children, ...props }) {
  return <RNText {...props}>{React.Children.map(children, tr)}</RNText>;
}

function TextInput({ placeholder, ...props }) {
  return <RNTextInput placeholder={tr(placeholder)} {...props} />;
}

const Alert = {
  alert: (title, message, buttons) =>
    RNAlert.alert(tr(title), tr(message), buttons?.map(b => ({ ...b, text: tr(b.text) })))
};

// अलग डिलीवरी और ग्राहक ऐप के build (app.config.js देखें)
const DELIVERY_APP = process.env.EXPO_PUBLIC_APP_VARIANT === 'delivery';
const CUSTOMER_APP = process.env.EXPO_PUBLIC_APP_VARIANT === 'customer';
// अलग ऐप में एक ही पैनल होता है
const ONLY_PANEL = DELIVERY_APP ? 'delivery' : CUSTOMER_APP ? 'customer' : null;

const STATUS = {
  pending: 'नया ऑर्डर', accepted: 'स्वीकार', preparing: 'बन रहा है', ready: 'तैयार',
  out_for_delivery: 'रास्ते में', delivered: 'डिलीवर हो गया', cancelled: 'रद्द'
};
const NEXT = { pending: 'accepted', accepted: 'preparing', preparing: 'ready' };
const NEXT_LABEL = { pending: 'स्वीकार करें', accepted: 'बनाना शुरू करें', preparing: 'तैयार है' };

const PAY_LINK = 'https://razorpay.me/@ranjitdbhagat';
const UPI_ID = 'BHARATPE.8R0H0T6N4I11015@fbpe';
const UPI_APPS = [
  { name: 'PhonePe', url: 'phonepe://pay', color: '#5F259F' },
  { name: 'Google Pay', url: 'tez://upi/pay', color: '#1A73E8' },
  { name: 'Paytm', url: 'paytmmp://pay', color: '#002E6E' },
  { name: 'दूसरा UPI ऐप', url: 'upi://pay', color: '#681C28' }
];

// चुने हुए UPI ऐप में रकम भरी हुई खुलती है। पैसा आया या नहीं, मालिक जाँचते हैं।
function UpiButtons({ amount, note }) {
  const open = url => Linking.openURL(url)
    .catch(() => Alert.alert('ऐप नहीं खुला', 'यह ऐप फ़ोन में नहीं है। दूसरा विकल्प चुनें।'));
  const query = '?pa=' + UPI_ID + '&pn=ZESTO&am=' + Number(amount).toFixed(2) +
    '&cu=INR&tn=' + encodeURIComponent(note);
  return (
    <View>
      <Text style={styles.price}>UPI से ₹{amount} भरें</Text>
      {UPI_APPS.map(app => (
        <TouchableOpacity key={app.name} style={[styles.button, { backgroundColor: app.color }]}
          onPress={() => open(app.url + query)}>
          <Text style={styles.buttonText}>{app.name}</Text>
        </TouchableOpacity>
      ))}
      <Button light title="Razorpay पेज से भरें" onPress={() => open(PAY_LINK)} />
      <Text style={styles.muted}>भुगतान एक ही बार करें। पैसा मिलने की पुष्टि मालिक करते हैं।</Text>
    </View>
  );
}

// नया ऑर्डर आने पर रिंगटोन (स्टाफ, ऑनर और डिलीवरी पार्टनर के फ़ोन पर, ऐप खुला रहते हुए)
function OrderAlarm({ delivery }) {
  useKeepAwake();
  const player = useAudioPlayer(require('./assets/ringtone.wav'));
  const dismissed = useRef(new Set());
  const [fresh, setFresh] = useState([]);
  const ringing = fresh.length > 0;

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    const check = async () => {
      const { data } = delivery
        ? await supabase.rpc('available_orders')
        : await supabase.from('orders').select('id, total_amount').eq('status', 'pending');
      if (data) setFresh(data.map(o => ({ ...o, id: o.id || o.order_id })).filter(o => !dismissed.current.has(o.id)));
    };
    check();
    const timer = setInterval(check, 8000);
    return () => clearInterval(timer);
  }, [delivery]);

  useEffect(() => {
    if (!ringing) return;
    player.loop = true;
    player.seekTo(0);
    player.play();
    Vibration.vibrate([0, 700, 400], true);
    return () => {
      try { player.pause(); } catch (e) {}
      Vibration.cancel();
    };
  }, [ringing, player]);

  if (!ringing) return null;
  return (
    <View style={[styles.card, { borderColor: '#D00', borderWidth: 4 }]}>
      <Text style={styles.title}>🚨 {fresh.length} नया ऑर्डर आया है!</Text>
      {fresh.map(o => <Text key={o.id} style={styles.price}>{orderNo(o.id)} · ₹{o.total_amount}</Text>)}
      <Button title="रिंगटोन बंद करें" onPress={() => {
        fresh.forEach(o => dismissed.current.add(o.id));
        setFresh([]);
      }} />
    </View>
  );
}

const orderNo = id => '#' + id.slice(0, 8).toUpperCase();

// पते में जुड़ी नक्शे की लिंक को बटन बनाकर दिखाता है
function Address({ value }) {
  const [text, link] = (value || '').split('\n📍 ');
  return (
    <View>
      <Text style={styles.muted}>{text}</Text>
      {!!link && link.startsWith('https://maps.google.com/?q=') && (
        <Button light title="📍 नक्शे पर लोकेशन खोलें" onPress={() => Linking.openURL(link)} />
      )}
    </View>
  );
}

const APP_LINK = 'https://github.com/ranjitkumae66ma-rgb/FoodExpress/releases/download/customer/zesto-food.apk';

const DELIVERY_LINK = 'https://github.com/ranjitkumae66ma-rgb/FoodExpress/releases/download/delivery/zesto-delivery.apk';

function share(text, link) {
  Share.share({ message: tr(text) + '\n' + link })
    .catch(e => Alert.alert('शेयर नहीं हो पाया', e.message));
}

const shareDelivery = () => share('ZESTO Delivery ऐप यहाँ से डाउनलोड करें:', DELIVERY_LINK);
const shareApp = () => DELIVERY_APP
  ? shareDelivery()
  : share('ZESTO से खाना मँगाएँ! ऐप यहाँ से डाउनलोड करें:', APP_LINK);

// मुख्य ऐप से डिलीवरी ऐप इंस्टॉल / शेयर करना
function GetDeliveryApp() {
  return (
    <View>
      <Button title="📥 डिलीवरी ऐप इंस्टॉल करें"
        onPress={() => Linking.openURL(DELIVERY_LINK).catch(e => Alert.alert('पेज नहीं खुला', e.message))} />
      <Button light title="📤 डिलीवरी ऐप शेयर करें" onPress={shareDelivery} />
    </View>
  );
}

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

// खुली हुई स्क्रीन की हर सूची यहाँ अपना load जोड़ती है; स्क्रीन नीचे खींचने पर सब ताज़ा होती हैं
const refreshers = new Set();
function useRefresh(load) {
  useEffect(() => {
    refreshers.add(load);
    return () => { refreshers.delete(load); };
  }, [load]);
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

function Login({ panel }) {
  const [byEmail, setByEmail] = useState(false);
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const reset = () => { setSent(false); setOtp(''); setMessage(''); };

  const submit = async () => {
    const address = email.trim().toLowerCase();
    if (byEmail && !/^\S+@\S+\.\S+$/.test(address)) return setMessage('सही ईमेल डालें।');
    if (!byEmail && !/^[6-9]\d{9}$/.test(phone)) return setMessage('सही 10 अंकों का मोबाइल नंबर डालें।');
    if (signup && !byEmail && !name.trim()) return setMessage('अपना नाम लिखें।');
    if (sent && otp.length < 6) return setMessage('OTP पूरा डालें।');
    setBusy(true);
    setMessage('');
    const who = byEmail ? { email: address } : { phone: '+91' + phone };
    // ईमेल से नया खाता नहीं बनता; यह सिर्फ़ पहले से मौजूद खाते (मालिक) के लिए है
    const { error } = sent
      ? await supabase.auth.verifyOtp({ ...who, token: otp, type: byEmail ? 'email' : 'sms' })
      : await supabase.auth.signInWithOtp(byEmail
        ? { ...who, options: { shouldCreateUser: false } }
        : signup ? { ...who, options: { data: { full_name: name.trim().slice(0, 80) } } } : who);
    setBusy(false);
    if (error) setMessage('लॉगिन नहीं हो पाया: ' + error.message);
    else if (!sent) setSent(true);
  };

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.title}>{byEmail ? 'मालिक का ईमेल लॉगिन' : signup ? 'नया अकाउंट बनाएँ' : 'मोबाइल लॉगिन'}</Text>
        {!byEmail && (
          <View style={styles.row}>
            <Button light={signup} title="लॉगिन" onPress={() => { setSignup(false); reset(); }} />
            <Button light={!signup} title="अकाउंट बनाएँ" onPress={() => { setSignup(true); reset(); }} />
          </View>
        )}
        {signup && !byEmail && (
          <Field placeholder="आपका नाम" maxLength={80} value={name} onChangeText={setName} />
        )}
        {byEmail ? (
          <TextInput style={styles.input} placeholderTextColor="#999" placeholder="ईमेल आईडी"
            keyboardType="email-address" autoCapitalize="none" value={email}
            onChangeText={v => { setEmail(v); reset(); }} />
        ) : (
          <Field placeholder="10 अंकों का मोबाइल नंबर" keyboardType="phone-pad" maxLength={10}
            value={phone} onChangeText={v => { setPhone(v); reset(); }} />
        )}
        {sent && (
          <Field placeholder="OTP दर्ज करें" keyboardType="number-pad" maxLength={10}
            value={otp} onChangeText={setOtp} />
        )}
        <Button disabled={busy} onPress={submit}
          title={busy ? 'रुकिए…' : sent ? 'OTP सत्यापित करें' : 'OTP भेजें'} />
        {!!message && <Text style={styles.muted}>{message}</Text>}
        {panel === 'owner' && (
          <Button light title={byEmail ? 'मोबाइल से लॉगिन करें' : 'मालिक: ईमेल से लॉगिन'}
            onPress={() => { setByEmail(!byEmail); setSignup(false); reset(); }} />
        )}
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
  useRefresh(load);
  useEffect(() => { load(); }, [load]);
  return [items, load];
}

// ग्राहक को मेन्यू के ऊपर रेस्टोरेंट के विज्ञापन; हर 4 सेकंड में अगला
function AdBanner({ active }) {
  const [ads, setAds] = useState([]);
  const [index, setIndex] = useState(0);

  const load = useCallback(async () => {
    const { data } = await supabase.from('ads').select('id, title, body, image_url').eq('is_active', true)
      .order('created_at', { ascending: false }).limit(10);
    if (data) setAds(data);
  }, []);
  useRefresh(load);
  useEffect(() => { if (active) load(); }, [active, load]);

  useEffect(() => {
    if (ads.length < 2) return;
    const timer = setInterval(() => setIndex(i => i + 1), 4000);
    return () => clearInterval(timer);
  }, [ads.length]);

  if (!ads.length) return null;
  const ad = ads[index % ads.length];
  return (
    <TouchableOpacity style={styles.banner} activeOpacity={0.9} onPress={() => setIndex(i => i + 1)}>
      {!!ad.image_url && <Image source={{ uri: imageUri(ad.image_url) }} style={styles.bannerImage} />}
      <View style={styles.bannerText}>
        <Text style={styles.bannerTitle}>{ad.title}</Text>
        {!!ad.body && <Text style={styles.bannerBody}>{ad.body}</Text>}
        {ads.length > 1 && (
          <Text style={styles.dots}>{ads.map((a, i) => (i === index % ads.length ? '●' : '○')).join(' ')}</Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

const EMPTY_AD = { id: null, title: '', body: '', image_url: null, is_active: true };

function Ads() {
  const [ads, setAds] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [form, setForm] = useState(EMPTY_AD);
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(old => ({ ...old, [key]: value }));

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ads')
      .select('id, restaurant_id, title, body, image_url, is_active').order('created_at', { ascending: false });
    if (error) Alert.alert('विज्ञापन नहीं खुले', error.message);
    setAds(data || []);
  }, []);
  useRefresh(load);

  useEffect(() => {
    load();
    supabase.from('restaurants').select('id, name').order('created_at')
      .then(({ data }) => setRestaurants(data || []));
  }, [load]);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.6
    });
    if (!result.canceled) setPhoto(result.assets[0]);
  };

  const reset = () => { setForm(EMPTY_AD); setPhoto(null); };

  const save = async () => {
    const restaurantId = form.restaurant_id || restaurants[0]?.id;
    if (!form.title.trim()) return Alert.alert('विज्ञापन का शीर्षक लिखें');
    if (!restaurantId) return Alert.alert('कोई रेस्टोरेंट नहीं मिला');
    setBusy(true);
    try {
      let imageUrl = form.image_url;
      if (photo) {
        const type = photo.mimeType || 'image/jpeg';
        const path = restaurantId + '/ad-' + Date.now() + '.' + (type.split('/')[1] || 'jpg');
        const body = await (await fetch(photo.uri)).arrayBuffer();
        const upload = await supabase.storage.from('menu-images').upload(path, body, { contentType: type });
        if (upload.error) throw upload.error;
        imageUrl = supabase.storage.from('menu-images').getPublicUrl(path).data.publicUrl;
      }
      const row = {
        restaurant_id: restaurantId, title: form.title.trim(), body: (form.body || '').trim() || null,
        image_url: imageUrl, is_active: form.is_active
      };
      const { error } = form.id
        ? await supabase.from('ads').update(row).eq('id', form.id).select().single()
        : await supabase.from('ads').insert(row).select().single();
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

  const remove = () => RNAlert.alert(tr('विज्ञापन हटाएँ?'), form.title, [
    { text: tr('नहीं') },
    { text: tr('हटाएँ'), style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('ads').delete().eq('id', form.id);
      if (error) return Alert.alert('नहीं हो पाया', error.message);
      reset();
      load();
    } }
  ]);

  const preview = photo?.uri || imageUri(form.image_url);

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.title}>{form.id ? 'विज्ञापन बदलें' : 'नया विज्ञापन'}</Text>
        {!!preview && <Image source={{ uri: preview }} style={styles.photo} />}
        <Button light title="फ़ोटो चुनें" onPress={pick} />
        <Field placeholder="शीर्षक (जैसे: आज 20% छूट)" maxLength={80} value={form.title} onChangeText={v => set('title', v)} />
        <Field placeholder="विवरण (ज़रूरी नहीं)" multiline maxLength={200} value={form.body || ''} onChangeText={v => set('body', v)} />
        <Button light title={form.is_active ? 'ग्राहकों को दिख रहा है ✓' : 'छिपा हुआ ✕'}
          onPress={() => set('is_active', !form.is_active)} />
        <Button disabled={busy} title={busy ? 'रुकिए…' : 'सेव करें'} onPress={save} />
        {!!form.id && <Button light title="विज्ञापन हटाएँ" onPress={remove} />}
        {!!form.id && <Button light title="बदलाव छोड़ें" onPress={reset} />}
      </View>
      {ads.map(ad => (
        <TouchableOpacity key={ad.id} style={styles.card} onPress={() => { setForm(ad); setPhoto(null); }}>
          <Text style={styles.title}>📢 {ad.title}</Text>
          {!ad.is_active && <Text style={styles.muted}>छिपा हुआ ✕</Text>}
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Shop({ onOrdered, active }) {
  const [items, load] = useMenu(false);
  const [cart, setCart] = useState({});
  const [address, setAddress] = useState('');
  const [payment, setPayment] = useState('cash');
  const [spot, setSpot] = useState('');
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => { if (active) load(); }, [active, load]);
  const shown = (items || []).filter(i => i.name.toLowerCase().includes(search.trim().toLowerCase()));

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

  const locate = async () => {
    setLocating(true);
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return Alert.alert('लोकेशन की अनुमति दें');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setSpot('https://maps.google.com/?q=' + coords.latitude.toFixed(6) + ',' + coords.longitude.toFixed(6));
    } catch (e) {
      Alert.alert('लोकेशन नहीं मिली', 'फ़ोन का GPS चालू करके दोबारा दबाएँ।');
    } finally {
      setLocating(false);
    }
  };

  const order = async () => {
    if (!address.trim()) return Alert.alert('डिलीवरी का पता लिखें');
    setBusy(true);
    const { error } = await supabase.rpc('place_order', {
      p_restaurant: chosen[0].restaurant_id,
      p_items: chosen.map(i => ({ menu_item_id: i.id, quantity: cart[i.id] })),
      p_address: spot ? address.trim() + '\n📍 ' + spot : address,
      p_payment_method: payment
    });
    setBusy(false);
    if (error) return Alert.alert('ऑर्डर नहीं हुआ', error.message);
    setCart({});
    setSpot('');
    if (payment === 'upi') Alert.alert('ऑर्डर हो गया', 'नीचे अपना UPI ऐप चुनकर भुगतान करें।');
    else Alert.alert('ऑर्डर हो गया', 'स्थिति "मेरे ऑर्डर" में देखें।');
    onOrdered();
  };

  return (
    <View>
      {items === null && <Text style={styles.info}>लोड हो रहा है…</Text>}
      {items?.length === 0 && <Text style={styles.info}>अभी मेन्यू में कोई आइटम नहीं है।</Text>}
      <AdBanner active={active} />
      {items?.length > 0 && <Field placeholder="🔍 खाना खोजें" value={search} onChangeText={setSearch} />}
      {shown.map(item => (
        <View key={item.id} style={[styles.card, { marginTop: 12, marginBottom: 0 }]}>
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
          <Button light disabled={locating} onPress={locate}
            title={locating ? 'लोकेशन ढूँढ रहे हैं…' : spot ? '📍 लोकेशन जुड़ गई ✓' : '📍 मेरी लोकेशन जोड़ें'} />
          <View style={styles.row}>
            <Button light={payment !== 'cash'} title="Cash" onPress={() => setPayment('cash')} />
            <Button light={payment !== 'upi'} title="UPI (Online)" onPress={() => setPayment('upi')} />
          </View>
          <Button disabled={busy} title={busy ? 'रुकिए…' : 'ऑर्डर करें'} onPress={order} />
        </View>
      )}
    </View>
  );
}

function Orders({ userId, manage, owner }) {
  const [orders, setOrders] = useState(null);
  const [pay, setPay] = useState({});

  const load = useCallback(async quiet => {
    let query = supabase.from('orders')
      .select('id, status, total_amount, payment_method, payment_status, delivery_address, created_at, order_items(id, item_name, quantity), delivery_assignments(commission)')
      .order('created_at', { ascending: false })
      .limit(50);
    if (!manage) query = query.eq('customer_id', userId);
    const { data, error } = await query;
    // अपने-आप ताज़ा करते समय नेटवर्क की गड़बड़ी पर पुरानी सूची रहने दें
    if (error && quiet === true) return;
    if (error) Alert.alert('ऑर्डर नहीं खुले', error.message);
    const list = data || [];
    if (!manage) {
      await Promise.all(list.filter(o => !['delivered', 'cancelled'].includes(o.status)).map(async o => {
        o.code = (await supabase.rpc('get_delivery_otp', { p_order: o.id })).data;
      }));
    }
    if (manage) {
      await Promise.all(list.filter(o => !['delivered', 'cancelled'].includes(o.status)).map(async o => {
        o.contact = (await supabase.rpc('order_contact', { p_order: o.id })).data?.[0];
      }));
    }
    setOrders(list);
  }, [userId, manage]);
  useRefresh(load);
  useEffect(() => {
    load();
    // नया ऑर्डर और बदली हुई स्थिति बिना बटन दबाए दिखे
    const timer = setInterval(() => load(true), 10000);
    return () => clearInterval(timer);
  }, [load]);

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
          <Text style={styles.title}>ऑर्डर {orderNo(o.id)}</Text>
          <Text style={styles.price}>₹{o.total_amount} · {STATUS[o.status] || o.status}</Text>
          {!!o.contact && <Text style={styles.muted}>ग्राहक: {o.contact.full_name} {o.contact.phone}</Text>}
          {o.order_items.map(i => <Text key={i.id} style={styles.muted}>{i.item_name} × {i.quantity}</Text>)}
          <Address value={o.delivery_address} />
          <Text style={styles.muted}>{o.payment_method.toUpperCase()} · {new Date(o.created_at).toLocaleString('en-IN')}</Text>
          {owner && [].concat(o.delivery_assignments || []).map((a, n) => (
            <View key={n}>
              <Text style={styles.muted}>डिलीवरी बॉय की कमाई: ₹{a.commission || 0}</Text>
              <Field placeholder="नई कमाई (₹)" keyboardType="decimal-pad" value={pay[o.id] || ''}
                onChangeText={v => setPay(old => ({ ...old, [o.id]: v }))} />
              <Button light title="कमाई सेव करें" onPress={() => {
                if (pay[o.id]) run('set_delivery_commission', { p_order: o.id, p_amount: Number(pay[o.id]) });
              }} />
            </View>
          ))}
          {!manage && o.payment_method === 'upi' && o.payment_status !== 'paid' && o.status !== 'cancelled' && (
            <UpiButtons amount={o.total_amount} note={'ZESTO ' + orderNo(o.id).slice(1)} />
          )}
          {manage && o.payment_method === 'upi' && (
            <Text style={styles.price}>UPI: पैसा आया या नहीं, BharatPe में जाँचें</Text>
          )}
          {!!o.code && <Text style={styles.price}>डिलीवरी OTP: {o.code}</Text>}
          {manage && NEXT[o.status] && (
            <Button title={NEXT_LABEL[o.status]}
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

const PANELS = [
  { id: 'customer', title: 'Customer', hindi: 'ग्राहक', icon: '🛍️' },
  { id: 'owner', title: 'Owner / Admin', hindi: 'मालिक', icon: '🏪' },
  { id: 'staff', title: 'Staff', hindi: 'स्टाफ', icon: '👨‍🍳' }
];

function Tabs({ tabs, tab, setTab }) {
  return (
    <View style={styles.row}>
      {tabs.map(([id, label]) => (
        <Button key={id} light={tab !== id} title={label} onPress={() => setTab(id)} />
      ))}
    </View>
  );
}

function CustomerPanel({ userId }) {
  const [tab, setTab] = useState('menu');
  return (
    <View>
      <Tabs tabs={[['menu', 'मेन्यू'], ['orders', 'मेरे ऑर्डर']]} tab={tab} setTab={setTab} />
      <View style={tab === 'menu' ? { marginTop: 12 } : { display: 'none' }}>
        <Shop active={tab === 'menu'} onOrdered={() => setTab('orders')} />
      </View>
      {tab === 'orders' && <Orders userId={userId} />}
    </View>
  );
}

function Team() {
  const [phone, setPhone] = useState('');
  const [restaurants, setRestaurants] = useState([]);
  const [members, setMembers] = useState([]);

  const load = useCallback(async () => {
    const people = await supabase.from('profiles').select('id, phone, role').in('role', ['staff', 'delivery']);
    const invites = await supabase.from('role_invites').select('phone10, role');
    if (people.error) return Alert.alert('टीम नहीं खुली', people.error.message);
    setMembers([
      ...people.data,
      ...(invites.data || []).map(i => ({ id: null, phone: i.phone10, role: i.role }))
    ]);
  }, []);
  useRefresh(load);

  useEffect(() => {
    load();
    supabase.from('restaurants').select('id').order('created_at')
      .then(({ data }) => setRestaurants(data || []));
  }, [load]);

  const setRole = async role => {
    if (!/^[6-9]\d{9}$/.test(phone)) return Alert.alert('सही 10 अंकों का नंबर डालें');
    const { error } = await supabase.rpc('set_user_role', {
      p_phone: phone, p_role: role,
      p_restaurant: role === 'staff' ? restaurants[0]?.id : null
    });
    if (error?.message === 'User must log in once first') {
      return Alert.alert('नहीं हो पाया', 'वह व्यक्ति पहले एक बार ऐप में लॉगिन करे।');
    }
    Alert.alert(error ? 'नहीं हो पाया' : 'रोल बदल गया', error?.message);
    load();
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>स्टाफ / डिलीवरी बॉय जोड़ें</Text>
      <Field placeholder="उसका मोबाइल नंबर" keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={setPhone} />
      <Button title="स्टाफ बनाएँ" onPress={() => setRole('staff')} />
      <Button title="डिलीवरी बॉय बनाएँ" onPress={() => setRole('delivery')} />
      <Button light title="वापस ग्राहक बनाएँ" onPress={() => setRole('customer')} />
      {members.map(m => (
        <Text key={m.id || m.phone} style={styles.muted}>
          {m.role === 'staff' ? '👨‍🍳' : '🛵'} {m.phone} · {m.id ? 'ID ' + orderNo(m.id) : 'लॉगिन बाकी'}
        </Text>
      ))}
    </View>
  );
}

// ऑर्डर के हिसाब से पूरा कारोबार। स्टाफ को डेटाबेस के नियम से सिर्फ़ अपने रेस्टोरेंट के ऑर्डर मिलते हैं।
function Wallet({ owner }) {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const all = [];
    // 1000-1000 करके सारे ऑर्डर, ताकि कुल रकम अधूरी न रहे
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('orders')
        .select('total_amount, payment_method, status, created_at, delivery_assignments(commission)')
        .neq('status', 'cancelled').order('created_at').range(from, from + 999);
      if (error) return Alert.alert('हिसाब नहीं खुला', error.message);
      all.push(...data);
      if (data.length < 1000) break;
    }
    setRows(all);
  }, []);
  useRefresh(load);
  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  if (!rows) return <Text style={styles.info}>लोड हो रहा है…</Text>;
  const sum = list => list.reduce((total, o) => total + Number(o.total_amount), 0);
  const done = rows.filter(o => o.status === 'delivered');
  const running = rows.filter(o => o.status !== 'delivered');
  const today = done.filter(o => new Date(o.created_at).toDateString() === new Date().toDateString());
  const paidOut = done.reduce((total, o) => total +
    [].concat(o.delivery_assignments || []).reduce((n, a) => n + Number(a.commission || 0), 0), 0);

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.muted}>💰 कुल कारोबार (डिलीवर ऑर्डर: {done.length})</Text>
        <Text style={styles.total}>₹{sum(done)}</Text>
        <Text style={styles.price}>आज की बिक्री: ₹{sum(today)}</Text>
        <Text style={styles.price}>Cash: ₹{sum(done.filter(o => o.payment_method === 'cash'))}</Text>
        <Text style={styles.price}>UPI: ₹{sum(done.filter(o => o.payment_method === 'upi'))}</Text>
        <Text style={styles.price}>चालू ऑर्डर ({running.length}): ₹{sum(running)}</Text>
        {owner && <Text style={styles.price}>डिलीवरी बॉय की कमाई: ₹{paidOut}</Text>}
        {owner && <Text style={styles.price}>बाकी: ₹{sum(done) - paidOut}</Text>}
        <Text style={styles.muted}>यह रकम ऑर्डर के हिसाब से है, बैंक से जाँची हुई नहीं। UPI का पैसा BharatPe में ज़रूर मिलाएँ।</Text>
      </View>
    </View>
  );
}

function StaffPanel({ userId }) {
  const [tab, setTab] = useState('orders');
  return (
    <View>
      <Tabs tabs={[['orders', 'सभी ऑर्डर'], ['wallet', 'वॉलेट']]} tab={tab} setTab={setTab} />
      <View style={{ marginTop: 12 }}>
        {tab === 'orders' ? <Orders userId={userId} manage /> : <Wallet />}
      </View>
    </View>
  );
}

function Payouts() {
  const [partners, setPartners] = useState(null);
  const load = useCallback(async () => {
    const results = await Promise.all([
      supabase.from('profiles').select('id, full_name, phone').eq('role', 'delivery'),
      supabase.from('delivery_assignments').select('delivery_partner_id, commission').eq('status', 'delivered'),
      supabase.from('withdrawal_requests').select('id, partner_id, amount, status').order('created_at'),
      supabase.from('delivery_bank_details').select('partner_id, account_holder, account_number, ifsc')
    ]);
    const failed = results.find(r => r.error);
    if (failed) return Alert.alert('हिसाब नहीं खुला', failed.error.message);
    const [people, work, requests, banks] = results.map(r => r.data);
    setPartners(people.map(p => ({
      ...p,
      earned: work.filter(w => w.delivery_partner_id === p.id).reduce((n, w) => n + Number(w.commission || 0), 0),
      paid: requests.filter(r => r.partner_id === p.id && r.status === 'paid').reduce((n, r) => n + Number(r.amount), 0),
      pending: requests.filter(r => r.partner_id === p.id && r.status === 'pending'),
      bank: banks.find(b => b.partner_id === p.id)
    })));
  }, []);
  useRefresh(load);
  useEffect(() => { load(); }, [load]);

  const resolve = (request, paid) => Alert.alert(
    paid ? '₹' + request.amount + ' भेज दिए?' : 'अस्वीकार करें?',
    paid ? 'पहले अपने बैंक या UPI से पैसा भेजें, फिर पक्का करें।' : '',
    [{ text: 'नहीं' }, { text: 'हाँ', onPress: async () => {
      const { error } = await supabase.rpc('resolve_withdrawal', { p_id: request.id, p_paid: paid });
      if (error) Alert.alert('नहीं हो पाया', error.message);
      load();
    } }]
  );

  return (
    <View>
      {partners?.length === 0 && <Text style={styles.info}>अभी कोई डिलीवरी बॉय नहीं है।</Text>}
      {partners?.map(p => (
        <View key={p.id} style={styles.card}>
          <Text style={styles.title}>ID {orderNo(p.id)} · {p.full_name || p.phone}</Text>
          <Text style={styles.muted}>{p.phone}</Text>
          <Text style={styles.price}>कमीशन ₹{p.earned} · दिया ₹{p.paid}</Text>
          {!!p.bank && <Text style={styles.muted} selectable>{p.bank.account_holder} · {p.bank.account_number} · {p.bank.ifsc}</Text>}
          {p.pending.map(r => (
            <View key={r.id}>
              <Text style={styles.price}>विड्रॉल माँगा: ₹{r.amount}</Text>
              <Button title="भुगतान कर दिया" onPress={() => resolve(r, true)} />
              <Button light title="अस्वीकार" onPress={() => resolve(r, false)} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function OwnerPanel({ userId }) {
  const [tab, setTab] = useState('menu');
  return (
    <View>
      <Tabs tabs={[['menu', 'मेन्यू एडिट'], ['orders', 'सभी ऑर्डर'], ['ads', '📢 विज्ञापन'], ['wallet', 'वॉलेट'], ['payouts', 'कमीशन'], ['team', 'टीम']]} tab={tab} setTab={setTab} />
      <View style={{ marginTop: 12 }}>
        {tab === 'menu' && <Admin />}
        {tab === 'orders' && <Orders userId={userId} manage owner />}
        {tab === 'ads' && <Ads />}
        {tab === 'wallet' && <Wallet owner />}
        {tab === 'payouts' && <Payouts />}
        {tab === 'team' && <><Team /><GetDeliveryApp /></>}
      </View>
    </View>
  );
}

const WITHDRAW = { pending: 'इंतज़ार में', paid: 'भुगतान हो गया', rejected: 'अस्वीकार' };

function DeliveryPanel({ userId }) {
  const [requests, setRequests] = useState([]);
  const [amount, setAmount] = useState('');
  const [open, setOpen] = useState([]);
  const [mine, setMine] = useState([]);
  const [codes, setCodes] = useState({});
  const [bank, setBank] = useState({ account_holder: '', account_number: '', ifsc: '' });

  const load = useCallback(async quiet => {
    const available = await supabase.rpc('available_orders');
    const assigned = await supabase.from('delivery_assignments')
      .select('order_id, commission, orders(status, total_amount, payment_method, delivery_address)')
      .eq('delivery_partner_id', userId);
    const error = available.error || assigned.error;
    // अपने-आप ताज़ा करते समय नेटवर्क की गड़बड़ी पर पुरानी सूची रहने दें
    if (error && quiet === true) return;
    if (error) Alert.alert('ऑर्डर नहीं खुले', error.message);
    const list = assigned.data || [];
    await Promise.all(list.filter(a => !['delivered', 'cancelled'].includes(a.orders.status)).map(async a => {
      a.contact = (await supabase.rpc('order_contact', { p_order: a.order_id })).data?.[0];
    }));
    const history = await supabase.from('withdrawal_requests')
      .select('id, amount, status, created_at').eq('partner_id', userId).order('created_at', { ascending: false });
    setRequests(history.data || []);
    setOpen(available.data || []);
    setMine(list);
  }, [userId]);
  useRefresh(load);

  useEffect(() => {
    load();
    supabase.from('delivery_bank_details').select('account_holder, account_number, ifsc')
      .eq('partner_id', userId).maybeSingle()
      .then(({ data }) => data && setBank(data));
  }, [load, userId]);

  useEffect(() => {
    if (!DELIVERY_APP) return;
    const timer = setInterval(() => load(true), 10000);
    return () => clearInterval(timer);
  }, [load]);

  const run = async (name, args) => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) Alert.alert('नहीं हो पाया', error.message);
    else if (data === false) Alert.alert('OTP गलत है');
    load();
  };

  const saveBank = async () => {
    const { error } = await supabase.from('delivery_bank_details')
      .upsert({ partner_id: userId, ...bank, ifsc: bank.ifsc.toUpperCase() });
    Alert.alert(error ? 'सेव नहीं हुआ' : 'सेव हो गया', error?.message);
  };

  const active = mine.filter(a => !['delivered', 'cancelled'].includes(a.orders.status));
  const earned = mine.filter(a => a.orders.status === 'delivered')
    .reduce((sum, a) => sum + Number(a.commission || 0), 0);

  const balance = earned - requests.filter(r => r.status !== 'rejected')
    .reduce((sum, r) => sum + Number(r.amount), 0);

  const withdraw = async () => {
    const { error } = await supabase.rpc('request_withdrawal', { p_amount: Number(amount) });
    if (error) return Alert.alert('विड्रॉल नहीं हुआ', error.message);
    setAmount('');
    Alert.alert('रिक्वेस्ट भेज दी', 'मालिक भुगतान करके पक्का करेंगे।');
    load();
  };

  return (
    <View>
      {active.length >= 3 && (
        <View style={styles.card}>
          <Text style={styles.price}>⚠️ आपके 3 ऑर्डर अधूरे हैं। नया ऑर्डर लेने से पहले इनमें से एक ग्राहक के OTP से पूरा करें।</Text>
        </View>
      )}
      <View style={styles.card}>
        <Text style={styles.muted}>आपकी ID: {orderNo(userId)}</Text>
        <Text style={styles.total}>₹{balance}</Text>
        <Text style={styles.muted}>निकाल सकते हैं · कुल कमाई ₹{earned}</Text>
        <Field placeholder="कितना निकालना है (₹)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
        <Button title="विड्रॉल करें" onPress={withdraw} />
        {requests.map(r => (
          <Text key={r.id} style={styles.muted}>₹{r.amount} · {WITHDRAW[r.status]}</Text>
        ))}
        {mine.filter(a => a.orders.status === 'delivered').map(a => (
          <Text key={a.order_id} style={styles.muted}>ऑर्डर {orderNo(a.order_id)}: कमीशन ₹{a.commission || 0}</Text>
        ))}
      </View>
      {active.map(a => (
        <View key={a.order_id} style={styles.card}>
          <Text style={styles.title}>ऑर्डर {orderNo(a.order_id)}</Text>
          <Text style={styles.price}>₹{a.orders.total_amount} · {STATUS[a.orders.status]}</Text>
          <Address value={a.orders.delivery_address} />
          <Text style={styles.muted}>{a.contact?.full_name} {a.contact?.phone}</Text>
          <Text style={styles.muted}>
            {a.orders.payment_method === 'upi' ? 'UPI: सामान देने से पहले मालिक से भुगतान पक्का करें' : 'Cash: ₹' + a.orders.total_amount + ' लें'}
          </Text>
          {a.orders.status === 'ready' && (
            <Button title="ऑर्डर उठा लिया" onPress={() => run('pick_up_order', { p_order: a.order_id })} />
          )}
          {a.orders.status === 'out_for_delivery' && (
            <>
              <Field placeholder="ग्राहक का 4 अंकों का OTP" keyboardType="number-pad" maxLength={4}
                value={codes[a.order_id] || ''} onChangeText={v => setCodes(old => ({ ...old, [a.order_id]: v }))} />
              <Button title="डिलीवरी पूरी करें"
                onPress={() => run('complete_delivery', { p_order: a.order_id, p_otp: codes[a.order_id] || '' })} />
            </>
          )}
        </View>
      ))}
      <Text style={styles.info}>{open.length ? 'नए ऑर्डर' : 'अभी कोई नया ऑर्डर नहीं है।'}</Text>
      {open.map(o => (
        <View key={o.order_id} style={styles.card}>
          <Text style={styles.title}>ऑर्डर {orderNo(o.order_id)} · ₹{o.total_amount}</Text>
          <Text style={styles.muted}>{o.restaurant_name}</Text>
          {active.length < 3 && (
            <Button title="स्वीकार करें" onPress={() => run('accept_delivery', { p_order: o.order_id })} />
          )}
        </View>
      ))}
      <View style={styles.card}>
        <Text style={styles.title}>बैंक जानकारी</Text>
        <Field placeholder="खाताधारक का नाम" value={bank.account_holder} onChangeText={v => setBank({ ...bank, account_holder: v })} />
        <Field placeholder="खाता नंबर" keyboardType="number-pad" value={bank.account_number} onChangeText={v => setBank({ ...bank, account_number: v })} />
        <Field placeholder="IFSC" autoCapitalize="characters" value={bank.ifsc} onChangeText={v => setBank({ ...bank, ifsc: v })} />
        <Button title="सेव करें" onPress={saveBank} />
      </View>
    </View>
  );
}

function AppHeader() {
  return (
    <View>
      <AnimatedLogo />
      {DELIVERY_APP && <Text style={styles.info}>🛵 {'डिलीवरी पार्टनर'}</Text>}
    </View>
  );
}

function PanelList({ onPick }) {
  return (
    <View>
      <Text style={styles.info}>अपना पैनल चुनें</Text>
      {/* ग्राहक का अलग ऐप (ZESTO Food) है */}
      {PANELS.filter(p => p.id !== 'customer').map(p => (
        <TouchableOpacity key={p.id} style={styles.card} onPress={() => onPick(p.id)}>
          <Text style={styles.title}>{p.icon}  {p.title}</Text>
          <Text style={styles.muted}>{p.hindi}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ऐप बंद हो तब भी नए ऑर्डर की सूचना आए (मालिक, स्टाफ, डिलीवरी), इसके लिए इस फ़ोन का टोकन सहेजें
let pushToken = null;
async function registerPush() {
  try {
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'New orders', importance: Notifications.AndroidImportance.MAX,
      sound: 'ringtone.wav', vibrationPattern: [0, 700, 400, 700]
    });
    const { granted } = await Notifications.requestPermissionsAsync();
    if (!granted) return Alert.alert('सूचना की अनुमति दें', 'वरना ऐप बंद होने पर नए ऑर्डर का पता नहीं चलेगा।');
    const { data } = await Notifications.getDevicePushTokenAsync();
    const { error } = await supabase.rpc('save_push_token', { p_token: data });
    if (!error) pushToken = data;
  } catch (e) {
    console.log('push setup failed', e.message);
  }
}

async function logout() {
  if (pushToken) await supabase.rpc('drop_push_token', { p_token: pushToken });
  supabase.auth.signOut();
}

function DeliveryHome({ userId, role }) {
  return (
    <View>
      {role === 'delivery' ? <><OrderAlarm delivery /><DeliveryPanel userId={userId} /></> : (
        <View style={styles.card}>
          <Text style={styles.title}>यह ऐप सिर्फ़ डिलीवरी पार्टनर के लिए है।</Text>
          <Text style={styles.muted}>मालिक से अपना नंबर जुड़वाएँ, या दूसरे नंबर से लॉगिन करें।</Text>
        </View>
      )}
      <Button light title="लॉगआउट" onPress={logout} />
    </View>
  );
}

function Home({ userId, panel, setPanel }) {
  const [role, setRole] = useState(null);

  useEffect(() => {
    supabase.from('profiles').select('role').eq('id', userId).single()
      .then(({ data, error }) => {
        if (error) Alert.alert('प्रोफ़ाइल नहीं खुली', error.message);
        setRole(data?.role || 'customer');
      });
  }, [userId]);

  useEffect(() => {
    // डिलीवरी ऐप में पार्टनर के, और मुख्य ऐप में मालिक व स्टाफ के फ़ोन पर सूचना
    if (DELIVERY_APP ? role === 'delivery' : !CUSTOMER_APP && (role === 'owner' || role === 'staff')) registerPush();
  }, [role, userId]);

  if (!role) return <Text style={styles.info}>लोड हो रहा है…</Text>;

  if (DELIVERY_APP) {
    return (
      <View>
        <AppHeader />
        <DeliveryHome userId={userId} role={role} />
      </View>
    );
  }

  if (CUSTOMER_APP) {
    return (
      <View>
        <AnimatedLogo />
        <CustomerPanel userId={userId} />
        <Button light title="लॉगआउट" onPress={logout} />
      </View>
    );
  }

  // डेटाबेस के नियम ही तय करते हैं कि कौन क्या कर सकता है
  const current = PANELS.find(p => p.id === panel);
  const allowed = role === 'owner' || panel === role || panel === 'customer';

  return (
    <View>
      <AnimatedLogo />
      {(role === 'owner' || role === 'staff') && <OrderAlarm />}
      {!current ? (
        <>
          <PanelList onPick={setPanel} />
          <Button light title="लॉगआउट" onPress={logout} />
        </>
      ) : (
        <>
          <Button light title="‹ सभी पैनल" onPress={() => setPanel(null)} />
          <Text style={styles.info}>{current.icon} {current.title} पैनल</Text>
          {!allowed && (
            <View style={styles.card}>
              <Text style={styles.title}>यह पैनल आपके नंबर के लिए नहीं है।</Text>
              <Text style={styles.muted}>मालिक से अपना नंबर जुड़वाएँ, या दूसरे नंबर से लॉगिन करें।</Text>
              <Button title="लॉगआउट" onPress={logout} />
            </View>
          )}
          {allowed && panel === 'customer' && <CustomerPanel userId={userId} />}
          {allowed && panel === 'owner' && <OwnerPanel userId={userId} />}
          {allowed && panel === 'staff' && <StaffPanel userId={userId} />}
        </>
      )}
    </View>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [language, setLanguage] = useState('hi');
  const [panel, setPanel] = useState(ONLY_PANEL);
  const [intro, setIntro] = useState('name');
  const [refreshing, setRefreshing] = useState(false);
  setLang(language);

  useEffect(() => {
    const picture = setTimeout(() => setIntro('picture'), 2200);
    const done = setTimeout(() => setIntro(null), 3700);
    return () => { clearTimeout(picture); clearTimeout(done); };
  }, []);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!panel || ONLY_PANEL) return false;
      setPanel(null);
      return true;
    });
    return () => back.remove();
  }, [panel]);

  useEffect(() => {
    AsyncStorage.getItem('language').then(value => value && setLanguage(value));
  }, []);

  const switchLanguage = () => {
    const next = language === 'hi' ? 'en' : 'hi';
    setLanguage(next);
    AsyncStorage.setItem('language', next);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([...refreshers].map(load => load()));
    } finally {
      setRefreshing(false);
    }
  };

  if (intro) {
    return (
      <View style={[styles.safe, { justifyContent: 'center' }]}>
        <StatusBar style="light" />
        {intro === 'name' ? (
          <>
            <AnimatedLogo />
            <Text style={styles.info}>{DELIVERY_APP ? 'डिलीवरी पार्टनर' : 'फ़ूड डिलीवरी'}</Text>
          </>
        ) : <Image source={require('./assets/background.jpg')} style={styles.splash} />}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" overScrollMode="always"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={['#7A1F2E']} />}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.language} onPress={shareApp}>
            <Text style={styles.languageText}>📤 शेयर करें</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.language} onPress={switchLanguage}>
            <Text style={styles.languageText}>{language === 'hi' ? 'English' : 'हिंदी'}</Text>
          </TouchableOpacity>
        </View>
        {session ? (
          <Home userId={session.user.id} panel={panel} setPanel={setPanel} />
        ) : (
          <>
            <AppHeader />
            {!panel ? <PanelList onPick={setPanel} /> : (
              <>
                {!ONLY_PANEL && <Button light title="‹ सभी पैनल" onPress={() => setPanel(null)} />}
                <Login panel={panel} />
              </>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#4A080C' },
  container: { flexGrow: 1, padding: 16, paddingTop: (RNStatusBar.currentHeight || 40) + 12, paddingBottom: 60 },
  splash: { width: '100%', height: '100%', resizeMode: 'contain' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  language: { borderWidth: 1, borderColor: '#F2C66D', borderRadius: 16, paddingVertical: 5, paddingHorizontal: 14 },
  languageText: { color: '#F2C66D', fontWeight: 'bold' },
  logoRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 8 },
  logo: {
    color: '#F2C66D', fontSize: 46, fontWeight: '900', fontStyle: 'italic', paddingHorizontal: 4,
    textShadowColor: '#000', textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 6
  },
  info: { color: '#FFF1D6', textAlign: 'center', marginVertical: 12 },
  card: {
    backgroundColor: '#FFFBF4', borderRadius: 22, padding: 18, marginBottom: 14,
    elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }
  },
  title: { color: '#5A1520', fontWeight: '800', fontSize: 19 },
  muted: { color: '#775B50', marginTop: 5 },
  price: { color: '#681C28', fontWeight: 'bold', fontSize: 18, marginTop: 8 },
  photo: { width: '100%', height: 190, borderRadius: 16, marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 },
  total: { color: '#681C28', fontWeight: '900', fontSize: 36, marginTop: 4 },
  qty: { color: '#681C28', fontSize: 18, fontWeight: 'bold', marginTop: 8 },
  input: { borderWidth: 1, borderColor: '#EAD7C3', borderRadius: 16, padding: 14, color: '#222', fontSize: 16, marginTop: 10, backgroundColor: '#fff' },
  button: { backgroundColor: '#7A1F2E', borderRadius: 28, paddingVertical: 13, paddingHorizontal: 20, alignItems: 'center', marginTop: 10, elevation: 3 },
  buttonLight: { backgroundColor: '#FFEBC2' },
  buttonText: { color: '#FFF8EC', fontWeight: 'bold', fontSize: 15 },
  banner: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#F2C66D', marginBottom: 4, elevation: 6 },
  bannerImage: { width: '100%', aspectRatio: 16 / 9 },
  bannerText: { padding: 14 },
  bannerTitle: { color: '#4A080C', fontWeight: '900', fontSize: 20 },
  bannerBody: { color: '#5A1520', marginTop: 4 },
  dots: { color: '#7A1F2E', textAlign: 'center', marginTop: 8 },
  buttonTextLight: { color: '#681C28' }
});
