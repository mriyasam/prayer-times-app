import { Image } from 'expo-image';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';

export default function Index() {
  const { authEmail, authError, authStatus, createAccount, signIn, signInWithApple, signInWithGoogle, signOut } = useApp();
  const [email, setEmail] = useState(authEmail ?? '');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const login = async () => {
    setNotice(null);
    setBusy(true);
    await signIn(email, password);
    setBusy(false);
  };

  const register = async () => {
    setNotice(null);
    setBusy(true);
    const success = await createAccount(email, password);
    setBusy(false);
    if (success) setNotice('Check your email and tap the confirmation link. Then return here and sign in.');
  };

  const socialLogin = async (provider: 'apple' | 'google') => {
    setNotice(null);
    setBusy(true);
    await (provider === 'apple' ? signInWithApple() : signInWithGoogle());
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.keyboardView} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.scrollContent}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.imageFrame}>
            <Image source={require('../../assets/images/haramain-landing.png')} contentFit="cover" contentPosition="center" style={styles.image} />
            <View style={styles.scrim} />
            <View style={styles.imageCopy}>
              <Text style={styles.kicker}>MAKKAH • MADINAH • AL-QUDS</Text>
              <Text style={styles.title}>Darul Ilm App</Text>
            </View>
          </View>
          <View style={styles.bottom}>
            {authStatus === 'checking' ? (
              <View style={styles.checking}><ActivityIndicator color={colors.sageDark} /><Text style={styles.message}>Checking sign-in…</Text></View>
            ) : authStatus === 'signed-in' ? (
              <>
                <Text style={styles.message}>Signed in as {authEmail}</Text>
                <Pressable onPress={() => router.replace('/(tabs)')} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
                  <Text style={styles.buttonText}>Open app</Text>
                </Pressable>
                <Pressable onPress={() => { void signOut(); }} style={styles.textButton}><Text style={styles.textButtonLabel}>Sign out</Text></Pressable>
              </>
            ) : (
              <>
                <Text style={styles.message}>Register or sign in with Apple, Google, or a verified @mriyas.com email.</Text>
                {Platform.OS === 'ios' ? (
                  <AppleAuthentication.AppleAuthenticationButton
                    buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={24}
                    onPress={() => { if (!busy) void socialLogin('apple'); }}
                    style={[styles.appleButton, busy && styles.pressed]}
                  />
                ) : null}
                <Pressable disabled={busy} onPress={() => { void socialLogin('google'); }} style={({ pressed }) => [styles.googleButton, (pressed || busy) && styles.pressed]}>
                  <Text style={styles.googleMark}>G</Text>
                  <Text style={styles.googleButtonText}>Continue with Google</Text>
                </Pressable>
                <View style={styles.dividerRow}><View style={styles.divider} /><Text style={styles.dividerText}>OR</Text><View style={styles.divider} /></View>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@mriyas.com"
                  placeholderTextColor={colors.secondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  style={styles.input}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Password (8+ characters)"
                  placeholderTextColor={colors.secondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  textContentType="password"
                  style={styles.input}
                />
                {authError ? <Text style={styles.error}>{authError}</Text> : null}
                {notice ? <Text style={styles.notice}>{notice}</Text> : null}
                <Pressable disabled={busy} onPress={() => { void login(); }} style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed]}>
                  <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Sign in'}</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => { void register(); }} style={styles.textButton}><Text style={styles.textButtonLabel}>Create app account</Text></Pressable>
              </>
            )}
            <Text style={styles.private}>Prayer tracking and purchase lists can sync securely across your devices.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  keyboardView: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 14, gap: 18 },
  imageFrame: { flex: 1, minHeight: 300, maxHeight: 500, borderRadius: 30, overflow: 'hidden', backgroundColor: colors.sageDark },
  image: { position: 'absolute', inset: 0 },
  scrim: { position: 'absolute', inset: 0, backgroundColor: 'rgba(16, 31, 23, 0.26)' },
  imageCopy: { position: 'absolute', left: 24, right: 24, bottom: 26 },
  kicker: { color: '#F6D88A', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: '#fff', fontFamily: 'Georgia', fontSize: 35, lineHeight: 41, marginTop: 5 },
  bottom: { gap: 12, paddingHorizontal: 8, paddingBottom: 4 },
  checking: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  message: { color: colors.secondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 14, backgroundColor: colors.card, paddingHorizontal: 15, color: colors.ink, fontSize: 16 },
  googleButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 999, backgroundColor: '#fff' },
  appleButton: { width: '100%', height: 48 },
  googleMark: { color: '#4285F4', fontSize: 18, fontWeight: '900' },
  googleButtonText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  divider: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  dividerText: { color: colors.secondary, fontSize: 10, fontWeight: '800' },
  error: { color: colors.danger, fontSize: 12, textAlign: 'center' },
  notice: { color: colors.sageDark, backgroundColor: colors.sagePale, borderRadius: 10, padding: 10, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  button: { backgroundColor: colors.sage, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  textButton: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4 },
  textButtonLabel: { color: colors.sageDark, fontSize: 12, fontWeight: '800' },
  private: { color: colors.secondary, fontSize: 11, textAlign: 'center' },
  pressed: { opacity: 0.78 },
});
