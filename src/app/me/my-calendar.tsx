"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import type { PersonalSchedule } from "@/lib/data/personal-schedules";
import { dateRangeLabels, eachDate } from "@/lib/date-range";
import { cn } from "@/lib/utils";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const MONTHS_AHEAD = 11;

const dayLabel = (d: string) =>
  `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 (${DOW[new Date(`${d}T00:00:00Z`).getUTCDay()]})`;

// 내 일정 달력 — 안 되는 날을 직접 넣는다. 다른 사람에게는 제목 없이 "바쁨"으로만 보인다.
export function MyCalendar({
  today,
  items: initial,
  confirmed,
}: {
  today: string;
  items: PersonalSchedule[];
  confirmed: { date: string; title: string }[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState(today);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [end, setEnd] = useState("");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const first = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + offset, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth() + 1;
  const key = `${y}-${String(m).padStart(2, "0")}`;
  const dates = Array.from(
    { length: new Date(Date.UTC(y, m, 0)).getUTCDate() },
    (_, i) => `${key}-${String(i + 1).padStart(2, "0")}`
  );

  const confirmedDates = new Set(confirmed.map((c) => c.date));
  const mine = new Set(items.flatMap((i) => eachDate(i.startDate, i.endDate)));
  const pickedMine = items.filter((i) => i.startDate <= picked && picked <= i.endDate);
  const pickedConfirmed = confirmed.filter((c) => c.date === picked);
  const locked = pickedConfirmed.length > 0;

  const pick = (d: string) => {
    setPicked(d);
    setEnd("");
    setError(null);
    if (confirmedDates.has(d)) setAdding(false);
  };

  const call = async (method: "POST" | "DELETE", body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me/schedule", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { item?: PersonalSchedule; error?: string };
      if (!res.ok) throw new Error(data.error);
      router.refresh();
      return data;
    } catch (e) {
      setError((e instanceof Error && e.message) || "저장하지 못했어요. 다시 해주세요.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !title.trim()) return;
    const r = await call("POST", { startDate: picked, endDate: end || picked, title, memo });
    if (!r?.item) return;
    const item = r.item;
    setItems((xs) => [...xs, item].sort((a, b) => a.startDate.localeCompare(b.startDate)));
    setTitle("");
    setMemo("");
    setEnd("");
    setAdding(false);
  };

  const remove = async (i: PersonalSchedule) => {
    if (busy || !window.confirm(`"${i.title}" 일정을 지울까요?`)) return;
    if (await call("DELETE", { id: i.id })) setItems((xs) => xs.filter((x) => x.id !== i.id));
  };

  const nav =
    "flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 ring-1 ring-neutral-200 transition-colors hover:text-neutral-900 disabled:opacity-25";

  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">내 일정 달력</h2>
      <p className="mt-1 text-sm text-neutral-500">
        안 되는 날을 넣어두세요. 다른 사람에게는 제목 없이 &quot;바쁨&quot;으로만 보여요.
      </p>
      <Card className="mt-3 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="이전 달" className={nav} disabled={offset === 0} onClick={() => setOffset((v) => v - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="font-bold tabular-nums" aria-live="polite">
            {y}년 {m}월
          </p>
          <button type="button" aria-label="다음 달" className={nav} disabled={offset === MONTHS_AHEAD} onClick={() => setOffset((v) => v + 1)}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1">
          {DOW.map((d) => (
            <span key={d} className="pb-1 text-center text-xs font-medium text-neutral-400">
              {d}
            </span>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, i) => (
            <span key={`e${i}`} />
          ))}
          {dates.map((d) => {
            const isConfirmed = confirmedDates.has(d);
            const isMine = mine.has(d);
            return (
              <button
                key={d}
                type="button"
                disabled={d < today}
                aria-pressed={picked === d}
                aria-label={`${dayLabel(d)}${isConfirmed ? ", 확정된 일정" : ""}${isMine ? ", 내 일정" : ""}`}
                onClick={() => pick(d)}
                className={cn(
                  "flex h-11 items-center justify-center rounded-lg text-sm font-medium tabular-nums transition-colors disabled:text-neutral-300",
                  isConfirmed
                    ? "bg-brand-500 text-white"
                    : isMine
                      ? "bg-neutral-900 text-white"
                      : "text-neutral-700 enabled:hover:bg-neutral-100",
                  picked === d && "ring-2 ring-brand-500 ring-offset-1"
                )}
              >
                {Number(d.slice(8))}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex gap-4 text-xs text-neutral-500">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-brand-500" /> 확정된 일정
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded bg-neutral-900" /> 내 일정
          </span>
        </div>

        {/* 고른 날 */}
        <div className="mt-4 border-t border-neutral-100 pt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-bold">{dayLabel(picked)}</p>
            {!adding && !locked && (
              <Button size="sm" type="button" onClick={() => setAdding(true)}>
                <Plus className="mr-1 h-4 w-4" /> 일정 넣기
              </Button>
            )}
          </div>
          {pickedConfirmed.map((c, i) => (
            <p key={i} className="mt-2 text-sm text-neutral-600">
              <b className="text-brand-600">확정</b> {c.title}
            </p>
          ))}
          {pickedMine.map((i) => (
            <div key={i.id} className="mt-2 flex items-start gap-2 rounded-lg bg-neutral-50 py-2 pl-3 pr-1">
              <div className="min-w-0 flex-1 py-1">
                <p className="break-words text-sm font-bold">{i.title}</p>
                <p className="mt-0.5 whitespace-pre-line break-words text-xs text-neutral-500">
                  {dateRangeLabels(eachDate(i.startDate, i.endDate)).join(", ")}
                  {i.memo ? ` · ${i.memo}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(i)}
                disabled={busy}
                aria-label={`${i.title} 지우기`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          {!adding && !pickedMine.length && !locked && (
            <p className="mt-2 text-sm text-neutral-400">넣어둔 일정이 없어요.</p>
          )}
          {locked && (
            <p className="mt-2 text-xs text-neutral-500">확정된 일정이 있는 날에는 내 일정을 넣을 수 없어요.</p>
          )}

          {adding && (
            <form onSubmit={add} className="mt-3 space-y-3">
              <div>
                <Label htmlFor="ps-title">제목 (나만 보여요)</Label>
                <Input id="ps-title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="예: 다른 촬영, 학원" />
              </div>
              <div>
                <Label htmlFor="ps-end">언제까지 (하루면 비워두세요)</Label>
                <Input id="ps-end" type="date" value={end} min={picked} onChange={(e) => setEnd(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="ps-memo">메모 (선택, 나만 보여요)</Label>
                <Input id="ps-memo" value={memo} maxLength={300} onChange={(e) => setMemo(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAdding(false)}>
                  취소
                </Button>
                <Button type="submit" disabled={busy || !title.trim()}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "넣기"}
                </Button>
              </div>
            </form>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm font-medium text-red-600">
              {error}
            </p>
          )}
        </div>
      </Card>
    </section>
  );
}
