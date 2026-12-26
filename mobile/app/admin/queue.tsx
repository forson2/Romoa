import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminScreen, AdminTop, O, OSeg, usd } from '../../src/admin';
import { api } from '../../src/api';
import { FadeIn, PressableScale, Skeleton, T } from '../../src/ui';
import { useAsync } from '../../src/useAsync';

type Kind = 'dispute' | 'place' | 'report' | 'help';
interface Item {
  kind: Kind;
  key: string;
  title: string;
  sub: string;
  hours: number;
  limit: number;
  href: string;
}

const TAG: Record<Kind, { label: string; ink: string; bg: string }> = {
  dispute: { label: 'DISPUTE', ink: O.red, bg: O.redBg },
  place: { label: 'NEW PLACE', ink: O.blue, bg: O.blueBg },
  report: { label: 'REPORT', ink: O.grey, bg: O.greyBg },
  help: { label: 'HELP', ink: O.amber, bg: O.amberBg },
};
// How long each kind may wait before it is late.
const LIMIT: Record<Kind, number> = { dispute: 24, place: 48, report: 12, help: 4 };
const hoursSince = (iso: string) => Math.max(0, (Date.now() - new Date(iso).getTime()) / 3_600_000);
const ago = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : `${Math.round(h)}h`);

/** Everything waiting for a person, in one list, oldest first. Red means past its time. */
export default function AdminQueue() {
  const [tab, setTab] = useState<'all' | Kind>('all');
  const data = useAsync(async () => {
    const [d, b, r, h] = await Promise.all([
      api.admin.disputes('open').catch(() => null),
      api.admin.businesses('waiting').catch(() => null),
      api.admin.reports(false).catch(() => null),
      api.admin.help('open', 'all').catch(() => null),
    ]);
    const items: Item[] = [
      ...(d?.items ?? []).map((x) => ({ kind: 'dispute' as const, key: `d${x.id}`, title: `${x.guest} vs ${x.place}`, sub: `${x.ref} · ${usd(x.held_cents)} held`, hours: hoursSince(x.created_at), limit: LIMIT.dispute, href: `/admin-dispute/${x.id}` })),
      ...(b?.items ?? []).map((x) => ({ kind: 'place' as const, key: `b${x.id}`, title: x.name, sub: [x.city, `${x.photo_count} photos`, x.owner_name].filter(Boolean).join(' · '), hours: x.waiting_hours ?? (x.submitted_at ? hoursSince(x.submitted_at) : 0), limit: LIMIT.place, href: `/admin-business/${x.id}` })),
      ...(r?.items ?? []).map((x) => ({ kind: 'report' as const, key: `r${x.id}`, title: x.reason, sub: `${x.target} · reported by ${x.reporter}`, hours: hoursSince(x.created_at), limit: LIMIT.report, href: x.business_id ? `/admin-business/${x.business_id}` : '/admin/reports' })),
      ...((h as { items?: { id: number; subject: string; name: string; who: string; created_at: string }[] } | null)?.items ?? []).map((x) => ({ kind: 'help' as const, key: `h${x.id}`, title: x.subject, sub: `${x.name} · ${x.who}`, hours: hoursSince(x.created_at), limit: LIMIT.help, href: `/admin-help/${x.id}` })),
    ];
    return items.sort((a, c) => c.hours / c.limit - a.hours / a.limit);
  }, []);

  const all = data.data ?? [];
  const shown = useMemo(() => (tab === 'all' ? all : all.filter((x) => x.kind === tab)), [all, tab]);
  const late = all.filter((x) => x.hours >= x.limit).length;

  return (
    <AdminScreen refreshing={data.refreshing} onRefresh={() => data.reload(true)}>
      <AdminTop kicker="DECISIONS" title="Queue" sub={data.loading ? 'Loading…' : `${all.length} waiting${late ? ` · ${late} past their time` : ''}`} />
      <View style={styles.pad}>
        <OSeg
          value={tab}
          onChange={setTab}
          options={[
            { key: 'all', label: 'All' },
            { key: 'place', label: 'Places' },
            { key: 'dispute', label: 'Disputes' },
            { key: 'report', label: 'Reports' },
            { key: 'help', label: 'Help' },
          ]}
        />
        {data.loading ? (
          <>
            <Skeleton style={{ height: 88, borderRadius: 12 }} />
            <Skeleton style={{ height: 88, borderRadius: 12 }} />
          </>
        ) : shown.length ? (
          shown.map((x, i) => {
            const t = TAG[x.kind];
            const lvl = x.hours >= x.limit ? O.red : x.hours >= x.limit * 0.5 ? O.amber : O.green;
            return (
              <FadeIn key={x.key} index={Math.min(i, 6)}>
                <PressableScale onPress={() => router.push(x.href as never)} accessibilityRole="button" accessibilityLabel={`${t.label}: ${x.title}`} style={styles.item}>
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.tag, { backgroundColor: t.bg }]}>
                        <T size={10} weight="700" color={t.ink} style={{ letterSpacing: 0.4 }}>
                          {t.label}
                        </T>
                      </View>
                      <Ionicons name="time-outline" size={13} color={lvl} />
                      <T size={12} weight="600" color={lvl}>
                        {ago(x.hours)} / {x.limit}h
                      </T>
                    </View>
                    <T size={15} weight="600" lines={1}>
                      {x.title}
                    </T>
                    <T size={13} color={O.muted} lines={1}>
                      {x.sub}
                    </T>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={O.faint} />
                </PressableScale>
              </FadeIn>
            );
          })
        ) : (
          <View style={styles.empty}>
            <Ionicons name="checkmark-circle-outline" size={22} color={O.green} />
            <T size={14} color={O.muted}>
              Nothing waiting. Well done.
            </T>
          </View>
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20, paddingTop: 16, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, backgroundColor: O.white, borderWidth: 1, borderColor: O.line },
  tag: { height: 20, paddingHorizontal: 7, borderRadius: 4, justifyContent: 'center' },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 12, backgroundColor: O.white, borderWidth: 1, borderColor: O.line },
});
