/**
 * Single shared hook: HA WebSocket connection + all SkyDark domain data
 * with loading/error state and retry. Used by views and AppContext to sync from backend.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { buildDemoSkydarkState } from "../dev/demoSkydarkData";
import { getHAConnection, clearHAConnection } from "../lib/haConnection";
import { isSkydarkDemo } from "../lib/demoMode";
import type { Connection } from "home-assistant-js-websocket";
import {
  fetchAppSettings,
  fetchConfig,
  fetchEvents,
  fetchFamilyMembers,
  fetchLists,
  fetchTasks,
  fetchPoints,
  fetchRewards,
  eventToCalendarEvent,
  type SkydarkEvent,
  type SkydarkList,
  type SkydarkListItem,
  type SkydarkTask,
  type SkydarkReward,
} from "../lib/skyDarkApi";
import { formatLocalDate } from "../lib/calendarRange";
import type { CalendarEvent } from "../types/calendar";
import type { FamilyMember } from "../types/calendar";

const DEFAULT_EVENT_RANGE_DAYS = 60;
const DEFAULT_EVENT_PAST_DAYS = 35;

function defaultRangeStart(): string {
  return formatLocalDate(new Date(Date.now() - DEFAULT_EVENT_PAST_DAYS * 24 * 60 * 60 * 1000));
}

/** Convert a single promise to a settled result so one failing fetch cannot discard the rest. */
function settle<T>(promise: Promise<T>): Promise<PromiseSettledResult<T>> {
  return promise.then(
    (value) => ({ status: "fulfilled" as const, value }),
    (reason) => ({ status: "rejected" as const, reason }),
  );
}

export interface SkydarkDataState {
  connection: Connection | null;
  events: CalendarEvent[];
  tasks: SkydarkTask[];
  lists: SkydarkList[];
  listItems: Record<string, SkydarkListItem[]>;
  familyMembers: FamilyMember[];
  config: {
    family_name?: string;
    weather_entity?: string;
    panel_url?: string;
    remote_calendar_entities?: string[];
    calendar_preview_cameras?: string[];
  } | null;
  appSettings: Record<string, unknown> | null;
  pointsByMember: Record<string, number>;
  rewards: SkydarkReward[];
  loading: boolean;
  error: string | null;
  warning: string | null;
}

const initialState: SkydarkDataState = {
  connection: null,
  events: [],
  tasks: [],
  lists: [],
  listItems: {},
  familyMembers: [],
  config: null,
  appSettings: null,
  pointsByMember: {},
  rewards: [],
  loading: true,
  error: null,
  warning: null,
};

