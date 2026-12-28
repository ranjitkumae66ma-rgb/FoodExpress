import React, { useCallback, useState } from 'react';
import { Alert, Image, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import KitchenOrders from './KitchenOrders';
import { Body, Button, Card, Input, Status, Tabs, Title, money, confirm, showError, useBack, useLoad } from './ui';

export default function Owner({ profile }) {
  const { t } = useLang();
  const [tab, setTab] = useState('orders');
  const [picked, setPicked] = useState(null);
  useBack(tab !== 'orders', useCallback(() => setTab('orders'), []));
  const q = useLoad(() => supabase.from('restaurants').select('*').order('name'));
  const restaurant = q.data?.find(r => r.id === (picked || profile.restaurant_id)) || q.data?.[0];

  return (
    <View>
      <Tabs value={tab} onChange={setTab} items={[
        ['orders', t('ऑर्डर', 'Orders')],
        ['menu', t('मेनू', 'Menu')],
        ['shop', t('रेस्टोरेंट', 'Restaurant')],
        ['team', t('टीम', 'Team')],
        ['report', t('रिपोर्ट', 'Report')]
      ]} />
      {tab === 'orders' && <KitchenOrders isOwner />}
      {tab === 'report' && <Report />}
      {!['orders', 'report'].includes(tab) && (
        <>
          <Status {...q} />
          {q.data?.length > 1 && <Tabs value={restaurant.id} onChange={setPicked} items={q.data.map(r => [r.id, r.name])} />}
          {restaurant && tab === 'menu' && <MenuAdmin key={restaurant.id} restaurantId={restaurant.id} />}
          {restaurant && tab === 'shop' && <Shop key={restaurant.id} restaurant={restaurant} saved={q.reload} />}
          {tab === 'shop' && <NewRestaurant saved={q.reload} />}
          {restaurant && tab === 'team' && <Team key={restaurant.id} restaurantId={restaurant.id} />}
          {tab === 'team' && <PartnerBanks />}
        </>
      )}
    </View>
  );
}

const blank = { name: '', description: '', price: '', image_url: '', category_id: null };

function MenuAdmin({ restaurantId }) {
  const { t } = useLang();
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const q = useLoad(() => supabase.from('menu_items').select('*').eq('restaurant_id', restaurantId).order('name'), [restaurantId]);
  const categories = useLoad(() => supabase.from('categories').select('*').eq('restaurant_id', restaurantId).order('sort_order'), [restaurantId]);
  const field = key => ({ value: form[key], onChangeText: v => setForm(f => ({ ...f, [key]: v })) });
  const price = Number(form.price);
  const valid = form.name.trim() && form.price.trim() && Number.isFinite(price) && price >= 0;

  async function finish(request) {
    const { error } = await request;
    if (error) return showError(error);
    q.reload();
    return true;
  }
  async function pickPhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.6
      });
      if (result.canceled) return;
      setBusy(true);
      const { uri, mimeType = 'image/jpeg' } = result.assets[0];
      const extension = { 'image/png': 'png', 'image/webp': 'webp' }[mimeType] || 'jpg';
      const path = `${restaurantId}/${Date.now()}.${extension}`;
      const bytes = await (await fetch(uri)).arrayBuffer();
      const bucket = supabase.storage.from('menu-images');
      const { error } = await bucket.upload(path, bytes, { contentType: mimeType });
      if (error) throw error;
      const url = bucket.getPublicUrl(path).data.publicUrl;
      setForm(f => ({ ...f, image_url: url }));
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    const row = {
      restaurant_id: restaurantId, name: form.name.trim(), price,
      category_id: form.category_id,
      description: form.description.trim() || null, image_url: form.image_url.trim() || null
    };
    const table = supabase.from('menu_items');
    if (await finish(form.id ? table.update(row).eq('id', form.id) : table.insert(row))) setForm(blank);
    setBusy(false);
  }
  const remove = item => Alert.alert(item.name, t('इस item को हटाएँ?', 'Delete this item?'), [
    { text: t('नहीं', 'No') },
    { text: t('हटाएँ', 'Delete'), style: 'destructive', onPress: () => finish(supabase.from('menu_items').delete().eq('id', item.id)) }
  ]);

  return (
    <>
      <Categories restaurantId={restaurantId} categories={categories} />
      <Card>
        <Title>{form.id ? t('item बदलें', 'Edit item') : t('नया item', 'New item')}</Title>
        <Input placeholder={t('नाम', 'Name')} {...field('name')} />
        <Input placeholder={t('विवरण', 'Description')} {...field('description')} />
        <Input placeholder={t('कीमत ₹', 'Price ₹')} keyboardType="decimal-pad" {...field('price')} />
        {!!form.image_url && <Image source={{ uri: form.image_url }} style={{ width: '100%', height: 160, borderRadius: 10, marginTop: 8 }} />}
        <Button light title={t('Phone से फ़ोटो चुनें', 'Choose photo from phone')} disabled={busy} onPress={pickPhoto} />
        {!!categories.data?.length && <Body>{t('Category चुनें', 'Choose category')}</Body>}
        {categories.data?.map(x => (
          <Button key={x.id} light={form.category_id !== x.id} title={x.name}
            onPress={() => setForm(f => ({ ...f, category_id: f.category_id === x.id ? null : x.id }))} />
        ))}
        <Button title={t('सेव करें', 'Save')} disabled={busy || !valid} onPress={save} />
        {form.id && <Button light title={t('रद्द', 'Cancel')} onPress={() => setForm(blank)} />}
      </Card>
      <Status {...q} />
      {q.data?.map(item => (
        <Card key={item.id}>
          <Title>{item.name} · {money(item.price)}</Title>
          <Body>{item.is_available ? t('उपलब्ध', 'Available') : t('उपलब्ध नहीं', 'Unavailable')}</Body>
          <Button title={t('बदलें', 'Edit')} onPress={() => setForm({
            id: item.id, name: item.name, description: item.description || '',
            price: String(item.price), image_url: item.image_url || '', category_id: item.category_id
          })} />
          <Button light title={item.is_available ? t('बंद करें', 'Mark unavailable') : t('चालू करें', 'Mark available')}
            onPress={() => finish(supabase.from('menu_items').update({ is_available: !item.is_available }).eq('id', item.id))} />
          <Button light title={t('हटाएँ', 'Delete')} onPress={() => remove(item)} />
        </Card>
      ))}
    </>
  );
}

