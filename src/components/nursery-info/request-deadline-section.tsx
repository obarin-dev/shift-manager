"use client";

import { useEffect, useState } from "react";
import { apiFetch, UnauthorizedError } from "@/lib/api-fetch";
import { MAX_REQUEST_DEADLINE_DAY } from "@/lib/request-deadline";

type DeadlineResponse = { data?: { deadline_day: number | null } };

const DAY_OPTIONS = Array.from({ length: MAX_REQUEST_DEADLINE_DAY }, (_, index) => index + 1);

export function RequestDeadlineSection({ readOnly = false }: { readOnly?: boolean }) {
  /** undefined は読み込み中、null は「決めない」 */
  const [savedDay, setSavedDay] = useState<number | null | undefined>(undefined);
  const [draftDay, setDraftDay] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const response = await apiFetch("/api/nursery/request-deadline");
        const body = (await response.json()) as DeadlineResponse;
        if (!response.ok || !body.data) throw new Error("load_failed");
        if (!active) return;
        setSavedDay(body.data.deadline_day);
        setDraftDay(body.data.deadline_day);
      } catch (error) {
        if (!active || error instanceof UnauthorizedError) return;
        setMessage("締切日の読み込みに失敗しました。");
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    setMessage("");
    try {
      const response = await apiFetch("/api/nursery/request-deadline", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deadline_day: draftDay }),
      });
      const body = (await response.json()) as DeadlineResponse;
      if (!response.ok || !body.data) throw new Error("save_failed");
      setSavedDay(body.data.deadline_day);
      setDraftDay(body.data.deadline_day);
      setMessage("締切日を保存しました。");
    } catch (error) {
      if (error instanceof UnauthorizedError) return;
      setMessage("締切日の保存に失敗しました。");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="classes-panel" aria-label="希望の締切日">
      <p style={{ margin: "0 0 12px", color: "var(--muted)", fontWeight: 600 }}>
        翌月分の希望を、毎月何日までに集めるかを決めます。ホームの「次にやること」の案内に使います。締切を過ぎても、職員は希望を出せます。
      </p>

      {savedDay === undefined ? (
        message ? null : <p className="classes-panel__count">読み込み中…</p>
      ) : readOnly ? (
        <p style={{ margin: 0, fontWeight: 700 }}>
          {savedDay === null ? "決めていません" : `毎月 ${savedDay} 日`}
        </p>
      ) : (
        <div className="request-deadline">
          <label className="form-field">
            <span>締切日</span>
            <select
              value={draftDay ?? ""}
              onChange={(event) => {
                setMessage("");
                setDraftDay(event.target.value ? Number(event.target.value) : null);
              }}
            >
              <option value="">決めない</option>
              {DAY_OPTIONS.map((day) => (
                <option key={day} value={day}>
                  毎月 {day} 日
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary-button primary-button--compact"
            disabled={isSaving || draftDay === savedDay}
            onClick={() => void handleSave()}
            type="button"
          >
            {isSaving ? "保存中…" : "締切日を保存"}
          </button>
        </div>
      )}

      {message ? (
        <p role="status" style={{ margin: "12px 0 0", color: "var(--muted)", fontWeight: 700 }}>
          {message}
        </p>
      ) : null}
    </section>
  );
}
