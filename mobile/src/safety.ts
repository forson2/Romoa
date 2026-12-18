// Emergency contacts: text them your location (SOS) or that you arrived safely, from the phone's own messages app.
import * as Location from 'expo-location';
import { Linking, Platform, Share } from 'react-native';

import type { SafetyContact } from './types';

/** A Google Maps link to where the phone is now, or null if location is off. */
export async function hereLink(): Promise<string | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return `https://maps.google.com/?q=${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
  } catch {
    return null;
  }
}

const digits = (phone: string) => phone.replace(/[^\d+]/g, '');

/** Open the messages app with one text to all the contacts. Falls back to the share sheet. */
export async function textContacts(contacts: SafetyContact[], body: string): Promise<'sms' | 'share'> {
  const to = contacts.map((c) => digits(c.phone)).filter(Boolean);
  const text = encodeURIComponent(body);
  const url =
    Platform.OS === 'ios' ? `sms:/open?addresses=${to.join(',')}&body=${text}` : `sms:${to.join(',')}?body=${text}`;
  try {
    // Open it directly: canOpenURL needs the scheme declared ahead in some builds, openURL doesn't.
    if (to.length) {
      await Linking.openURL(url);
      return 'sms';
    }
  } catch {
    // no messages app: use the share sheet instead
  }
  await Share.share({ message: body });
  return 'share';
}

export function sosText(name: string, place: string | null, link: string | null): string {
  return [
    `🆘 ${name} needs help${place ? ` in ${place}` : ''}.`,
    link ? `Location right now: ${link}` : 'Location is turned off on their phone.',
    'Please call them now. (Sent from Romoa)',
  ].join('\n');
}

export function arrivedText(name: string, place: string | null, link: string | null): string {
  return [`✅ ${name} arrived safely${place ? ` in ${place}` : ''}.`, link ? `Here: ${link}` : '', '(Sent from Romoa)']
    .filter(Boolean)
    .join('\n');
}
