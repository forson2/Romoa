import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminHeader, AdminScreen, OCard, OSeg, SmallButton, Tag, useAdminCounts, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import { dialog } from '../../src/dialog';
import type { AdminReport, ReportOutcome } from '../../src/types';
import { C, Empty, ErrorState, FadeIn, PressableScale, Skeleton, T, haptic, smooth, useToast } from '../../src/ui';

const OUTCOME: Record<ReportOutcome, string> = {
  dismiss: 'Dismissed · nothing to do',
  warn: 'Warning sent by email',
  suspend: 'Suspended',
};

function tone(reason: string): { bg: string; ink: string } {
  return /pay|money|scam|fake/i.test(reason) ? { bg: '#FEE2E2', ink: '#991B1B' } : { bg: '#FEF3C7', ink: '#92400E' };
}

export default function AdminReports() {
  const counts = useAdminCounts();
  const toast = useToast();
  const [done, setDone] = useState(false);
  const [data, setData] = useState<{ open: number; items: AdminReport[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (d: boolean) => {
    setError(null);
    try {
      const r = await api.admin.reports(d);
      smooth();
      setData(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(done);
    }, [load, done]),
  );

  const run = async (r: AdminReport, outcome: ReportOutcome | 'undo') => {
    setBusy(r.id);
    try {
      if (outcome === 'undo') await api.admin.reopen(r.id);
      else await api.admin.resolve(r.id, outcome);
      haptic.success();
      toast(outcome === 'undo' ? 'Report is open again' : OUTCOME[outcome]);
      await load(done);
      counts.refresh();
    } catch (e) {
      dialog('Could not save', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirm = (r: AdminReport, outcome: ReportOutcome) => {
    if (outcome === 'dismiss') return run(r, outcome);
    const isPlace = r.target_kind === 'business';
    const text =
      outcome === 'warn'
        ? `${r.target} gets an email about this report. Nothing else changes.`
        : isPlace
          ? `${r.target} is hidden from travellers until you make it live again.`
          : `${r.target} can't sign in or book until you lift it.`;
    dialog(outcome === 'warn' ? `Warn ${r.target}?` : `Suspend ${r.target}?`, text, [
      { text: 'Cancel', style: 'cancel' },
      { text: outcome === 'warn' ? 'Send warning' : 'Suspend', style: outcome === 'suspend' ? 'destructive' : 'default', onPress: () => run(r, outcome) },
    ]);
  };

  return (
    <AdminScreen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load(done);
        setRefreshing(false);
      }}
    >
      <AdminHeader title="Safety reports" sub="From chats between travellers and places" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 14 }}>
        <OSeg
          options={[
            { key: 'open', label: `Open${data ? ` · ${data.open}` : ''}` },
            { key: 'done', label: 'Done' },
          ]}
          value={done ? 'done' : 'open'}
          onChange={(k) => {
            const d = k === 'done';
            setDone(d);
            setData(null);
            load(d);
          }}
        />
        {error && !data ? (
          <ErrorState message={error} onRetry={() => load(done)} />
        ) : !data ? (
          <Skeleton style={{ height: 200 }} />
        ) : data.items.length === 0 ? (
          <Empty icon="shield-checkmark-outline" title={done ? 'Nothing decided yet' : 'No open reports'} body="Reports from chats show up here." />
        ) : (
          data.items.map((r, i) => {
            const t = tone(r.reason);
            return (
              <FadeIn key={r.id} index={Math.min(i, 5)}>
                <OCard style={{ padding: 14, gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Tag label={r.reason} bg={t.bg} ink={t.ink} />
                    <T size={12} color={C.faint}>
                      {when(r.created_at)}
                    </T>
                  </View>
                  <T size={14}>
                    <T size={14} weight="700">
                      {r.reporter}
                    </T>{' '}
                    reported{' '}
                    <T size={14} weight="700">
                      {r.target}
                    </T>
                  </T>
                  {r.lines.length ? (
                    <View style={styles.chat}>
                      <T size={11} weight="700" color={C.faint}>
                        FROM THE CHAT
                      </T>
                      {r.lines.map((l, j) => (
                        <T key={j} size={13} color={C.body}>
                          <T size={13} weight="700" color={C.body}>
                            {l.who}:
                          </T>{' '}
                          {l.body}
                        </T>
                      ))}
                    </View>
                  ) : null}
                  <T size={12} color={C.muted}>
                    {r.history}
                  </T>
                  {r.business_id ? (
                    <PressableScale onPress={() => router.push(`/admin-business/${r.business_id}` as never)} accessibilityRole="link">
                      <T size={13} weight="700" color={C.primary}>
                        Open this business →
                      </T>
                    </PressableScale>
                  ) : null}
                  {r.outcome ? (
                    <View style={styles.done}>
                      <T size={13} weight="700" color={C.body} style={{ flex: 1 }}>
                        {OUTCOME[r.outcome]}
                        {r.resolved_by ? ` · ${r.resolved_by}` : ''}
                      </T>
                      <PressableScale onPress={() => run(r, 'undo')} disabled={busy === r.id} accessibilityRole="button">
                        <T size={13} weight="700" color={C.primary}>
                          Undo
                        </T>
                      </PressableScale>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <SmallButton label="Dismiss" onPress={() => confirm(r, 'dismiss')} disabled={busy === r.id} flex />
                      <SmallButton label="Warn" tone="amber" onPress={() => confirm(r, 'warn')} disabled={busy === r.id} flex />
                      <SmallButton label="Suspend" tone="red" onPress={() => confirm(r, 'suspend')} disabled={busy === r.id} flex />
                    </View>
                  )}
                </OCard>
              </FadeIn>
            );
          })
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  chat: { padding: 12, borderRadius: 14, backgroundColor: '#F8FAFC', gap: 6 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, backgroundColor: '#F1F5F9' },
});
