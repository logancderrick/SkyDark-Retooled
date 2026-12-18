import { addDays, format, formatISO, setHours, setMinutes, startOfWeek } from "date-fns";
import type { SkydarkDataState } from "../hooks/useSkydarkData";
import type { CalendarEvent } from "../types/calendar";
import type { FamilyMember } from "../types/calendar";
import type { SkydarkList, SkydarkListItem, SkydarkPhoto, SkydarkTask } from "../lib/skyDarkApi";

const CAL = {
  ahead: "calendar.logan_work_ahead",
  console: "calendar.logan_work_cornelis",
  kaylee: "calendar.kaylee_work",
  family: "calendar.family",
} as const;

function weekSlot(dayIndex: number, hour: number, minute: number): string {
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 0 });
  const d = addDays(weekStart, dayIndex);
  return formatISO(setMinutes(setHours(d, hour), minute));
}

function buildDemoEvents(): CalendarEvent[] {
  return [
    {
      id: "demo-1",
      title: "Design team sync",
      start_time: weekSlot(1, 9, 30),
      end_time: weekSlot(1, 11, 30),
      external_source: CAL.ahead,
      calendar_id: [CAL.ahead],
    },
    {
      id: "demo-2",
      title: "Focus block",
      start_time: weekSlot(2, 10, 0),
      end_time: weekSlot(2, 12, 0),
      external_source: CAL.console,
      calendar_id: [CAL.console],
    },
    {
      id: "demo-3",
      title: "School pickup",
      start_time: weekSlot(3, 15, 0),
      end_time: weekSlot(3, 15, 45),
      external_source: CAL.kaylee,
      calendar_id: [CAL.kaylee],
    },
    {
      id: "demo-4",
      title: "Family dinner",
      start_time: weekSlot(5, 18, 0),
      end_time: weekSlot(5, 19, 30),
      external_source: CAL.family,
      calendar_id: [CAL.family],
    },
    {
      id: "demo-5",
      title: "All-day: Team offsite",
      start_time: `${format(addDays(startOfWeek(new Date(), { weekStartsOn: 0 }), 4), "yyyy-MM-dd")}T00:00:00`,
      all_day: true,
      external_source: CAL.ahead,
      calendar_id: [CAL.ahead],
    },
    {
      id: "demo-6",
      title: "Dentist",
      start_time: weekSlot(0, 13, 0),
      end_time: weekSlot(0, 13, 45),
      external_source: CAL.family,
      calendar_id: [CAL.family],
    },
    {
      id: "demo-7",
      title: "Budget review",
      start_time: weekSlot(2, 14, 0),
      end_time: weekSlot(2, 15, 0),
      external_source: CAL.console,
      calendar_id: [CAL.console],
    },
    {
      id: "demo-8",
      title: "Soccer practice",
      start_time: weekSlot(6, 16, 0),
      end_time: weekSlot(6, 17, 30),
      external_source: CAL.kaylee,
      calendar_id: [CAL.kaylee],
    },
    {
      id: "demo-9",
      title: "Museum trip",
      start_time: weekSlot(4, 16, 0),
      end_time: weekSlot(4, 17, 0),
      external_source: CAL.kaylee,
      calendar_id: [CAL.kaylee],
    },
    {
      id: "demo-10",
      title: "Piano lesson",
      start_time: weekSlot(4, 17, 15),
      end_time: weekSlot(4, 18, 0),
      external_source: CAL.family,
      calendar_id: [CAL.family],
    },
    {
      id: "demo-11",
      title: "Soccer pickup",
      start_time: weekSlot(4, 18, 0),
      end_time: weekSlot(4, 18, 30),
      external_source: CAL.kaylee,
      calendar_id: [CAL.kaylee],
    },
    {
      id: "demo-12",
      title: "Family movie night",
      start_time: weekSlot(4, 19, 0),
      end_time: weekSlot(4, 21, 0),
      external_source: CAL.family,
      calendar_id: [CAL.family],
    },
    {
      id: "demo-13",
      title: "Standup",
      start_time: weekSlot(2, 9, 0),
      end_time: weekSlot(2, 9, 30),
      external_source: CAL.ahead,
      calendar_id: [CAL.ahead],
    },
  ];
}

