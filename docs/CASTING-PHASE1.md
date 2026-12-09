# 캐스팅 1단계 — 모집 공고 게시판 (설계)

작성 2026-12-09 · 상태: 설계안(승인 대기)

## 한 줄 요약

이미 있는 **오픈 캠페인(역방향 캐스팅)** 을 넓힌다. 새로 만들지 않는다.
지금은 "광고주가 올리고 → 소속사가 지원 → 1명 선정"뿐인데, 이걸
**"누구나 올리고 → 배우·모델·스태프가 지원 → 역할별로 여러 명 선정"** 으로 바꾼다.

## 지금 있는 것 vs 바꿀 것

| 항목 | 지금 (campaigns) | 1단계 후 |
|---|---|---|
| 올리는 사람 | 광고주(company)만 | 로그인한 누구나 — 광고주·제작사·극단·독립/학생 팀 |
| 보는 곳 | 소속사 콘솔 `/agency/campaigns` (로그인) | **공개 게시판 `/casting`** + 상세 `/casting/[id]` (검색 노출) |
| 모집 단위 | 공고 1개 = 1명 선정 | 공고 1개 안에 **역할 여러 개** (예: 주연 남 30대 1명, 조연 여 20대 2명) |
| 지원자 | 소속사 소유 아티스트 | 그대로 + **1인 프로필(솔로 소속사)** 배우도 지원 — 이미 있는 구조라 추가 개발 적음 |
| 지원서 | 제안 메시지·견적 | 그대로 + 기존 프로필(`/p/슬러그`)·컴카드가 곧 지원서 |
| 분야 | 유튜브 협업·행사 MC·광고 촬영… | + 영화·드라마·웹드라마·광고·뮤직비디오·연극·뮤지컬·유튜브 |

## 데이터 구조

원칙: 기존 테이블에 컬럼 추가 + 새 테이블 1개. 기존 광고주 캠페인은 그대로 동작.

### campaigns (컬럼 추가)

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `kind` | text, 기본 `brand` | `brand`(기존 광고주 섭외) / `casting`(새 모집 공고) |
| `poster_type` | text | `company` 광고주 · `production` 제작사 · `theater` 극단 · `indie` 독립/학생 |
| `genre` | text | film · drama · webdrama · ad · mv · theater · musical · youtube |
| `pay_type` | text | `paid` 유급 · `negotiable` 협의 · `unpaid` 무페이 |
| `shoot_dates` | text | 촬영·공연 일정 (자유 입력, "1월 둘째 주 3회차") |
| `is_public` | boolean, 기본 true | 공개 게시판 노출 여부 |

`company_user_id` 는 이름은 그대로 두고 "작성자"로 의미만 넓힌다(마이그레이션 최소화).

### campaign_roles (새 테이블)

| 컬럼 | 타입 | 설명 |
|---|---|---|
| `id` | uuid | |
| `campaign_id` | uuid → campaigns | |
| `title` | text | "주연 — 민준 역" |
| `role_type` | text | `actor` 배우 · `model` 모델 · `staff` 스태프 · `other` |
| `gender` | text, null | 무관이면 null |
| `age_min` / `age_max` | integer, null | 만 나이 — 아티스트 `birth_year` 로 매칭 |
| `height_min` / `height_max` | integer, null | 아티스트 `height_cm` 매칭 |
| `headcount` | integer, 기본 1 | 모집 인원 |
| `fee` | integer, null | 만원, 회당/총액은 `fee_unit` |
| `fee_unit` | text | `total` · `per_session` |
| `description` | text | 캐릭터 설명 |
| `filled` | integer, 기본 0 | 확정 인원 (headcount 도달 시 역할 마감) |

### campaign_applications (컬럼 추가)

- `role_id` uuid → campaign_roles, **null 허용**(기존 brand 지원 호환)
- 유니크 인덱스를 `(campaign_id, artist_id)` → `(campaign_id, role_id, artist_id)` 로 변경
  — 한 사람이 같은 공고의 다른 역할에 각각 지원 가능
- 상태(applied → shortlisted → selected / rejected / withdrawn)는 **그대로 재사용**

## 화면

1. **`/casting` 공개 게시판** (비로그인 열람)
   - 필터: 분야 · 역할(배우/모델/스태프) · 성별 · 나이대 · 지역 · 페이(유급만 보기)
   - 카드: 제목 · 작성자 유형 뱃지(인증 시 ✓) · 분야 · 마감 D-day · 페이 표시
   - 로그인 + 프로필이 있으면 **"내 조건에 맞는 공고"** 정렬 (성별·나이·키·지역 일치)
2. **`/casting/[id]` 공고 상세**
   - 작품 소개 · 일정 · 장소 · 역할 목록(역할별 조건·출연료·남은 인원)
   - 역할마다 [지원하기] → 로그인 → 내 프로필(또는 소속 아티스트) 선택 → 한 줄 메시지
   - SEO: 공고별 메타데이터 + OG 카드(카톡 공유), sitemap 포함
3. **`/casting/new` 공고 작성** (로그인)
   - 1단계 작품 정보 → 2단계 역할 추가(여러 개) → 3단계 미리보기·등록
   - 기존 `new-campaign-panel` 을 확장
4. **공고 관리** — 기존 `/requests/campaigns/[id]` 를 역할별 탭으로
   - 지원자 카드에 프로필 사진·나이·키·대표 작품 바로 표시 → 후보/선정/미선정
   - 선정 시 기존처럼 메시지 스레드 생성(부킹 전환은 brand 공고만)

## 신뢰·안전 규칙 (1단계부터 적용)

- **페이 필수 선택**: 유급/협의/무페이 중 반드시 고름. 무페이는 카드에 회색 "무페이" 표시, 유급만 보기 필터 기본 노출
- **미성년자 역할**(age_max < 19): 공고 작성 시 보호자 동의 안내 체크 필수, 지원 시 보호자 동의 체크
- **신고 버튼**: 기존 `content_reports` 재사용 — 공고 단위 신고
- **작성자 인증 뱃지**: 기존 소속사 인증(`verified`) 흐름을 제작사·극단에도 열기
- **연락처 노출 금지**: 공고 본문 전화번호·카톡ID 자동 가림 → 메시지는 앱 안에서

## 만드는 순서 (한 번에 하나씩, 단계마다 확인)

1. DB 마이그레이션 (컬럼 추가 + `campaign_roles`) — **운영 DB 변경이라 실행 전 확인 필요**
2. 데이터 함수(`lib/data/campaigns.ts`) 확장 + API
3. `/casting` 공개 게시판 + 상세
4. 공고 작성 폼(역할 여러 개)
5. 지원 흐름(역할 선택) + 관리 화면 역할 탭
6. 신뢰 규칙 · SEO · i18n(한국어 먼저, 나머지 언어는 후속)

## 1단계에서 하지 않는 것

- 제작자·스태프 **전용 역할(role) 추가** → 3단계
- 오디션 일정 잡기·화상 오디션 → 2단계
- 유료 공고 상단 노출 등 수익화 → 데이터 쌓인 뒤
