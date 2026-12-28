import type { IconName } from '../components/Icon'

export type GuidedTourStep = {
  id: string
  /** Route the step lives on. The tour navigates there automatically. */
  path: string
  /** Value of the `data-tour` attribute on the element to spotlight. */
  target: string
  icon: IconName
  title: string
  body: string
}

/**
 * The guided tour. Unlike the walkthrough (a simple card carousel), this
 * navigates to each section and points at the actual control, explaining what
 * it does and how to use it.
 */
export const GUIDED_TOUR_STEPS: GuidedTourStep[] = [
  {
    id: 'myday-briefing',
    path: '/app',
    target: 'myday-briefing',
    icon: 'sun',
    title: 'Your daily briefing',
    body: 'My Day opens with a summary of what matters today. Tap AI brief to generate a short briefing from your priorities, events and inbox.',
  },
  {
    id: 'myday-priorities',
    path: '/app',
    target: 'myday-priorities',
    icon: 'check',
    title: 'Priorities',
    body: 'Your top three open tasks. Tick the circle to complete one, or tap its title to review subtasks before finishing.',
  },
  {
    id: 'myday-schedule',
    path: '/app',
    target: 'myday-schedule',
    icon: 'calendar',
    title: "Today's schedule",
    body: 'Today’s events sorted by time. Tap an event to see the location, notes and links, or jump to Calendar to edit it.',
  },
  {
    id: 'tasks-add',
    path: '/app/tasks',
    target: 'tasks-add',
    icon: 'plus',
    title: 'Add a task',
    body: 'Type what you need to do and press Add. On desktop Enter submits; on mobile use the Add button so Return can start a new line.',
  },
  {
    id: 'tasks-list',
    path: '/app/tasks',
    target: 'tasks-list',
    icon: 'check',
    title: 'Edit a task',
    body: 'Tap any task to open it. From there you can change the due date, set a reminder, pick a priority and add up to 10 subtasks.',
  },
  {
    id: 'inbox-capture',
    path: '/app/inbox',
    target: 'inbox-capture',
    icon: 'inbox',
    title: 'Capture anything',
    body: 'Type, paste or dictate a thought here. Tap Capture and it waits in your inbox until you are ready to sort it.',
  },
  {
    id: 'inbox-list',
    path: '/app/inbox',
    target: 'inbox-list',
    icon: 'spark',
    title: 'Process your inbox',
    body: 'Tap an item to open it. Use Sort with AI to split it into tasks, events, notes and people, or mark it done yourself.',
  },
  {
    id: 'notes-new',
    path: '/app/notes',
    target: 'notes-new',
    icon: 'note',
    title: 'Write a note',
    body: 'Start a note with the compose button. Notes support headings, checklists, tables and highlights, and save as you type.',
  },
  {
    id: 'calendar-new',
    path: '/app/calendar',
    target: 'calendar-new',
    icon: 'calendar',
    title: 'Add an event',
    body: 'Tap plus to create an event on the selected day. Set a reminder and Buddie will nudge you when it is time.',
  },
  {
    id: 'people-add',
    path: '/app/people',
    target: 'people-add',
    icon: 'users',
    title: 'Keep track of people',
    body: 'Add the people you follow up with. Record who you are waiting on and set a follow-up date to stay on top of it.',
  },
  {
    id: 'insights-charts',
    path: '/app/insights',
    target: 'insights-charts',
    icon: 'chart',
    title: 'See your momentum',
    body: 'Insights shows your task breakdown and completion at a glance, so you can see where things stand.',
  },
  {
    id: 'settings-install',
    path: '/app/settings',
    target: 'settings-install',
    icon: 'download',
    title: 'Install Buddie',
    body: 'Add Buddie to your home screen or desktop for a full-screen, offline-ready app. The info button shows step-by-step instructions for your device.',
  },
]

/** Event fired to start the guided tour from anywhere (e.g. Settings). */
export const GUIDED_TOUR_EVENT = 'buddie:guided-tour'

export function openGuidedTour(): void {
  window.dispatchEvent(new Event(GUIDED_TOUR_EVENT))
}
