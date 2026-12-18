import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useBiz } from '../../src/business';
import { api, errorMessage } from '../../src/api';
import { Avatar } from '../../src/bizkit';
import { ago } from '../../src/kit';
import { FromRomoa } from '../../src/FromRomoa';
import type { BizReview, RomoaMessage, Thread } from '../../src/types';
import { Button, C, Card, Empty, ErrorState, FadeIn, H1, PressableScale, Screen, Segmented, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

type Tab = 'msg' | 'rev';

export default function BizInbox() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(params.tab === 'rev' ? 'rev' : 'msg');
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
  const { counts } = useBiz();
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
  const waiting = (reviews ?? []).filter((r) => !r.reply).length;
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
        <FadeIn style={{ gap: 2 }}>
          <H1>Inbox</H1>
          <T color={C.muted}>Messages from guests and your reviews</T>
        </FadeIn>
        <Segmented<Tab>
          value={tab}
          onChange={(t) => {
            smooth();
            setTab(t);
          }}
          options={[
            { key: 'msg', label: `Messages${unread ? ` · ${unread}` : ''}` },
            { key: 'rev', label: `Reviews${waiting ? ` · ${waiting}` : ''}` },
          ]}
        />

        {error && !threads ? (
          <ErrorState message={error} onRetry={load} />
        ) : !threads || !reviews ? (
          <View style={{ gap: 10 }}>
            <Skeleton style={{ height: 76 }} />
            <Skeleton style={{ height: 76 }} />
          </View>
        ) : tab === 'msg' ? (
          threads.length === 0 ? (
            <View style={{ gap: 16 }}>
              <FromRomoa items={romoa} />
              <Empty icon="chatbubbles-outline" title="No messages from guests yet" body="When a guest writes about their booking, it shows up here." />
            </View>
          ) : (
            <View style={{ gap: 16 }}>
            <FromRomoa items={romoa} />
            <Card style={{ paddingVertical: 4 }}>
              {threads.map((t, i) => (
                <Pressable
                  key={t.conversation_id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({
                      pathname: '/chat/[id]',
                      params: { id: t.conversation_id, as: 'business', title: t.guest_name, sub: `${t.listing_name} · ${t.context}` },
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
                <T weight="700" color="#D97706">
                  ★★★★★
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
                      <T weight="700" color="#D97706">
                        {'★'.repeat(r.rating)}
                        {'☆'.repeat(5 - r.rating)}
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
