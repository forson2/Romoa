// "From Romoa": messages the Romoa team sent to everyone, pinned at the top of an inbox.
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ago } from './kit';
import type { RomoaMessage } from './types';
import { C, Card, T } from './ui';

export function FromRomoa({ items }: { items: RomoaMessage[] }) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T size={12} weight="700" color={C.muted} style={{ letterSpacing: 0.6 }}>
        FROM ROMOA
      </T>
      <Card style={{ paddingVertical: 2 }}>
        {items.map((m, i) => (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityLabel={`${m.read ? '' : 'New. '}Message from Romoa: ${m.title}`}
            onPress={() => router.push({ pathname: '/romoa/[id]', params: { id: String(m.id) } })}
            style={[styles.row, i > 0 && styles.divider]}
          >
            <View style={styles.logo}>
              <T size={15} weight="700" color={C.white}>
                R
              </T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T weight={m.read ? '600' : '700'} lines={1} style={{ flex: 1 }}>
                  {m.title}
                </T>
                <T size={12} color={C.muted}>
                  {ago(m.sent_at)}
                </T>
              </View>
              <T size={13} color={m.read ? C.muted : C.ink} lines={2}>
                {m.body}
              </T>
            </View>
            {!m.read ? <View style={styles.dot} accessibilityLabel="Unread" /> : null}
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  logo: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
});
