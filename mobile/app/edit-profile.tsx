import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError, errorMessage } from '../src/api';
import { useAuth } from '../src/auth';
import { Field, Page, PrimaryButton, RoundBack, Sub, Title } from '../src/onboarding';
import { C, FadeIn, T, haptic, useToast } from '../src/ui';

export default function EditProfile() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next: typeof errors = {};
    if (!name.trim()) next.name = 'Enter your name.';
    if (phone.trim() && !/^\+?[0-9 ()-]{6,20}$/.test(phone.trim())) next.phone = 'Use digits, spaces and an optional + at the start.';
    setErrors(next);
    if (next.name || next.phone) {
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      await updateProfile({ full_name: name.trim(), ...(phone.trim() ? { phone: phone.trim() } : {}) });
      haptic.success();
      toast('Profile saved');
      router.back();
    } catch (e) {
      if (e instanceof ApiError && e.fields.length) setErrors({ phone: e.fields.find((f) => f.field.includes('phone'))?.message, name: e.fields.find((f) => f.field.includes('full_name'))?.message });
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page footer={<PrimaryButton title="Save" onPress={save} loading={busy} />}>
      <FadeIn style={{ gap: 16 }}>
        <RoundBack onPress={() => router.back()} />
        <View style={{ gap: 6 }}>
          <Title>Edit profile</Title>
          <Sub>Your name is shown on comments and to the places you book.</Sub>
        </View>
        <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" error={errors.name} maxLength={120} />
        <Field
          label="Phone (for your bookings)"
          value={phone}
          onChangeText={setPhone}
          placeholder="+254 700 000 000"
          keyboardType="phone-pad"
          autoComplete="tel"
          error={errors.phone}
          maxLength={20}
        />
        <T size={13} color={C.muted}>
          Email: {user?.email}
        </T>
      </FadeIn>
    </Page>
  );
}
