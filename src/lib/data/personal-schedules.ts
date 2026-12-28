// 개인 일정 — 아티스트가 직접 넣는 "안 되는 날".
//  · 제목·메모는 본인만 본다. 밖으로는 날짜가 "바쁨"이라는 사실만 나간다.
//  · 확정된 일정(데일리 시트·수락된 섭외)과 겹치는 날짜에는 넣을 수 없다.
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { todayKST } from "@/lib/date";
import { eachDate } from "@/lib/date-range";

export interface PersonalSchedule {
  id: string;
  startDate: string;
  endDate: string;
  title: string;
  memo: string | null;
}

const LIMIT_DAYS = 60; // 한 번에 넣는 최대 기간
const LIMIT_ROWS = 100; // 앞으로의 일정 최대 개수

export async function listPersonalSchedules(artistId: string): Promise<PersonalSchedule[]> {
  const t = schema.personalSchedules;
  return getDb()
    .select({ id: t.id, startDate: t.startDate, endDate: t.endDate, title: t.title, memo: t.memo })
    .from(t)
    .where(and(eq(t.artistId, artistId), gte(t.endDate, todayKST())))
    .orderBy(asc(t.startDate));
}

/** 확정된 날 — 데일리 시트와 수락된 섭외. artistId → 날짜 집합 */
async function confirmedMap(artistIds: string[]): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  if (!artistIds.length) return out;
  const db = getDb();
  const today = todayKST();
  const [days, bookings] = await Promise.all([
    db
      .select({ artistId: schema.daySchedules.artistId, date: schema.daySchedules.date })
      .from(schema.daySchedules)
      .where(and(inArray(schema.daySchedules.artistId, artistIds), gte(schema.daySchedules.date, today))),
    db
      .select({ artistId: schema.bookingRequests.artistId, date: schema.bookingRequests.eventDate })
      .from(schema.bookingRequests)
      .where(
        and(
          inArray(schema.bookingRequests.artistId, artistIds),
          eq(schema.bookingRequests.status, "accepted"),
          gte(schema.bookingRequests.eventDate, today)
        )
      ),
  ]);
  for (const r of [...days, ...bookings]) {
    if (!r.date) continue;
    if (!out.has(r.artistId)) out.set(r.artistId, new Set());
    out.get(r.artistId)!.add(r.date);
  }
  return out;
}

export async function listConfirmedDates(artistId: string): Promise<string[]> {
  return [...((await confirmedMap([artistId])).get(artistId) ?? [])].sort();
}

/** 여러 아티스트의 안 되는 날(제목 없이 날짜만) — 공고 담당자 화면용 */
export async function busyDatesFor(artistIds: string[]): Promise<Map<string, string[]>> {
  const ids = [...new Set(artistIds)];
  if (!ids.length) return new Map();
  const today = todayKST();
  const [merged, personal, marked] = await Promise.all([
    confirmedMap(ids),
    getDb()
      .select({
        artistId: schema.personalSchedules.artistId,
        startDate: schema.personalSchedules.startDate,
        endDate: schema.personalSchedules.endDate,
      })
      .from(schema.personalSchedules)
      .where(and(inArray(schema.personalSchedules.artistId, ids), gte(schema.personalSchedules.endDate, today))),
    getDb()
      .select({ artistId: schema.schedules.artistId, date: schema.schedules.date })
      .from(schema.schedules)
      .where(
        and(
          inArray(schema.schedules.artistId, ids),
          eq(schema.schedules.availability, "busy"),
          gte(schema.schedules.date, today)
        )
      ),
  ]);
  const add = (id: string, d: string) => {
    if (d < today) return;
    if (!merged.has(id)) merged.set(id, new Set());
    merged.get(id)!.add(d);
  };
  for (const p of personal) for (const d of eachDate(p.startDate, p.endDate)) add(p.artistId, d);
  for (const m of marked) add(m.artistId, m.date);
  return new Map([...merged].map(([id, s]) => [id, [...s].sort()]));
}

export async function addPersonalSchedule(
  artistId: string,
  input: { startDate: string; endDate: string; title: string; memo: string }
): Promise<{ ok: true; item: PersonalSchedule } | { ok: false; error: string }> {
  const { startDate, endDate } = input;
  const title = input.title.trim().slice(0, 60);
  if (!title) return { ok: false, error: "일정 제목을 적어주세요" };
  const days = eachDate(startDate, endDate, LIMIT_DAYS + 1);
  if (!days.length) return { ok: false, error: "날짜를 다시 확인해 주세요" };
  if (days.length > LIMIT_DAYS)
    return { ok: false, error: `한 번에 ${LIMIT_DAYS}일까지 넣을 수 있어요` };
  if (startDate < todayKST()) return { ok: false, error: "지난 날짜에는 넣을 수 없어요" };

  const confirmed = new Set(await listConfirmedDates(artistId));
  const clash = days.find((d) => confirmed.has(d));
  if (clash)
    return {
      ok: false,
      error: `${Number(clash.slice(5, 7))}월 ${Number(clash.slice(8))}일은 확정된 일정이 있어서 넣을 수 없어요`,
    };

  const db = getDb();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.personalSchedules)
    .where(and(eq(schema.personalSchedules.artistId, artistId), gte(schema.personalSchedules.endDate, todayKST())));
  if (n >= LIMIT_ROWS) return { ok: false, error: `일정은 ${LIMIT_ROWS}개까지 넣을 수 있어요` };

  const t = schema.personalSchedules;
  const [item] = await db
    .insert(t)
    .values({ artistId, startDate, endDate, title, memo: input.memo.trim().slice(0, 300) || null })
    .returning({ id: t.id, startDate: t.startDate, endDate: t.endDate, title: t.title, memo: t.memo });
  return { ok: true, item };
}

export async function removePersonalSchedule(artistId: string, id: string): Promise<boolean> {
  const rows = await getDb()
    .delete(schema.personalSchedules)
    .where(and(eq(schema.personalSchedules.id, id), eq(schema.personalSchedules.artistId, artistId)))
    .returning({ id: schema.personalSchedules.id });
  return rows.length > 0;
}