function Categories({ restaurantId, categories }) {
  const { t } = useLang();
  const [name, setName] = useState('');
  async function run(request) {
    const { error } = await request;
    if (error) return showError(error);
    setName('');
    categories.reload();
  }
  return (
    <Card>
      <Title>Categories</Title>
      {categories.data?.map(x => (
        <Button key={x.id} light title={`${x.name}  ✕`}
          onPress={() => confirm(t, t(`"${x.name}" हटाएँ?`, `Delete "${x.name}"?`),
            () => run(supabase.from('categories').delete().eq('id', x.id)))} />
      ))}
      <Input placeholder={t('नई category, जैसे नाश्ता', 'New category, e.g. Snacks')} value={name} onChangeText={setName} />
      <Button title={t('Category जोड़ें', 'Add category')} disabled={!name.trim()}
        onPress={() => run(supabase.from('categories').insert({
          restaurant_id: restaurantId, name: name.trim(), sort_order: categories.data?.length || 0
        }))} />
    </Card>
  );
}

function NewRestaurant({ saved }) {
  const { t } = useLang();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  async function add() {
    const { error } = await supabase.from('restaurants').insert({ name: name.trim(), address: address.trim(), city: 'Navsari' });
    if (error) return showError(error);
    setName('');
    setAddress('');
    saved();
  }
  return (
    <Card>
      <Title>{t('नया रेस्टोरेंट जोड़ें', 'Add another restaurant')}</Title>
      <Input placeholder={t('नाम', 'Name')} value={name} onChangeText={setName} />
      <Input placeholder={t('पता', 'Address')} value={address} onChangeText={setAddress} />
      <Button title={t('जोड़ें', 'Add')} disabled={!name.trim() || !address.trim()} onPress={add} />
    </Card>
  );
}

