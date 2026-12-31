// 알림 생성 헬퍼 — 서버 API들이 이벤트 발생 시 notifications에 기록하고, 앱 푸시도 보낸다.
// 수신자 해석: 실계정 우선, 데모는 시드 역할 유저로 폴백.
//
// 푸시 규칙(1단계):
//  · 알림함에는 항상 기록한다. 푸시는 기록에 성공한 뒤에만 보낸다.
//  · 미선정·탈락처럼 실망스러운 소식은 알림함에만 남기고 휴대폰은 울리지 않는다(PUSH_SKIP).
//  · 같은 사람에게 같은 종류·같은 화면 알림이 10분 안에 또 오면(예: 채팅 연속 메시지)
//    알림함에는 남기되 푸시는 한 번만 보낸다.
//  · 푸시는 응답을 보낸 뒤(after) 보내서 API 속도에 영향이 없다. 실패해도 조용히 넘어간다.
//  · 발송 키(FIREBASE_SERVICE_ACCOUNT, APNS_*)가 없으면 push-native.ts 가 아무것도 보내지 않는다.
import { and, eq, gt, ne, or } from "drizzle-orm";
import { after } from "next/server";
import { getDb, schema } from "@/lib/db";
import { pushToUser } from "@/lib/push-native";

/** 알림함에만 남기고 푸시는 보내지 않는 종류 */
const PUSH_SKIP = new Set(["campaign_rejected", "casting_rejected"]);

/** 같은 종류·같은 화면 푸시를 다시 울리지 않는 시간 */
const PUSH_QUIET_MS = 10 * 60 * 1000;

export async function notify(
  userId: string | null | undefined,
  n: { type: string; title: string; body?: string; link?: string }
): Promise<void> {
  if (!userId) return;
  try {
    const db = getDb();
    const [row] = await db
      .insert(schema.notifications)
      .values({
        userId,
        type: n.type,
        title: n.title,
        body: n.body ?? null,
        link: n.link ?? null,
      })
      .returning({ id: schema.notifications.id });
    if (row?.id && !PUSH_SKIP.has(n.type)) schedulePush(userId, row.id, n);
  } catch (e) {
    console.error("[notify]", e);
  }
}

function schedulePush(
  userId: string,
  notificationId: string,
  n: { type: string; title: string; body?: string; link?: string }
) {
  const run = async () => {
    try {
      if (await pushedRecently(userId, notificationId, n)) return;
      await pushToUser(userId, {
        title: n.title,
        body: n.body ?? "",
        url: n.link && n.link.startsWith("/") ? n.link : "/",
        tag: n.type,
      });
    } catch (e) {
      console.error("[notify push]", (e as Error)?.message);
    }
  };
  try {
    after(run); // 요청 안: 응답 뒤에 보냄
  } catch {
    void run(); // 요청 밖(스크립트 등): 기다리지 않고 보냄
  }
}

/** 방금 기록한 알림 말고, 10분 안에 같은 종류·같은 화면 알림이 이미 있었는지 */
async function pushedRecently(
  userId: string,
  notificationId: string,
  n: { type: string; link?: string }
): Promise<boolean> {
  if (!n.link) return false;
  const db = getDb();
  const since = new Date(Date.now() - PUSH_QUIET_MS);
  const [prev] = await db
    .select({ id: schema.notifications.id })
    .from(schema.notifications)
    .where(
      and(
        eq(schema.notifications.userId, userId),
        eq(schema.notifications.type, n.type),
        eq(schema.notifications.link, n.link),
        gt(schema.notifications.createdAt, since),
        ne(schema.notifications.id, notificationId)
      )
    )
    .limit(1);
  return !!prev;
}

/** 관리자 전원 — 슈퍼관리자(role=admin)와 관리자 권한을 받은 사람(is_admin) */
export async function adminUserIds(): Promise<string[]> {
  try {
    const db = getDb();
    const rows = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(or(eq(schema.users.role, "admin"), eq(schema.users.isAdmin, true)));
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

/** 관리자 전원에게 알림(+푸시). 실패해도 호출한 일은 그대로 진행된다. */
export async function notifyAdmins(n: {
  type: string;
  title: string;
  body?: string;
  link?: string;
}): Promise<void> {
  for (const id of await adminUserIds()) await notify(id, n);
}

/** 역할별 데모 수신 유저 (시드) */
export async function demoUserForRole(
  role: "company" | "agency" | "artist"
): Promise<string | null> {
  try {
    const db = getDb();
    const [u] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.role, role))
      .limit(1);
    return u?.id ?? null;
  } catch {
    return null;
  }
}

/** 아티스트의 소속사 수신 유저 — 소유자 있으면 소유자, 없으면 시드 agency */
export async function agencyUserForArtist(
  artistId: string
): Promise<string | null> {
  try {
    const db = getDb();
    const [row] = await db
      .select({ ownerId: schema.agencies.ownerId })
      .from(schema.artists)
      .leftJoin(schema.agencies, eq(schema.artists.agencyId, schema.agencies.id))
      .where(eq(schema.artists.id, artistId))
      .limit(1);
    if (row?.ownerId) return row.ownerId;
  } catch {
    /* 폴백 */
  }
  return demoUserForRole("agency");
}
