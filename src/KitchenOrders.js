import React from 'react';
import { supabase } from '../supabase';
import { useLang } from './i18n';
import OrderCard from './OrderCard';
import { Body, Button, Status, showError, useLoad } from './ui';

const NEXT = { pending: 'accepted', accepted: 'preparing', preparing: 'ready' };
const actionText = (t, s) => ({
  accepted: t('स्वीकार करें', 'Accept'),
  preparing: t('बनाना शुरू करें', 'Start preparing'),
  ready: t('तैयार है', 'Mark ready')
}[s]);

// Used by both Owner and Staff. The database limits staff to their own restaurant.
export default function KitchenOrders({ isOwner, restaurantId }) {
  const { t } = useLang();
  const q = useLoad(() => {
    let query = supabase.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(50);
    if (!isOwner) query = query.eq('restaurant_id', restaurantId);
    return query;
  }, [isOwner, restaurantId], 15000);

  async function call(name, args) {
    const { error } = await supabase.rpc(name, args);
    if (error) showError(error);
    q.reload();
  }

  return (
    <>
      <Status {...q} empty={t('अभी कोई ऑर्डर नहीं', 'No orders yet')} />
      {q.data?.map(order => (
        <OrderCard key={order.id} order={order}>
          {!['delivered', 'cancelled'].includes(order.status) && <Contact orderId={order.id} />}
          {NEXT[order.status] && (
            <>
              <Button title={actionText(t, NEXT[order.status])}
                onPress={() => call('set_order_status', { p_order: order.id, p_status: NEXT[order.status] })} />
              <Button light title={t('रद्द करें', 'Cancel')}
                onPress={() => call('set_order_status', { p_order: order.id, p_status: 'cancelled' })} />
            </>
          )}
          {isOwner && order.delivery_otp_attempts >= 5 && order.status === 'out_for_delivery' && (
            <Button light title={t('OTP प्रयास रीसेट करें', 'Reset OTP attempts')}
              onPress={() => call('reset_otp_attempts', { p_order: order.id })} />
          )}
        </OrderCard>
      ))}
    </>
  );
}

function Contact({ orderId }) {
  const q = useLoad(() => supabase.rpc('order_contact', { p_order: orderId }), [orderId]);
  const c = q.data?.[0];
  return c ? <Body>{c.full_name || ''} {c.phone || ''}</Body> : null;
}
