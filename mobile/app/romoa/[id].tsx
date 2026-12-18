// One message from Romoa, opened from the inbox or a notification. Opening it marks it read.
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { C, Card, ErrorState, FadeIn, H1, Loading, RoundButton, Screen, T } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

export default function RomoaMessageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const msg = useAsync(() => api.openRomoaMessage(Number(id)), [id]);
  const home = user?.role === 'business' ? '/business/inbox' : '/messages';

  return (
    <Screen background={C.page} bottomSpace={40}>
      <View style={styles.pad}>
        <FadeIn style={{ gap: 14 }}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(home as never))} />
          <View style={styles.from}>
            <View style={styles.logo}>
              <T size={16} weight="700" color={C.white}>
                R
              </T>
            </View>
            <View style={{ flex: 1 }}>
              <T weight="700">Romoa</T>
              <T size={13} color={C.muted}>
                {msg.data ? new Date(msg.data.sent_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Message from the Romoa team'}
              </T>
            </View>
            <Ionicons name="shield-checkmark" size={20} color={C.primary} accessibilityLabel="Official message from Romoa" />
          </View>
        </FadeIn>
        {msg.loading ? (
          <Loading />
        ) : msg.error ? (
          <ErrorState message={msg.error.message} onRetry={() => msg.reload()} />
        ) : msg.data ? (
          <FadeIn index={1}>
            <Card style={{ padding: 20, gap: 12 }}>
              <H1>{msg.data.title}</H1>
              <T size={16} style={{ lineHeight: 24 }}>
                {msg.data.body}
              </T>
            </Card>
            <T size={12} color={C.faint} style={{ textAlign: 'center', marginTop: 14 }}>
              Romoa will never ask for your password or card number in a message.
            </T>
          </FadeIn>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 18 },
  from: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
});
