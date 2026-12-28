import type { IconName } from '../components/Icon'

export const ONBOARDED_KEY = 'buddie.onboarded'

export type OnboardingStep = {
  id: string
  icon: IconName
  title: string
  body: string
  tip?: string
}

/**
 * The short first-run walkthrough. Kept intentionally brief: each step is one
 * or two sentences so a new user can read the whole tour in under a minute.
 */
export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'my-day',
    icon: 'sun',
    title: 'My Day is your home base',
    body: 'See what’s due today, your priorities, today’s events and recent activity at a glance. On mobile, tap a card’s header to fold it away and focus on what’s next.',
  },
  {
    id: 'inbox',
    icon: 'inbox',
    title: 'Capture first with AI Inbox',
    body: 'Type or speak anything, for example “Call Ada tomorrow at 4pm about the invoice”. Buddie’s AI pulls out tasks, events, notes and people, then files each one in the right section.',
    tip: 'Say “tomorrow at 4pm” and Buddie sets the date and reminder for you.',
  },
  {
    id: 'tasks',
    icon: 'check',
    title: 'Tasks keeps everything you need to do',
    body: 'Group tasks by work or personal, set priorities and reminders, and break big jobs into up to 10 subtasks. Ticking a parent completes its subtasks.',
    tip: 'Add a reminder to any task and Buddie will nudge you when it’s due.',
  },
  {
    id: 'notes',
    icon: 'note',
    title: 'Notes is for writing it down properly',
    body: 'Rich notes with headings, checklists, tables and highlights. Everything autosaves and stays available offline once you’ve opened it.',
  },
  {
    id: 'calendar',
    icon: 'calendar',
    title: 'Calendar keeps your schedule in one place',
    body: 'Events and reminders live together here. Tap an event to see the details, edit it, or set a reminder so you don’t miss it.',
  },
  {
    id: 'people',
    icon: 'users',
    title: 'People remembers your circle',
    body: 'Keep track of the people you owe a reply, follow-up or favour, with their contact details and timezone in one place.',
  },
  {
    id: 'insights',
    icon: 'chart',
    title: 'Insights shows your momentum',
    body: 'See your tasks, notes and consistency over the last 12 weeks as simple charts, and share a progress image when you’re proud of it.',
  },
  {
    id: 'install',
    icon: 'download',
    title: 'Take Buddie with you',
    body: 'Install Buddie to your home screen or desktop for a full-screen, offline-ready app. Settings → Install Buddie has step-by-step instructions for iPhone, iPad, Android and desktop.',
    tip: 'You can replay this tour any time from Settings → Getting started.',
  },
]

export function hasOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === 'true'
  } catch {
    // Without storage we can't remember, so don't nag on every visit.
    return true
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, 'true')
  } catch {
    // storage unavailable, so the tour will simply appear next visit
  }
}

/** Event fired to (re)open the tour from anywhere, e.g. Settings. */
export const ONBOARDING_EVENT = 'buddie:onboarding'

export function openOnboarding(): void {
  window.dispatchEvent(new Event(ONBOARDING_EVENT))
}
