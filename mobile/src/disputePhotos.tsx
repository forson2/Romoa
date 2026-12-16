// Up to 4 photos for a problem report or an answer: pick, upload, remove.
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { api, errorMessage, mediaUrl } from './api';
import { C, T, useToast } from './ui';

export function PhotoPicker({ photos, onChange }: { photos: string[]; onChange: (p: string[]) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast('Allow photo access to add photos', 'info');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6, base64: true });
    const a = res.assets?.[0];
    if (res.canceled || !a?.base64) return;
    setBusy(true);
    try {
      const type = a.mimeType === 'image/png' ? 'image/png' : a.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const up = await api.uploadAny(a.base64, type);
      onChange([...photos, up.url]);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.row}>
      {photos.map((p) => (
        <View key={p} style={styles.photo}>
          <Image source={{ uri: mediaUrl(p) }} style={StyleSheet.absoluteFill} />
          <Pressable onPress={() => onChange(photos.filter((x) => x !== p))} accessibilityRole="button" accessibilityLabel="Remove photo" style={styles.x}>
            <Ionicons name="close" size={14} color={C.white} />
          </Pressable>
        </View>
      ))}
      {photos.length < 4 ? (
        <Pressable onPress={add} disabled={busy} accessibilityRole="button" accessibilityLabel="Add a photo" style={[styles.photo, styles.add]}>
          <Ionicons name={busy ? 'hourglass-outline' : 'camera-outline'} size={22} color={C.primary} />
          <T size={11} weight="700" color={C.primary}>
            {busy ? 'Adding' : 'Photo'}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 74, height: 74, borderRadius: 14, overflow: 'hidden', backgroundColor: C.soft },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.primary, gap: 2 },
  x: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(15,23,42,0.6)', alignItems: 'center', justifyContent: 'center' },
});
