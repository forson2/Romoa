import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AdminBack, AdminScreen, O, OCard, Tag, dayLabel, oShadow } from '../../src/admin';
import { api, errorMessage, mediaUrl } from '../../src/api';
import type { AdminDestRow } from '../../src/types';
import { ErrorState, FadeIn, PressableScale, Scene, Skeleton, T, smooth } from '../../src/ui';

const STATUS = {
  live: { label: 'Live', tone: 'green' as const },
  soon: { label: 'Coming soon', tone: 'blue' as const },
  draft: { label: 'Draft', tone: 'amber' as const },
};

export default function Destinations() {
  const [rows, setRows] = useState<AdminDestRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const r = await api.admin.destinations();
      smooth();
      setRows(r);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <AdminScreen>
      <AdminBack title="Destinations" sub="The cities travellers can explore" onBack={() => router.navigate('/admin/more' as never)} />
      <View style={{ padding: 20, gap: 14 }}>
        <PressableScale
          onPress={() => router.push('/admin-destination/new' as never)}
          accessibilityRole="button"
          accessibilityLabel="New destination"
          haptic="firm"
          style={styles.new}
        >
          <View style={styles.plus}>
            <Ionicons name="add" size={26} color={O.white} />
          </View>
          <View style={{ flex: 1 }}>
            <T size={16} weight="700" color={O.blue}>
              New destination
            </T>
            <T size={13} color={O.muted}>
              Add a place travellers can look forward to
            </T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={O.blue} />
        </PressableScale>

        {error && !rows ? (
          <ErrorState message={error} onRetry={load} />
        ) : !rows ? (
          <Skeleton style={{ height: 300 }} />
        ) : (
          rows.map((d, i) => (
            <FadeIn key={d.slug} index={i}>
              <PressableScale
                onPress={() => router.push(`/admin-destination/${d.slug}` as never)}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${d.name}, ${STATUS[d.status].label}`}
              >
                <OCard style={{ overflow: 'hidden' }}>
                  <Scene uri={d.cover_url ? mediaUrl(d.cover_url) : null} seed={d.slug} style={{ height: 120 }}>
                    <View style={{ position: 'absolute', left: 12, top: 12 }}>
                      <Tag label={STATUS[d.status].label} tone={STATUS[d.status].tone} />
                    </View>
                  </Scene>
                  <View style={{ padding: 14, gap: 2 }}>
                    <T size={17} weight="700" style={{ fontWeight: '800' }}>
                      {d.name}
                    </T>
                    <T size={13} color={O.muted}>
                      {d.country} · {d.places} {d.places === 1 ? 'place' : 'places'} · {d.photo_count} photos
                      {d.followers ? ` · ${d.followers} waiting` : ''}
                      {d.status !== 'live' && d.opens_on ? ` · opens ${dayLabel(d.opens_on)}` : ''}
                    </T>
                  </View>
                </OCard>
              </PressableScale>
            </FadeIn>
          ))
        )}
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  new: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 22,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: O.blueLine,
    backgroundColor: O.blueBg,
  },
  plus: { width: 46, height: 46, borderRadius: 15, backgroundColor: O.blue, alignItems: 'center', justifyContent: 'center', ...oShadow },
});
