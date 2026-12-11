// 관리자 · 가입자 상세 — 전체 유저, 유입·연락처·이메일.
import { getAdminUsers, requireAdmin } from "@/lib/data/admin";
import { AdminGate } from "../admin-gate";
import { AdminToggle } from "./admin-toggle";
import {
  AdminPageHeader,
  AdminTable,
  fmtDateTime,
  Pill,
  ROLE_LABEL,
  Td,
  Th,
} from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "관리자 · 가입자" };

export default async function AdminUsersPage() {
  const me = await requireAdmin();
  if (!me) return <AdminGate />;
  const users = await getAdminUsers();
  const adminCount = users.filter((u) => u.role === "admin" || u.isAdmin).length;

  return (
    <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
      <AdminPageHeader
        title="가입자"
        count={users.length}
        desc={
          me.isSuper
            ? `카카오 로그인으로 유입된 실계정과 시드 계정 전체입니다. 관리자 ${adminCount}명 — 슈퍼관리자만 관리자를 지정·회수할 수 있어요.`
            : `카카오 로그인으로 유입된 실계정과 시드 계정 전체입니다. 관리자 ${adminCount}명.`
        }
      />
      <AdminTable
        minWidth={me.isSuper ? 840 : 760}
        head={
          <>
            <Th>이름</Th>
            <Th>역할</Th>
            <Th>구분</Th>
            <Th>회사</Th>
            <Th>연락처</Th>
            <Th>유입</Th>
            <Th>가입일</Th>
            <Th>관리자</Th>
          </>
        }
      >
        {users.map((u) => (
          <tr key={u.id}>
            <Td className="font-medium">{u.name}</Td>
            <Td>
              <Pill tone={u.role === "admin" ? "brand" : "neutral"}>
                {u.role === "admin" ? "슈퍼관리자" : (ROLE_LABEL[u.role] ?? u.role)}
              </Pill>
            </Td>
            <Td className="text-xs text-white/55">
              {u.accountType === "business"
                ? "기업"
                : u.accountType === "personal"
                  ? "개인"
                  : "—"}
            </Td>
            <Td className="text-xs text-white/70">{u.company ?? "—"}</Td>
            <Td className="text-xs text-white/60">
              {u.phone ?? u.email ?? "—"}
            </Td>
            <Td>
              {u.kakaoId ? (
                <span className="text-xs font-semibold text-brand-400">
                  카카오
                </span>
              ) : (
                <span className="text-xs text-white/40">시드</span>
              )}
            </Td>
            <Td className="text-xs tabular-nums text-white/50">
              {fmtDateTime(u.createdAt)}
            </Td>
            <Td>
              {u.role === "admin" ? (
                <span className="text-xs text-white/40">—</span>
              ) : me.isSuper && u.id !== me.id ? (
                <div className="flex items-center gap-2">
                  {u.isAdmin && <Pill tone="brand">관리자</Pill>}
                  <AdminToggle userId={u.id} name={u.name} isAdmin={u.isAdmin} />
                </div>
              ) : u.isAdmin ? (
                <Pill tone="brand">관리자</Pill>
              ) : (
                <span className="text-xs text-white/40">—</span>
              )}
            </Td>
          </tr>
        ))}
      </AdminTable>
    </div>
  );
}
