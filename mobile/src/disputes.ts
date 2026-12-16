import type { DisputeReason } from './types';

export const REASON: Record<DisputeReason, string> = {
  not_as_shown: 'Not as shown',
  dirty: 'Not clean',
  unsafe: "Didn't feel safe",
  closed: 'Closed or no-show',
  charged_more: 'Asked to pay more',
  other: 'Something else',
};