function Shop({ restaurant, saved }) {
  const { t } = useLang();
  const [name, setName] = useState(restaurant.name);
  const [address, setAddress] = useState(restaurant.address || '');
  async function update(values) {
    const { error } = await supabase.from('restaurants').update(values).eq('id', restaurant.id);
    if (error) return showError(error);
    saved();
    Alert.alert('ZESTO', t('सेव हो गया', 'Saved'));
  }
  return (
    <Card>
      <Input placeholder={t('रेस्टोरेंट का नाम', 'Restaurant name')} value={name} onChangeText={setName} />
      <Input placeholder={t('पता', 'Address')} value={address} onChangeText={setAddress} multiline />
      <Button title={t('सेव करें', 'Save')} disabled={!name.trim()} onPress={() => update({ name: name.trim(), address: address.trim() })} />
      <Button light title={restaurant.is_active ? t('रेस्टोरेंट बंद करें', 'Close restaurant') : t('रेस्टोरेंट खोलें', 'Open restaurant')}
        onPress={() => update({ is_active: !restaurant.is_active })} />
    </Card>
  );
}

function Team({ restaurantId }) {
  const { t } = useLang();
  const [phone, setPhone] = useState('');
  async function setRole(role) {
    const { error } = await supabase.rpc('set_user_role', {
      p_phone: phone, p_role: role, p_restaurant: role === 'staff' ? restaurantId : null
    });
    if (error) return showError(error);
    setPhone('');
    Alert.alert('ZESTO', t('Role बदल गया', 'Role updated'));
  }
  return (
    <Card>
      <Body>{t('पहले वह व्यक्ति app में एक बार login करे।', 'The person must log in to the app once first.')}</Body>
      <Input placeholder={t('10 अंकों का नंबर', '10-digit number')} keyboardType="number-pad" maxLength={10}
        value={phone} onChangeText={v => setPhone(v.replace(/\D/g, ''))} />
      {[['staff', t('Staff बनाएँ', 'Make staff')], ['delivery', t('Delivery Partner बनाएँ', 'Make delivery partner')], ['customer', t('Customer बनाएँ', 'Make customer')]]
        .map(([role, label]) => <Button key={role} title={label} disabled={phone.length !== 10} onPress={() => setRole(role)} />)}
    </Card>
  );
}

function PartnerBanks() {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('delivery_bank_details').select('*, profiles(full_name, phone)'));
  return (
    <>
      <Status {...q} empty={t('किसी partner ने बैंक details नहीं डाली', 'No partner bank details yet')} />
      {q.data?.map(b => (
        <Card key={b.partner_id}>
          <Title>{b.profiles?.full_name || b.profiles?.phone}</Title>
          <Body>{b.account_holder}</Body>
          <Body>{b.account_number} · {b.ifsc}</Body>
        </Card>
      ))}
    </>
  );
}

function Report() {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('orders').select('total_amount, created_at').eq('status', 'delivered')
    .order('created_at', { ascending: false }).limit(1000));
  const today = new Date().toDateString();
  const sum = list => money(list.reduce((n, o) => n + Number(o.total_amount), 0));
  const todays = (q.data || []).filter(o => new Date(o.created_at).toDateString() === today);
  if (!q.data) return <Status {...q} />;
  return (
    <Card>
      <Title>{t('डिलीवर हुए ऑर्डर', 'Delivered orders')}</Title>
      <Body>{t('आज के ऑर्डर', "Today's orders")}: {todays.length} · {sum(todays)}</Body>
      <Body>{t('कुल', 'Total')}{q.data.length === 1000 ? t(' (आख़िरी 1000)', ' (last 1000)') : ''}: {q.data.length} · {sum(q.data)}</Body>
    </Card>
  );
}
