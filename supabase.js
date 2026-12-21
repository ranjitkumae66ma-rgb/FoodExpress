
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://bkyjvwfvoobnalzylpbo.supabase.co';

// Replace this with your Supabase publishable or anon key.
const SUPABASE_ANON_KEY = const SUPABASE_ANON_KEY = 'sb_publishable_आपकी_असली_key';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false
    }
  }
);
