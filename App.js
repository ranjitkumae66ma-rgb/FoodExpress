import React, { useEffect, useState } from 'react';
import { ImageBackground, Platform, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { supabase } from './supabase';
import { LangProvider, useLang } from './src/i18n';
import Login from './src/Login';
import Customer from './src/Customer';
import Owner from './src/Owner';
import KitchenOrders from './src/KitchenOrders';
import Delivery from './src/Delivery';
import { Button, C, Note, useLoad } from './src/ui';

export default function App() {
  return (
    <LangProvider>
      <Root />
    </LangProvider>
  );
}

function Root() {
  const { t, lang, toggle } = useLang();
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <ImageBackground source={require('./assets/background.png')} style={{ flex: 1, backgroundColor: C.maroon }}>
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.maroon} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>ZESTO</Text>
            <Text style={styles.tagline}>Your Food, Your Happiness.</Text>
          </View>
          <TouchableOpacity onPress={toggle} style={styles.lang}>
            <Text style={{ color: C.gold }}>{lang === 'hi' ? 'English' : 'हिंदी'}</Text>
          </TouchableOpacity>
        </View>
        {session === undefined ? <Note>{t('लोड हो रहा है…', 'Loading…')}</Note>
          : session ? <Panel key={session.user.id} userId={session.user.id} />
          : <Login />}
      </ScrollView>
    </SafeAreaView>
    </ImageBackground>
  );
}

// The role comes from the database, so a user cannot choose another panel.
function Panel({ userId }) {
  const { t } = useLang();
  const q = useLoad(() => supabase.from('profiles').select('*').eq('id', userId).single(), [userId]);
  const profile = q.data;
  return (
    <>
      {!profile && <Note>{q.error || t('लोड हो रहा है…', 'Loading…')}</Note>}
      {!profile && q.error && <Button light title={t('दोबारा कोशिश करें', 'Retry')} onPress={q.reload} />}
      {profile?.role === 'customer' && <Customer profile={profile} />}
      {profile?.role === 'owner' && <Owner profile={profile} />}
      {profile?.role === 'staff' && <KitchenOrders restaurantId={profile.restaurant_id} />}
      {profile?.role === 'delivery' && <Delivery profile={profile} />}
      <TouchableOpacity onPress={() => supabase.auth.signOut()}>
        <Note>{t('लॉग आउट', 'Log out')}</Note>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  container: { padding: 16, paddingBottom: 70 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  logo: { color: C.gold, fontSize: 30, fontWeight: '900', letterSpacing: 3 },
  tagline: { color: C.cream, fontSize: 12 },
  lang: { borderWidth: 1, borderColor: C.gold, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 }
});
