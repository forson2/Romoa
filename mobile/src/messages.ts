import { router } from 'expo-router';

import { api, errorMessage } from './api';

/** Open (or start) the chat with a place, from its page or a booking. */
export async function messagePlace(businessId: string, onError: (msg: string) => void): Promise<void> {
  try {
    const c = await api.startConversation(businessId);
    router.push({ pathname: '/chat/[id]', params: { id: c.id } });
  } catch (e) {
    onError(errorMessage(e));
  }
}
