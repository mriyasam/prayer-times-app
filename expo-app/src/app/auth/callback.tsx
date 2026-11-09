import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

function callbackParams(url: string) {
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const fragment = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const queryParams = new URLSearchParams(query);
  const fragmentParams = new URLSearchParams(fragment);
  return {
    code: queryParams.get('code'),
    accessToken: fragmentParams.get('access_token') ?? queryParams.get('access_token'),
    refreshToken: fragmentParams.get('refresh_token') ?? queryParams.get('refresh_token'),
    error: queryParams.get('error_description')
      ?? fragmentParams.get('error_description')
      ?? queryParams.get('error')
      ?? fragmentParams.get('error'),
  };
}

export default function AuthCallbackScreen() {
  const [message, setMessage] = useState('Finishing sign-in…');

  useEffect(() => {
    let active = true;
    const finish = async () => {
      const url = await Linking.getInitialURL();
      if (!url) throw new Error('The sign-in link is missing.');
      const params = callbackParams(url);
      if (params.error) throw new Error(params.error);
      if (params.code) {
        const { error } = await supabase.auth.exchangeCodeForSession(params.code);
        if (error) throw error;
      } else if (params.accessToken && params.refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: params.accessToken,
          refresh_token: params.refreshToken,
        });
        if (error) throw error;
      } else {
        throw new Error('The sign-in link did not include a valid session.');
      }
      if (active) router.replace('/');
    };
    void finish().catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'Sign-in could not be completed.');
    });
    return () => { active = false; };
  }, []);

  return (
    <View style={styles.screen}>
      <ActivityIndicator color={colors.sageDark} size="large" />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.canvas, padding: 28 },
  message: { color: colors.secondary, fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
