import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { API_URL, errorMessage } from '../../src/api';
import { useAuth } from '../../src/auth';
import { NEEDS } from '../../src/format';
import type { Need } from '../../src/types';
import { Button, C, Card, FadeIn, H1, H3, PressableScale, Screen, T } from '../../src/ui';

export default function Profile() {
  const { user, needs, setNeeds, signOut } = useAuth();
  const [saving, setSaving] = useState<Need | null>(null);

  const toggle = async (key: Need) => {
    setSaving(key);
    try {
      await setNeeds(needs.includes(key) ? needs.filter((n) => n !== key) : [...needs, key]);
    } catch (e) {
      Alert.alert('Could not save', errorMessage(e));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Screen>
      <View style={styles.pad}>
        <FadeIn>
          <H1>Profile</H1>
        </FadeIn>

        <FadeIn index={1}>
          {user ? (
            <Card style={styles.me}>
              <View style={styles.avatar}>
                <T size={22} weight="700" color={C.white}>
                  {user.full_name.trim()[0]?.toUpperCase() ?? '?'}
                </T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={18} weight="700">
                  {user.full_name}
                </T>
                <T size={13} color={C.muted}>
                  {user.email}
                </T>
                <T size={13} color={C.blueDark} weight="600" style={{ marginTop: 2 }}>
                  {user.role === 'business' ? 'Business account' : user.role === 'admin' ? 'Romoa admin' : 'Traveller'}
                </T>
              </View>
            </Card>
          ) : (
            <Card style={{ padding: 18, gap: 12 }}>
              <H3>Sign in to book</H3>
              <T color={C.muted}>Save your needs, book stays and keep every trip in one place.</T>
              <Button title="Sign in or create account" onPress={() => router.push('/log-in')} />
            </Card>
          )}
        </FadeIn>

        <FadeIn index={2} style={{ gap: 10 }}>
          <H3>My needs</H3>
          <T size={13} color={C.muted}>
            Romoa ranks every stay by how well it fits these.{user ? '' : ' They are saved to your account when you sign in.'}
          </T>
          <Card style={{ paddingHorizontal: 6, paddingVertical: 4 }}>
            {NEEDS.map((n, i) => {
              const on = needs.includes(n.key);
              return (
                <PressableScale
                  key={n.key}
                  onPress={() => toggle(n.key)}
                  disabled={saving !== null}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  style={[styles.need, i < NEEDS.length - 1 ? styles.line : null]}
                >
                  <T style={{ flex: 1 }}>{n.label}</T>
                  <View style={[styles.switch, on ? styles.switchOn : null]}>
                    <View style={[styles.knob, on ? styles.knobOn : null]} />
                  </View>
                </PressableScale>
              );
            })}
          </Card>
          {user?.role === 'traveller' ? (
            <PressableScale onPress={() => router.push('/needs')} accessibilityRole="button" style={styles.style}>
              <Ionicons name="sparkles-outline" size={20} color={C.blue} />
              <View style={{ flex: 1 }}>
                <T weight="600">Travel style and budget</T>
                <T size={13} color={C.muted}>
                  {user.interests.length ? `${user.interests.length} interests` : 'Not set'}
                  {user.budget ? ` · ${{ low: 'Budget', mid: 'Mid-range', high: 'Luxury' }[user.budget]}` : ''}
                </T>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.faint} />
            </PressableScale>
          ) : null}
        </FadeIn>

        {user?.role === 'business' ? (
          <FadeIn index={3}>
            <Card style={{ padding: 18, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="storefront" size={20} color={C.blue} />
                <H3>Your business</H3>
              </View>
              <T color={C.muted}>
                You will manage your listing, rooms and guests in the Romoa business dashboard, which is coming next.
              </T>
            </Card>
          </FadeIn>
        ) : null}

        {user ? (
          <FadeIn index={4}>
            <Button
              title="Sign out"
              kind="ghost"
              icon="log-out-outline"
              onPress={() =>
                Alert.alert('Sign out?', undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
                ])
              }
            />
          </FadeIn>
        ) : null}

        <T size={12} color={C.faint} style={{ textAlign: 'center' }}>
          Romoa 0.1 · {API_URL}
        </T>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.blueDark, alignItems: 'center', justifyContent: 'center' },
  need: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 14, gap: 12 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  switch: { width: 50, height: 30, borderRadius: 15, backgroundColor: '#CBD5E1', padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: C.blue },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.white },
  knobOn: { alignSelf: 'flex-end' },
  style: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
});
