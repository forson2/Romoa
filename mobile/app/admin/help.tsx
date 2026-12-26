import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminScreen, AdminTop, Avatar, Empty, O, OCard, OChips, OSeg, Tag, minutes, useAdminCounts, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { HELP_KIND } from '../../src/helpdesk';
import type { AdminHelpList, HelpKind } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Skeleton, T, smooth } from '../../src/ui';

type Tab = 'open' | 'mine' | 'solved';
type Kind = HelpKind | 'all';
type Mode = 'complaint' | 'question';
type Filter = 'all' | 'urgent' | 'traveller' | 'business';

export default function Help() {
  const counts = useAdminCounts();
  const [tab, setTab] = useState<Tab>('open');
  const [kind, setKind] = useState<Kind>('all');
  const [mode, setMode] = useState<Mode>('complaint');
  const [filter, setFilter] = useState<Filter>('all');
  const [data, setData] = useState<AdminHelpList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (t: Tab, k: Kind, m: Mode = 'complaint', f: Filter = 'all') => {
    setError(null);
    try {
      const d =
        m === 'complaint'
          ? await api.admin.help(t, 'all', 'complaint', f === 'traveller' || f === 'business' ? f : 'all', f === 'urgent')
          : await api.admin.help(t, k, 'question');
      smooth();
      setData(d);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load(tab, kind, mode, filter);
      counts.refresh();
    }, [load, tab, kind, mode, filter, counts.refresh]),
  );

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(tab, kind, mode, filter);
        setRefreshing(false);
      }}
    >
      <AdminTop kicker="HELP DESK" title="Help" sub="Complaints and questions from travellers and businesses" />
      <View style={{ padding: 20, gap: 16 }}>
        <OSeg
          options={[
            { key: 'complaint', label: `Complaints${data ? ` ${data.complaints}` : ''}` },
            { key: 'question', label: 'Questions' },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setData(null);
          }}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            [String(data?.open ?? '–'), 'open now'],
            [minutes(data?.first_reply_minutes ?? null), 'first reply, average'],
            [String(data?.solved_today ?? '–'), 'solved today'],
          ].map(([v, l]) => (
            <OCard key={l} style={styles.stat}>
              <T size={22} weight="700" style={{ fontWeight: '800' }}>
                {v}
              </T>
              <T size={11} color={O.muted}>
                {l}
              </T>
            </OCard>
          ))}
        </View>
        <OSeg
          options={[
            { key: 'open', label: `Open${data ? ` ${data.open}` : ''}` },
            { key: 'mine', label: `Mine${data ? ` ${data.mine}` : ''}` },
            { key: 'solved', label: 'Solved' },
          ]}
          value={tab}
          onChange={(t) => {
            setTab(t);
          }}
        />
        {mode === 'complaint' ? (
          <OChips
            options={[
              { key: 'all' as Filter, label: 'All' },
              { key: 'urgent' as Filter, label: `Urgent${data?.urgent ? ` ${data.urgent}` : ''}` },
              { key: 'traveller' as Filter, label: 'From travellers' },
              { key: 'business' as Filter, label: 'From businesses' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        ) : (
          <OChips
            options={[
              { key: 'all' as Kind, label: 'All' },
              ...(Object.keys(HELP_KIND) as HelpKind[]).map((k) => ({ key: k as Kind, label: `${HELP_KIND[k].label}s` })),
            ]}
            value={kind}
            onChange={setKind}
          />
        )}
        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(tab, kind, mode, filter)} />
        ) : !data ? (
          <Skeleton style={{ height: 200 }} />
        ) : data.items.length === 0 ? (
          <Empty icon="checkmark-circle" text={tab === 'solved' ? 'Nothing solved yet.' : 'Nothing waiting. Nice.'} />
        ) : (
          <OCard style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
            {data.items.map((t, i) => (
              <FadeIn key={t.id} index={i}>
                <PressableScale
                  onPress={() => router.push(`/admin-help/${t.id}` as never)}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.name}: ${t.subject}`}
                  style={[styles.row, i ? styles.line : null]}
                >
                  <Avatar name={t.name} size={42} tone={t.who === 'Business' ? 'amber' : 'blue'} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T size={14} weight="700" lines={1} style={{ flexShrink: 1 }}>
                        {t.name}
                      </T>
                      <T size={12} color={O.muted}>
                        · {t.who}
                      </T>
                    </View>
                    <T size={14} weight="600" lines={1}>
                      {t.subject}
                    </T>
                    <T size={12} color={O.muted} lines={1}>
                      {t.preview}
                    </T>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                      {t.urgent ? <Tag label="URGENT" tone="red" /> : null}
                      {t.mode === 'complaint' ? <Tag label={t.topic || 'Complaint'} tone="red" /> : <Tag label={HELP_KIND[t.kind].label} tone={HELP_KIND[t.kind].tone} />}
                      {t.about ? <Tag label={`About ${t.about}`} tone="grey" /> : null}
                      {t.booking_ref ? <Tag label={t.booking_ref} tone="grey" /> : null}
                      {t.assigned_to_me ? <Tag label="Yours" tone="green" /> : t.assigned_name ? <Tag label={t.assigned_name.split(' ')[0]} tone="grey" /> : null}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <T size={11} color={O.muted}>
                      {when(t.last_at)}
                    </T>
                    {t.waiting && t.status === 'open' ? <View style={styles.dot} accessibilityLabel="Waiting for an answer" /> : null}
                  </View>
                </PressableScale>
              </FadeIn>
            ))}
          </OCard>
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, padding: 12, gap: 2 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  line: { borderTopWidth: 1, borderTopColor: O.line },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: O.blue },
});
