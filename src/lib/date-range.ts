// 날짜 범위 계산 — YYYY-MM-DD 문자열만 다룬다(시간대 영향 없음). 서버·화면 공용.
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function nextDate(d: string): string {
  return new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function isDate(d: string): boolean {
  if (!DATE.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  // 2월 31일 같은 값은 다른 날로 넘어가므로 되돌려 비교한다
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

/** 시작~끝 날짜 목록. 잘못된 날짜·거꾸로 된 범위는 빈 목록 */
export function eachDate(start: string, end: string, max = 400): string[] {
  if (!isDate(start) || !isDate(end) || end < start) return [];
  const out: string[] = [];
  for (let d = start; d <= end && out.length < max; d = nextDate(d)) out.push(d);
  return out;
}

/** 이어진 날짜를 묶어 "1/3, 1/5~1/7" 처럼 — 정렬된 목록을 받는다 */
export function dateRangeLabels(dates: string[]): string[] {
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  const out: string[] = [];
  for (let i = 0; i < dates.length; ) {
    let j = i;
    while (j + 1 < dates.length && dates[j + 1] === nextDate(dates[j])) j++;
    out.push(i === j ? md(dates[i]) : `${md(dates[i])}~${md(dates[j])}`);
    i = j + 1;
  }
  return out;
}
