import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { api, errorMessage, mediaUrl } from '../src/api';
import { avatarColor } from '../src/business';
import { ago } from '../src/kit';
import { FromRomoa } from '../src/FromRomoa';
import type { Conversation, ConversationTag, RomoaMessage } from '../src/types';
import { C, Card, Empty, ErrorState, FadeIn, H1, PressableScale, RoundButton, Screen, Skeleton, T, smooth } from '../src/ui';

type Tab = 'all' | 'unread' | ConversationTag;

const TAG: Record<ConversationTag, { label: string; bg: string; ink: string }> = {
  booked: { label: 'Booked', bg: '#DCFCE7', ink: '#14532D' },
  question: { label: 'Question', bg: '#EFF6FF', ink: '#1D4ED8' },
  stayed: { label: 'Stayed', bg: '#F1F5F9', ink: '#475569' },
};

export default function Messages() {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [romoa, setRomoa] = useState<RomoaMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [l, r] = await Promise.all([api.conversations(), api.romoaMessages().catch(() => [] as RomoaMessage[])]);
      smooth();
      setList(l);
      setRomoa(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const all: Conversation[] = list ?? [];
  const romoaNew = romoa.filter((m) => !m.read).length;
  const unread = all.reduce((n, c) => n + c.unread, 0) + romoaNew;
  const romoaShown = tab === 'all' ? romoa : tab === 'unread' ? romoa.filter((m) => !m.read) : [];
  const needle = q.trim().toLowerCase();
  const shown = all.filter(
    (c) =>
      (tab === 'all' || (tab === 'unread' ? c.unread > 0 : c.tag === tab)) &&
      (!needle || `${c.business_name} ${c.context} ${c.last_message}`.toLowerCase().includes(needle)),
  );
  const tabs: [Tab, string][] = [
    ['all', 'All'],
    ['unread', unread ? `Unread · ${unread}` : 'Unread'],
    ['booked', 'Bookings'],
    ['question', 'Questions'],
    ['stayed', 'Past stays'],
  ];

  return (
    <Screen
      background={C.page}
      bottomSpace={40}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <View style={styles.pad}>
        <FadeIn style={styles.head}>
          <RoundButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <View style={{ flex: 1 }}>
            <H1>Messages</H1>
            <T size={13} color={C.muted}>
              {unread ? `${unread} new message${unread === 1 ? '' : 's'}` : 'All caught up'}
            </T>
          </View>
        </FadeIn>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color={C.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search places or messages" placeholderTextColor={C.slate} style={styles.searchInput} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {tabs.map(([key, label]) => {
            const on = tab === key;
            return (
              <PressableScale
                key={key}
                haptic="select"
                onPress={() => {
                  smooth();
                  setTab(key);
                }}
                style={[styles.tab, on && styles.tabOn]}
              >
                <T size={13} weight="700" color={on ? C.white : C.ink}>
                  {label}
                </T>
              </PressableScale>
            );
          })}
        </ScrollView>

        {!needle ? <FromRomoa items={romoaShown} /> : null}

        {error && !list ? (
          <ErrorState message={error} onRetry={load} />
        ) : !list ? (
          <View style={{ gap: 10 }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} style={{ height: 82 }} />
            ))}
          </View>
        ) : all.length === 0 ? (
          <Empty
            icon="chatbubbles-outline"
            title="No messages yet"
            body="Have a question before you book? Tap the message button on any stay or service and the place answers here."
          />
        ) : shown.length === 0 ? (
          <T color={C.muted} style={{ textAlign: 'center', marginTop: 20 }}>
            Nothing here. Try another word or tab.
          </T>
        ) : (
          <Card style={{ paddingVertical: 2 }}>
            {shown.map((c, i) => {
              const tag = TAG[c.tag];
              const bold = c.unread > 0;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })}
                  style={[styles.row, i > 0 && styles.divider]}
                >
                  {c.logo_url || c.cover ? (
                    <Image source={{ uri: mediaUrl((c.logo_url ?? c.cover) as string) }} style={styles.logo} />
                  ) : (
                    <View style={[styles.logo, { backgroundColor: avatarColor(c.business_name) }]}>
                      <T size={15} weight="700" color={C.white}>
                        {c.business_name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0])
                          .join('')
                          .toUpperCase()}
                      </T>
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={styles.between}>
                      <T weight={bold ? '700' : '600'} lines={1} style={{ flex: 1 }}>
                        {c.business_name}
                      </T>
                      <T size={12} weight={bold ? '700' : '400'} color={bold ? C.primary : C.faint}>
                        {ago(c.last_at)}
                      </T>
                    </View>
                    <View style={styles.tagRow}>
                      <View style={[styles.tag, { backgroundColor: tag.bg }]}>
                        <T size={11} weight="700" color={tag.ink}>
                          {tag.label}
                        </T>
                      </View>
                      <T size={12} color={C.muted} lines={1} style={{ flex: 1 }}>
                        {c.context}
                      </T>
                    </View>
                    <View style={styles.between}>
                      <T size={13} color={bold ? C.ink : C.muted} weight={bold ? '600' : '400'} lines={1} style={{ flex: 1 }}>
                        {c.last_mine ? 'You: ' : ''}
                        {c.last_message}
                      </T>
                      {c.unread ? (
                        <View style={styles.count}>
                          <T size={11} weight="700" color={C.white}>
                            {c.unread}
                          </T>
                        </View>
                      ) : c.muted ? (
                        <Ionicons name="notifications-off-outline" size={14} color={C.faint} />
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        )}

        <View style={styles.safe}>
          <Ionicons name="shield-checkmark-outline" size={18} color={C.primary} />
          <T size={12} color="#1E3A8A" style={{ flex: 1, lineHeight: 17 }}>
            Keep chats and payments in Romoa. If a place asks you to pay by bank transfer, cash or mobile money outside the app, don't, and tap Report in the chat.
          </T>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: C.white, borderWidth: 1, borderColor: C.line },
  searchInput: { flex: 1, fontSize: 15, color: C.ink },
  bleed: { marginHorizontal: -20 },
  tab: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.white, justifyContent: 'center' },
  tabOn: { backgroundColor: C.ink, borderColor: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  logo: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  safe: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, backgroundColor: C.soft },
});
