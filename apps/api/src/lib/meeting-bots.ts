/**
 * Meeting bot (Meetstream) domain types.
 *
 * Units: seconds internally. Display minutes in UI.
 * Policy (enforced server-side):
 * - One active bot per user.
 * - Prepaid only: available = included_remaining + purchased_remaining - reserved.
 * - Never start when available is below minimum. Never allow negative balance.
 * - Meetstream in_call_recording_timeout cannot be lower than 600 seconds.
 *   So minimum startable balance/timeout is 600 seconds.
 */

export const MEETING_BOT_PROVIDER = 'meetstream' as const

export const MEETING_BOT_MIN_TIMEOUT_SEC = 600

export const MEETING_BOT_MONTHLY_ALLOWANCE_SEC = {
  free: 30 * 60,
  pro: 60 * 60,
  momentum: 120 * 60,
} as const

export type MeetingBotProvider = typeof MEETING_BOT_PROVIDER

export type MeetingBotJobStatus =
  | 'draft'
  | 'scheduled'
  | 'creating'
  | 'joining'
  | 'in_call'
  | 'processing'
  | 'done'
  | 'failed'
  | 'cancelled'

export type MeetingBotLedgerType =
  | 'monthly_grant'
  | 'purchase'
  | 'reserve'
  | 'consume'
  | 'release'
  | 'expire'
  | 'admin_adjust'
  | 'refund'

export type MeetingBotBalance = {
  userId: string
  includedRemainingSec: number
  purchasedRemainingSec: number
  reservedSec: number
  cycleStart: string | null
  cycleEnd: string | null
  updatedAt: string
}

export type MeetingBotLedgerEntry = {
  id: string
  userId: string
  jobId: string | null
  type: MeetingBotLedgerType
  secondsDelta: number
  includedDeltaSec: number
  purchasedDeltaSec: number
  reservedDeltaSec: number
  amountCents: number | null
  currency: string | null
  provider: string | null
  providerRef: string | null
  note: string | null
  createdAt: string
}

export type MeetingBotJob = {
  id: string
  userId: string
  eventId: string | null
  provider: MeetingBotProvider
  providerBotId: string | null
  providerTranscriptId: string | null
  meetingLink: string
  botName: string | null
  status: MeetingBotJobStatus
  failureReason: string | null
  scheduledStartAt: string | null
  scheduledEndAt: string | null
  requestedTimeoutSec: number | null
  reservedSec: number
  actualSec: number | null
  billableSec: number | null
  includedSecCharged: number
  purchasedSecCharged: number
  transcriptText: string | null
  transcriptFetchedAt: string | null
  inboxItemId: string | null
  rawCreateResponse: string | null
  rawLastWebhook: string | null
  createdAt: string
  updatedAt: string
}

export type MeetingBotWebhookEvent = {
  id: string
  provider: MeetingBotProvider
  providerEventId: string | null
  providerBotId: string | null
  jobId: string | null
  eventType: string
  payloadJson: string
  receivedAt: string
  processedAt: string | null
  processError: string | null
}

/** Subset of Meetstream create-bot request we care about. */
export type MeetstreamCreateBotRequest = {
  meeting_link: string
  bot_name?: string
  video_required?: boolean
  deduplication_key?: string
  callback_url?: string
  join_at?: string
  recording_config?: {
    transcript?: {
      provider?: Record<string, unknown>
    }
    video_layout?: 'speaker_view' | 'grid_view'
  }
  automatic_leave?: {
    in_call_recording_timeout?: number
    noone_joined_timeout?: number
    waiting_room_timeout?: number
  }
}

/** Subset of Meetstream create-bot response we persist. */
export type MeetstreamCreateBotResponse = {
  bot_id: string
  transcript_id?: string | null
  status?: string
  meeting_link?: string
}

/** Webhook envelope fields we normalize. */
export type MeetstreamWebhookPayload = {
  event?: string
  bot_event?: string
  bot_id?: string
  transcript_id?: string
  status?: string
  meeting_link?: string
  duration?: number
  [key: string]: unknown
}

export type MeetingBotAvailability = {
  includedRemainingSec: number
  purchasedRemainingSec: number
  reservedSec: number
  availableSec: number
  canStart: boolean
  maxTimeoutSec: number
}

export function computeMeetingBotAvailability(
  balance: Pick<MeetingBotBalance, 'includedRemainingSec' | 'purchasedRemainingSec' | 'reservedSec'>,
): MeetingBotAvailability {
  const includedRemainingSec = Math.max(0, Math.floor(balance.includedRemainingSec))
  const purchasedRemainingSec = Math.max(0, Math.floor(balance.purchasedRemainingSec))
  const reservedSec = Math.max(0, Math.floor(balance.reservedSec))
  const availableSec = Math.max(0, includedRemainingSec + purchasedRemainingSec - reservedSec)
  // Meetstream minimum timeout is 600s; do not start if we cannot satisfy minimum.
  const canStart = availableSec >= MEETING_BOT_MIN_TIMEOUT_SEC
  return {
    includedRemainingSec,
    purchasedRemainingSec,
    reservedSec,
    availableSec,
    canStart,
    maxTimeoutSec: canStart ? availableSec : 0,
  }
}
