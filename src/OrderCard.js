import React from 'react';
import { useLang } from './i18n';
import { Body, Card, Title, money } from './ui';

export const statusText = (t, s) => ({
  pending: t('इंतज़ार में', 'Pending'),
  accepted: t('स्वीकार हुआ', 'Accepted'),
  preparing: t('बन रहा है', 'Preparing'),
  ready: t('तैयार है', 'Ready'),
  out_for_delivery: t('रास्ते में है', 'Out for delivery'),
  delivered: t('पहुँच गया', 'Delivered'),
  cancelled: t('रद्द', 'Cancelled')
}[s] || s);

export default function OrderCard({ order, children }) {
  const { t } = useLang();
  return (
    <Card>
      <Title>#{order.id.slice(0, 8)} · {statusText(t, order.status)}</Title>
      <Body>{new Date(order.created_at).toLocaleString()}</Body>
      {(order.order_items || []).map(i => (
        <Body key={i.id}>{i.quantity} × {i.item_name} — {money(i.subtotal)}</Body>
      ))}
      <Body>{order.delivery_address}</Body>
      <Body>{money(order.total_amount)} · {order.payment_method === 'cash' ? t('कैश', 'Cash') : t('डिलीवरी पर UPI', 'UPI on delivery')}</Body>
      {children}
    </Card>
  );
}