const DEMO_MEMBERS: FamilyMember[] = [
  { id: "1", name: "Logan", color: "#C8E6F5", initial: "L" },
  { id: "2", name: "Kaylee", color: "#FFD4D4", initial: "K" },
  { id: "3", name: "Kittrick", color: "#C8F5E8", initial: "Ki" },
];

const DEMO_TASKS: SkydarkTask[] = [
  {
    id: "dt1",
    title: "Load dishwasher",
    assignee_id: "1",
    frequency: "daily",
    category: "chores",
    points: 5,
  },
  {
    id: "dt2",
    title: "Litter box",
    assignee_id: "2",
    frequency: "daily",
    points: 3,
  },
  {
    id: "dt3",
    title: "Put away laundry",
    assignee_id: "3",
    frequency: "daily",
    points: 10,
    completed_date: new Date().toISOString().slice(0, 10),
  },
];

/** Gradient "scenes" as SVG data URLs so Photos / Sleep mode work in demo without HA media. */
function demoScene(top: string, mid: string, bottom: string, sun: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/>` +
    `<stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
    `<rect width="1600" height="1000" fill="url(#g)"/><circle cx="1150" cy="560" r="130" fill="${sun}" opacity=".9"/>` +
    `<path d="M0 760 Q400 640 800 740 T1600 700 V1000 H0Z" fill="${bottom}" opacity=".85"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_PHOTOS: SkydarkPhoto[] = [
  { id: "dp1", file_path: demoScene("#1e3a8a", "#f97316", "#7c2d12", "#fde68a"), caption: "Sunset" },
  { id: "dp2", file_path: demoScene("#0ea5e9", "#bae6fd", "#166534", "#fef9c3"), caption: "Meadow" },
  { id: "dp3", file_path: demoScene("#312e81", "#a78bfa", "#1e1b4b", "#e0e7ff"), caption: "Dusk" },
  { id: "dp4", file_path: demoScene("#064e3b", "#34d399", "#022c22", "#ecfccb"), caption: "Forest" },
  { id: "dp5", file_path: demoScene("#7f1d1d", "#fb7185", "#4c0519", "#ffe4e6"), caption: "Sunrise" },
  { id: "dp6", file_path: demoScene("#0c4a6e", "#67e8f9", "#134e4a", "#ffffff"), caption: "Lake" },
];

const DEMO_LISTS: SkydarkList[] = [
  { id: "dl1", name: "Groceries", color: "#3B9BBF", owner_id: "1", list_type: "shopping" },
];

const DEMO_LIST_ITEMS: Record<string, SkydarkListItem[]> = {
  dl1: [
    { id: "li1", list_id: "dl1", content: "Milk", completed: 0, sort_order: 0 },
    { id: "li2", list_id: "dl1", content: "Bread", completed: 1, sort_order: 1 },
  ],
};

/** Settings merged in demo so remote toggles / colors match sample events. */
const DEMO_APP_SETTINGS: Record<string, unknown> = {
  remoteCalendarColors: {
    [CAL.ahead]: "#ea580c",
    [CAL.console]: "#7c3aed",
    [CAL.kaylee]: "#16a34a",
    [CAL.family]: "#2563eb",
  },
  remoteCalendarLabels: {
    [CAL.ahead]: "Work — Ahead",
    [CAL.console]: "Work — Console",
    [CAL.kaylee]: "Kaylee — Work",
    [CAL.family]: "Family",
  },
  showTopWeeklyForecast: false,
  calendarPreviewCameras: ["camera.demo_back_yard"],
};

/**
 * Full SkyDark payload for local UI review without Home Assistant.
 * `connection` stays null so writes are skipped in AppContext / views.
 */
export function buildDemoSkydarkState(): SkydarkDataState {
  return {
    connection: null,
    events: buildDemoEvents(),
    tasks: DEMO_TASKS,
    lists: DEMO_LISTS,
    listItems: DEMO_LIST_ITEMS,
    familyMembers: DEMO_MEMBERS,
    config: { family_name: "Demo family (local preview)" },
    appSettings: DEMO_APP_SETTINGS,
    pointsByMember: { "1": 120, "2": 45, "3": 30 },
    rewards: [],
    loading: false,
    error: null,
    warning: null,
  };
}
