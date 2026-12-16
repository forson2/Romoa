import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { AdminBack, AdminScreen, Avatar, O, OCard, when } from '../../src/admin';
import { api, errorMessage } from '../../src/api';
import type { AdminActivity } from '../../src/types';
import { ErrorState, Skeleton, T, smooth } from '../../src/ui';

export default function Activity() {
  const [log, setLog] = useState<AdminActivity[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const l = await api.admin.activity(150);
      smooth();
      setLog(l);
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
      <AdminBack title="What admins did" sub="Every change any admin made, newest first" onBack={() => router.navigate('/admin' as never)} />
      <View style={{ padding: 20 }}>
        {error && !log ? (
          <ErrorState message={error} onRetry={load} />
        ) : !log ? (
          <Skeleton style={{ height: 300 }} />
        ) : (
          <OCard style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
            {log.length === 0 ? (
              <T size={14} color={O.muted} style={{ paddingVertical: 12 }}>
                Nothing yet.
              </T>
            ) : (
              log.map((l, i) => (
                <View
                  key={`${l.at}${i}`}
                  style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: O.line }}
                >
                  <Avatar name={l.who} size={30} tone={l.mine ? 'blue' : 'green'} />
                  <T size={13} style={{ flex: 1 }}>
                    {l.mine ? 'You' : l.who} · {l.text}
                  </T>
                  <T size={11} color={O.faint}>
                    {when(l.at)}
                  </T>
                </View>
              ))
            )}
          </OCard>
        )}
      </View>
    </AdminScreen>
  );
}
