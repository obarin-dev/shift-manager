"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-fetch";
import type { NurseryCalendarEntry } from "@/lib/nursery-helpers";

/**
 * 指定日の行事・休園日を取得するフック。
 *
 * 取得に失敗した日は空配列として扱う（体制表そのものは行事が無くても描けるため、
 * ここでエラーを投げて画面全体を止めない）。
 */
export function useTodayEvents(dateKey: string) {
  const [todayEvents, setTodayEvents] = useState<NurseryCalendarEntry[]>([]);

  useEffect(() => {
    let active = true;

    const loadTodayEvents = async () => {
      try {
        const params = new URLSearchParams({ from: dateKey, to: dateKey });
        const response = await apiFetch(`/api/calendar-entries?${params.toString()}`, {
          cache: "no-store",
        });
        const body = (await response.json()) as { data?: NurseryCalendarEntry[] };
        if (!active) {
          return;
        }
        if (!response.ok || !body.data) {
          setTodayEvents([]);
          return;
        }
        setTodayEvents(body.data);
      } catch {
        if (active) {
          setTodayEvents([]);
        }
      }
    };

    void loadTodayEvents();
    return () => {
      active = false;
    };
  }, [dateKey]);

  return todayEvents;
}
