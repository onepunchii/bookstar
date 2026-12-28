import { signOut } from "@/auth";
import { DeleteAccountButton } from "@/components/delete-account-button";
import { getPublicArtistById, getPublicArtistBySlug } from "@/lib/data/artists";
import { getSessionArtistId, getSessionUser } from "@/lib/data/session";
import { getDaySchedulesByArtist } from "@/lib/data/day-schedules";
import { getLeaves } from "@/lib/data/leaves";
import { getT } from "@/lib/i18n/server";
import { LogOut } from "lucide-react";
import { listConfirmedDates, listPersonalSchedules } from "@/lib/data/personal-schedules";
import { todayKST } from "@/lib/date";
import { MyCalendar } from "./my-calendar";
import { MySchedule } from "./my-schedule";

// 데모 아티스트(정하늘=haneul) 기준. 실 인증 연동 시 세션 아티스트로 교체.
export default async function MePage() {
  const { t } = await getT();
  const [sessionArtistId, user] = await Promise.all([
    getSessionArtistId(),
    getSessionUser(),
  ]);
  const artist = sessionArtistId
    ? await getPublicArtistById(sessionArtistId)
    : await getPublicArtistBySlug("haneul"); // 미가입=데모(정하늘)
  const [schedules, allLeaves, personal, confirmedDates] = await Promise.all([
    artist ? getDaySchedulesByArtist(artist.id) : Promise.resolve([]),
    getLeaves(),
    sessionArtistId ? listPersonalSchedules(sessionArtistId) : null,
    sessionArtistId ? listConfirmedDates(sessionArtistId) : [],
  ]);
  const myLeaves = artist
    ? allLeaves.filter((l) => l.artistId === artist.id)
    : [];
  return (
    <>
      <MySchedule
        schedules={schedules}
        artistName={artist?.name ?? "정하늘"}
        leaves={myLeaves}
        calendar={
          personal && (
            <MyCalendar
              today={todayKST()}
              items={personal}
              confirmed={confirmedDates.map((date) => ({
                date,
                title: schedules.find((s) => s.date === date)?.title ?? "확정된 섭외",
              }))}
            />
          )
        }
      />
      {user && (
        <div className="mx-auto max-w-2xl px-4 pb-10 sm:px-6">
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
            className="mt-2"
          >
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-neutral-100 px-6 py-3 text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-900"
            >
              <LogOut className="h-4 w-4" /> {t("common.logout")}
            </button>
          </form>
          <DeleteAccountButton />
        </div>
      )}
    </>
  );
}
