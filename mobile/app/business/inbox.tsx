import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useBiz } from '../../src/business';
import { api, errorMessage } from '../../src/api';
import { Avatar } from '../../src/bizkit';
import { ago } from '../../src/kit';
import type { BizReview, RomoaMessage, Thread } from '../../src/types';
import { Button, Card, Empty, ErrorState, FadeIn, PressableScale, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';
import { H as C } from '../../src/host';

type Tab = 'all' | 'guests' | 'questions' | 'rev';

export default function BizInbox() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(params.tab === 'rev' ? 'rev' : 'all');
  const { me, counts } = useBiz();
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [romoa, setRomoa] = useState<RomoaMessage[]>([]);
  const [reviews, setReviews] = useState<BizReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [writing, setWriting] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (params.tab === 'rev') setTab('rev');
  }, [params.tab]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [t, r, m] = await Promise.all([api.biz.inbox(), api.biz.reviews(), api.romoaMessages().catch(() => [] as RomoaMessage[])]);
      smooth();
      setThreads(t);
      setReviews(r);
      setRomoa(m);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  // New messages arrived while this tab is open: show them without a pull.
  const seenCount = useRef(counts.messages);
  useEffect(() => {
    if (counts.messages > seenCount.current) load();
    seenCount.current = counts.messages;
  }, [counts.messages, load]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const unread = (threads ?? []).reduce((n, t) => n + t.unread, 0) + romoa.filter((m) => !m.read).length;

  const avg = reviews?.length ? reviews.reduce((n, r) => n + r.rating, 0) / reviews.length : null;

  const post = async (r: BizReview) => {
    const text = draft.trim() || 'Thank you for staying with us!';
    setPosting(true);
    try {
      const saved = await api.biz.reply(r.id, text);
      haptic.success();
      smooth();
      setReviews((list) => list?.map((x) => (x.id === r.id ? saved : x)) ?? null);
      setWriting(null);
      setDraft('');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setPosting(false);
    }
  };

  return (
    <Screen
      background={C.page}
      bottomSpace={120}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
    >
      <View style={styles.pad}>
        <FadeIn style={{ gap: 12 }}>
          <View style={styles.between}>
            <View style={styles.pill}>
              <View style={styles.pillLogo}>
                <T size={10} weight="700" color={C.white}>
                  {(me?.business_name ?? 'R').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                </T>
              </View>
              <T size={13} weight="600" lines={1}>
                {me?.business_name ?? 'Your stay'}
              </T>
            </View>
            <PressableScale onPress={() => router.push('/notifications')} accessibilityRole="button" accessibilityLabel="Alerts" style={styles.bell}>
              <Ionicons name="notifications-outline" size={19} color={C.ink} />
              {counts.all ? <View style={styles.bellDot} /> : null}
            </PressableScale>
          </View>
          <T size={28} weight="700" style={{ letterSpacing: -0.8, lineHeight: 32 }}>
            Inbox
          </T>
        </FadeIn>
        {romoa[0] ? (
          <PressableScale onPress={() => router.push({ pathname: '/romoa/[id]', params: { id: String(romoa[0].id) } })} accessibilityRole="button" style={styles.romoa}>
            <View style={styles.romoaIcon}>
              <Ionicons name="megaphone-outline" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={11} weight="600" color="#9BA3B0" style={{ letterSpacing: 0.9 }}>
                FROM ROMOA · {ago(romoa[0].sent_at).toUpperCase()}
              </T>
              <T size={14} weight="600" color="#FFFFFF" lines={2}>
                {romoa[0].title}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#9BA3B0" />
          </PressableScale>
        ) : null}
        {tab !== 'rev' ? (
          <Segmented<Tab>
            value={tab}
            onChange={(t) => {
              smooth();
              setTab(t);
            }}
            options={[
              { key: 'all', label: `All${unread ? ` · ${unread}` : ''}` },
              { key: 'guests', label: 'Guests' },
              { key: 'questions', label: 'Questions' },
            ]}
          />
        ) : null}

        {error && !threads ? (
          <ErrorState message={error} onRetry={load} />
        ) : !threads || !reviews ? (
          <View style={{ gap: 10 }}>
            <Skeleton style={{ height: 76 }} />
            <Skeleton style={{ height: 76 }} />
          </View>
        ) : tab !== 'rev' ? (
          threads.length === 0 ? (
            <View style={{ gap: 16 }}>
              <Empty icon="chatbubbles-outline" title="No messages from guests yet" body="When a guest writes about their booking, it shows up here." />
            </View>
          ) : (
            <View style={{ gap: 16 }}>
            <Card style={{ paddingVertical: 4 }}>
              {threads.filter((t) => tab === 'all' || (tab === 'questions' ? t.tag === 'question' : t.tag !== 'question')).map((t, i) => (
                <Pressable
                  key={t.conversation_id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/chat/[id]',
                      params: { id: t.conversation_id, as: 'business', title: t.guest_name, ...(t.booking_id ? { booking: t.booking_id } : {}) },
                    })
                  }
                  style={[styles.thread, i > 0 && styles.divider]}
                >
                  <Avatar name={t.guest_name} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={styles.between}>
                      <T weight={t.unread ? '700' : '600'}>{t.guest_name}</T>
                      <T size={12} color={C.faint}>
                        {ago(t.last_at)}
                      </T>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.tag, t.tag === 'question' ? styles.tagQ : t.tag === 'booked' ? styles.tagB : styles.tagS]}>
                        <T size={11} weight="700" color={t.tag === 'question' ? C.primary : t.tag === 'booked' ? '#14532D' : C.muted}>
                          {t.tag === 'question' ? 'Question' : t.tag === 'booked' ? 'Booked' : 'Stayed'}
                        </T>
                      </View>
                      <T size={12} color={C.muted} lines={1} style={{ flex: 1 }}>
                        {t.context}
                      </T>
                    </View>
                    <T size={13} color={C.muted} lines={1}>
                      {t.last_from_guest ? '' : 'You: '}
                      {t.last_message}
                    </T>
                  </View>
                  {t.unread ? <View style={styles.dot} /> : null}
                </Pressable>
              ))}
            </Card>
            </View>
          )
        ) : (
          <View style={{ gap: 12 }}>
            <Card style={styles.summary}>
              <View style={{ alignItems: 'center' }}>
                <T size={32} weight="700">
                  {avg ? avg.toFixed(1) : '–'}
                </T>
                <T size={12} weight="700" color={C.muted}>
                  out of 5
                </T>
                <T size={12} color={C.muted}>
                  {reviews.length} reviews
                </T>
              </View>
              <T size={13} color={C.body} style={{ flex: 1 }}>
                Replying shows travellers you care. Thank them, or say what you're fixing.
              </T>
            </Card>
            {reviews.length === 0 ? (
              <Empty icon="star-outline" title="No reviews yet" body="Guests can review after their stay." />
            ) : (
              reviews.map((r, i) => (
                <FadeIn key={r.id} index={Math.min(i, 6)}>
                  <Card style={{ padding: 14, gap: 8 }}>
                    <View style={styles.between}>
                      <View style={{ flex: 1 }}>
                        <T weight="700">{r.author_name}</T>
                        <T size={12} color={C.faint}>
                          {r.listing_name} · {ago(r.created_at)}
                        </T>
                      </View>
                      <T weight="700">
                        {r.rating} / 5
                      </T>
                    </View>
                    <T size={14} color={C.body} style={{ lineHeight: 20 }}>
                      {r.body}
                    </T>
                    {r.reply ? (
                      <View style={styles.reply}>
                        <T size={12} weight="700" color={C.primary}>
                          Your reply
                        </T>
                        <T size={13} color="#1E3A8A">
                          {r.reply}
                        </T>
                      </View>
                    ) : writing === r.id ? (
                      <FadeIn style={{ gap: 8 }}>
                        <TextInput
                          value={draft}
                          onChangeText={setDraft}
                          multiline
                          placeholder="Thank the guest or explain what you're fixing"
                          placeholderTextColor={C.slate}
                          style={styles.field}
                          maxLength={1000}
                          autoFocus
                        />
                        <Button title="Post reply" loading={posting} onPress={() => post(r)} />
                      </FadeIn>
                    ) : (
                      <PressableScale onPress={() => { smooth(); setDraft(''); setWriting(r.id); }} style={styles.replyBtn}>
                        <T size={13} weight="700" color={C.primary}>
                          Reply
                        </T>
                      </PressableScale>
                    )}
                  </Card>
                </FadeIn>
              ))
            )}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pill: { height: 30, paddingLeft: 6, paddingRight: 10, borderRadius: 15, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillLogo: { width: 20, height: 20, borderRadius: 6, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  bell: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
  bellDot: { position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: '#C86A12', borderWidth: 2, borderColor: C.white },
  romoa: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: C.ink },
  romoaIcon: { width: 32, height: 32, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  pad: { paddingHorizontal: 20, gap: 18 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  thread: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  tag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  tagQ: { backgroundColor: '#EFF6FF' },
  tagB: { backgroundColor: '#DCFCE7' },
  tagS: { backgroundColor: '#F1F5F9' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  reply: { padding: 10, borderLeftWidth: 3, borderLeftColor: C.primary, borderRadius: 10, backgroundColor: C.soft, gap: 2 },
  replyBtn: { alignSelf: 'flex-start', height: 36, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, justifyContent: 'center' },
  field: { minHeight: 80, borderRadius: 12, borderWidth: 1.5, borderColor: C.edge, padding: 12, fontSize: 14, color: C.ink, textAlignVertical: 'top' },
});