export function useSkydarkData(
  eventRangeDays: number = DEFAULT_EVENT_RANGE_DAYS,
): {
  data: SkydarkDataState;
  refetch: () => Promise<void>;
  refetchEvents: (startDate?: string, endDate?: string) => Promise<void>;
  refetchLists: () => Promise<void>;
} {
  const [data, setData] = useState<SkydarkDataState>(initialState);
  const [retryTick, setRetryTick] = useState(0);

  const load = useCallback(
    async (conn: Connection, startDate?: string, endDate?: string) => {
      const start = startDate ?? defaultRangeStart();
      const end =
        endDate ??
        formatLocalDate(new Date(Date.now() + eventRangeDays * 24 * 60 * 60 * 1000));
      const settled = await Promise.all([
        settle(fetchEvents(conn, start, end)),
        settle(fetchTasks(conn)),
        settle(fetchLists(conn)),
        settle(fetchFamilyMembers(conn)),
        settle(fetchConfig(conn)),
        settle(fetchAppSettings(conn)),
        settle(fetchPoints(conn)),
        settle(fetchRewards(conn)),
      ]);

      const failedCount = settled.filter((r) => r.status === "rejected").length;
      const allFailed = failedCount === settled.length;
      const failureMessage =
        failedCount > 0
          ? `${failedCount} data request${failedCount === 1 ? "" : "s"} failed to load.`
          : null;
      // A hard error only when nothing succeeded (e.g. connection went down
      // mid-flight); a partial failure is non-blocking and surfaces as a warning.
      const error = allFailed ? failureMessage : null;
      const warning = allFailed ? null : failureMessage;

      setData((prev) => {
        const [
          eventsRes,
          tasksRes,
          listsRes,
          familyRes,
          configRes,
          appSettingsRes,
          pointsRes,
          rewardsRes,
        ] = settled;

        const events: CalendarEvent[] =
          eventsRes.status === "fulfilled"
            ? (eventsRes.value.events ?? []).map((e: SkydarkEvent) => eventToCalendarEvent(e))
            : prev.events;
        const tasks =
          tasksRes.status === "fulfilled" ? tasksRes.value.tasks ?? [] : prev.tasks;
        const lists =
          listsRes.status === "fulfilled" ? listsRes.value.lists ?? [] : prev.lists;
        const listItems: Record<string, SkydarkListItem[]> =
          listsRes.status === "fulfilled" ? listsRes.value.list_items ?? {} : prev.listItems;
        const familyMembers: FamilyMember[] =
          familyRes.status === "fulfilled"
            ? Array.isArray(familyRes.value.family_members)
              ? familyRes.value.family_members
              : []
            : prev.familyMembers;

        let config = prev.config;
        if (configRes.status === "fulfilled") {
          const cfg = configRes.value.config ?? {};
          config = {
            panel_url: configRes.value.panel_url,
            family_name: (cfg as { family_name?: string }).family_name,
            weather_entity: (cfg as { weather_entity?: string }).weather_entity,
            remote_calendar_entities: (cfg as { remote_calendar_entities?: string[] }).remote_calendar_entities,
            calendar_preview_cameras: (cfg as { calendar_preview_cameras?: string[] }).calendar_preview_cameras,
          };
        }

        const appSettings =
          appSettingsRes.status === "fulfilled"
            ? appSettingsRes.value.settings && typeof appSettingsRes.value.settings === "object"
              ? appSettingsRes.value.settings
              : {}
            : prev.appSettings;

        const pointsByMember =
          pointsRes.status === "fulfilled"
            ? pointsRes.value.points_by_member ?? {}
            : prev.pointsByMember;
        const rewards =
          rewardsRes.status === "fulfilled" ? rewardsRes.value.rewards ?? [] : prev.rewards;

        return {
          ...prev,
          connection: conn,
          events,
          tasks,
          lists,
          listItems,
          familyMembers,
          config,
          appSettings,
          pointsByMember,
          rewards,
          loading: false,
          error,
          warning,
        };
      });
    },
    [eventRangeDays],
  );

  const refetch = useCallback(async () => {
    if (isSkydarkDemo) {
      setData(buildDemoSkydarkState());
      return;
    }
    let conn: Connection | null = null;
    try {
      conn = await getHAConnection();
      setData((prev) => ({ ...prev, connection: conn }));
      await load(conn);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Failed to load data";
      setData((prev) => ({
        ...prev,
        ...(conn ? { connection: conn } : {}),
        error: message,
        warning: null,
      }));
    }
  }, [load]);

  const refetchEvents = useCallback(
    async (startDate?: string, endDate?: string) => {
      if (isSkydarkDemo) return;
      const conn = data.connection;
      if (!conn) return;
      try {
        const start = startDate ?? defaultRangeStart();
        const end =
          endDate ??
          formatLocalDate(new Date(Date.now() + eventRangeDays * 24 * 60 * 60 * 1000));
        const res = await fetchEvents(conn, start, end);
        const events = (res.events ?? []).map((e: SkydarkEvent) =>
          eventToCalendarEvent(e),
        );
        setData((prev) => ({ ...prev, events }));
      } catch {
        // keep previous events on partial failure
      }
    },
    [data.connection, eventRangeDays],
  );

  const refetchLists = useCallback(async () => {
    if (isSkydarkDemo) return;
    const conn = data.connection;
    if (!conn) return;
    try {
      const listsRes = await fetchLists(conn);
      const listItems: Record<string, SkydarkListItem[]> =
        listsRes.list_items ?? {};
      setData((prev) => ({
        ...prev,
        lists: listsRes.lists ?? [],
        listItems,
      }));
    } catch {
      // keep previous lists on partial failure
    }
  }, [data.connection]);

  // Auto-retry on error: clears stale connection and retries with exponential backoff.
  // Resets when error clears so subsequent failures start fresh.
  // retryTick re-arms the timer when a retry fails with the same error message
  // (without it the effect deps would not change and retries would stop).
  const retryCountRef = useRef(0);
  useEffect(() => {
    if (!data.error) {
      retryCountRef.current = 0;
      return;
    }
    if (isSkydarkDemo) return;
    const delay = Math.min(15_000 * Math.pow(1.5, retryCountRef.current), 60_000);
    const timer = setTimeout(() => {
      retryCountRef.current++;
      clearHAConnection();
      void refetch().finally(() => setRetryTick((t) => t + 1));
    }, delay);
    return () => clearTimeout(timer);
  }, [data.error, refetch, retryTick]);

  useEffect(() => {
    if (isSkydarkDemo) {
      setData(buildDemoSkydarkState());
      return;
    }
    let cancelled = false;
    (async () => {
      let conn: Connection | null = null;
      setData((prev) => ({ ...prev, loading: true, error: null, warning: null }));
      try {
        conn = await getHAConnection();
        if (cancelled) return;
        // Core HA WebSocket is ready — expose it immediately so views using
        // `get_states` (cameras, etc.) work even if SkyDark-specific fetch fails.
        setData((prev) => ({ ...prev, connection: conn }));
        await load(conn);
      } catch (e) {
        if (cancelled) return;
        const message = e instanceof Error ? e.message : "Failed to connect";
        setData((prev) => ({
          ...prev,
          loading: false,
          ...(conn ? { connection: conn } : {}),
          error: message,
          warning: null,
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  return { data, refetch, refetchEvents, refetchLists };
}
