# 기여 가이드

이 문서는 `bareun-app-v2`의 브랜치·커밋·PR·리뷰·머지 규칙이다.
데이터 수집 저장소(`python`)에도 같은 규칙을 적용한다.

참고한 관행: 우아한형제들 기술블로그의 Git-flow·커밋·MR 규칙,
Meta의 diff 관행(Summary / Test Plan, 작은 diff), Conventional Commits.

## 원칙

1. **하나의 PR은 하나의 관심사만 다룬다.** 리뷰어가 30분 안에 읽을 수 있는
   크기를 목표로 한다. 커지면 쪼개서 순서대로 올린다(stacked diff 방식).
2. **커밋 메시지는 "왜"를 남긴다.** 무엇을 바꿨는지는 diff가 보여준다.
   6개월 뒤에 이 변경을 되돌려도 되는지 판단할 수 있어야 한다.
3. **테스트 계획 없는 PR은 없다.** 자동 테스트가 없어도 수동 확인 방법과
   결과를 적는다. 확인 못 한 것은 확인 못 했다고 적는다.
4. **main은 항상 배포 가능해야 한다.** 깨진 상태로 머지하지 않는다.

## 브랜치

GitHub Flow를 따른다. `main`에서 짧은 작업 브랜치를 따고, PR로 머지한 뒤
브랜치를 지운다. `develop` 같은 장기 브랜치는 두지 않는다.

형식: `<타입>/<설명-케밥-케이스>` (이슈가 있으면 `<타입>/<이슈번호>-<설명>`)

| 타입 | 용도 | 예시 |
|---|---|---|
| `feat/` | 새 기능 | `feat/health-filter-sort` |
| `fix/` | 버그 수정 | `fix/address-modal-crash` |
| `refactor/` | 동작 변화 없는 구조 개선 | `refactor/restaurant-api` |
| `docs/` | 문서 | `docs/readme-story` |
| `chore/` | 빌드·설정·의존성 | `chore/vite-config` |
| `hotfix/` | 운영 긴급 수정 | `hotfix/login-redirect` |

## 커밋 메시지

### 형식

```text
<타입>(<범위>): <제목>

<본문>

<꼬리말>
```

### 타입

| 타입 | 의미 |
|---|---|
| `feat` | 사용자에게 보이는 새 기능 |
| `fix` | 버그 수정 |
| `refactor` | 동작은 그대로, 구조만 개선 |
| `perf` | 성능 개선 |
| `docs` | 문서만 변경 |
| `style` | 포맷·세미콜론 등 의미 없는 변경 |
| `test` | 테스트 추가·수정만 |
| `build` | 빌드 시스템·의존성 변경 |
| `ci` | CI 설정 변경 |
| `chore` | 그 외 잡무 (설정, 파일 이동 등) |
| `revert` | 이전 커밋 되돌리기 |

호환성이 깨지는 변경은 타입 뒤에 `!`를 붙이고 본문에 `BREAKING CHANGE:`를
적는다. 예: `feat(api)!: certs 응답을 배열로 변경`

### 범위(scope)

변경이 닿은 영역을 소문자 영어로 적는다. 넓어서 특정할 수 없으면 생략한다.
억지로 만들지 않는다.

- bareun-app-v2: `home`, `search`, `auth`, `onboarding`, `owner`, `admin`,
  `mypage`, `map`, `push`, `router`
- python: `bronze`, `silver`, `gold`, `adapters`, `domain`, `sql`, `pipeline`

### 제목 규칙

- 50자 이내를 목표로, 최대 72자
- 한국어, 개조식. 끝에 마침표 금지
- "무엇을 했는지"가 아니라 "무엇이 달라지는지"를 쓴다
- 나쁜 예: `fix: 버그 수정`, `feat: 기능 추가`, `update`
- 좋은 예: `fix(owner): 주소 검색을 두 번째 열 때 크래시 나던 문제 수정`

### 본문 규칙

- 제목과 빈 줄로 구분한다
- 한 줄 72자 내외로 끊는다
- **왜** 바꿨는지, 어떤 대안을 버렸는지, 주의할 점을 적는다.
  파일 목록을 나열하지 않는다
- 제목만으로 충분한 작은 변경은 본문을 생략할 수 있다

### 꼬리말 규칙

- 이슈 연결: `Resolves: #123` (해결), `Ref: #456` (참고),
  `Related to: #48`
- AI와 함께 작업한 커밋은 `Co-Authored-By:`를 붙인다

### 예시

```text
fix(owner): 주소 검색을 두 번째 열 때 크래시 나던 문제 수정

스크립트가 이미 로드된 경우 정의되지 않은 load()를 호출해
두 번째 주소 검색부터 깨졌다. 실제 함수인 loadPostcode()를
호출하도록 바꿨다.

Resolves: #12
Co-Authored-By: Muse <noreply@muse.dev>
```

## PR

### 크기

- 변경 400줄 이내를 목표로 한다. 넘으면 쪼갤 수 있는지 먼저 검토한다
- 리팩터링과 기능 변경을 한 PR에 섞지 않는다. 리팩터링 PR을 먼저 올리고
  그 위에 기능 PR을 쌓는다
- 파일 이동·이름 변경만 하는 PR은 내용 변경과 분리한다
  (리뷰 diff가 깨끗해진다)
- 색·글씨·모양을 바꾸는 공용 파일(`tokens.css`, `components.css`, `shared/ui`)은
  디자인 PR(`style/…`)에서만 고치고, 디자인 PR은 한 번에 하나만 열어 둔다.
  자세한 규칙은 [`docs/DESIGN.md`](docs/DESIGN.md)

### 제목

커밋 제목과 같은 형식. squash 머지 시 PR 제목이 main에 남는 커밋 메시지가
되므로, 머지 전에 제목을 최종 형태로 다듬는다.

### 본문

`.github/pull_request_template.md` 템플릿을 따른다. 해결하려는 문제,
어떻게 해결했는지, 테스트 계획, 리스크와 롤백을 채우고 UI 변경 시
스크린샷을 붙인다. 확인 못 한 항목은 비워 두지 말고 확인 못 했다고 적는다.

### 리뷰 규칙

- 리뷰어는 최소 1명. 자기 PR은 자기가 머지하지 않는 것을 원칙으로 한다
  (1인 작업이면 하루 묵혔다가 셀프 리뷰 후 머지)
- 리뷰 코멘트에는 심각도를 표시한다: `[blocker]` 머지 전 필수,
  `[nit]` 사소한 제안, `[question]` 질문
- 리뷰 요청 후 1영업일 안에 첫 응답을 목표로 한다.
  급하면 PR 제목 앞에 `[긴급]`을 붙인다
- 리뷰 반영 커밋은 따로 쌓지 말고, 머지 시 squash로 하나로 합친다

### 머지 규칙

- **Squash merge**를 기본으로 한다. main 히스토리는 PR 단위로 읽힌다
- 머지 전 체크: 빌드 통과, 테스트 계획 체크 완료, 제목·본문 최종 형태
- 머지 후 작업 브랜치는 삭제한다

## 강제 장치 도입 현황

규칙은 문서만으로는 지켜지지 않으므로 아래 순서로 자동화를 붙인다.

- [x] `.github/pull_request_template.md` — PR 생성 시 본문 템플릿 자동 적용
- [x] `CONTRIBUTING.md` — 이 문서
- [x] `docs/DESIGN.md` — 디자인 규칙과 디자인 PR끼리 충돌하지 않게 일하는 방법
- [ ] commitlint + husky — 커밋 제목 형식을 커밋 시점에 검사
      (python은 pre-commit의 commit-msg 훅)
- [x] `.github/workflows/ci.yml` — PR마다 코드 검사·테스트·빌드. main은
      이 검사(`check`)를 통과해야 머지할 수 있다. 올리기 전에 `npm run check`로
      똑같이 돌려 볼 수 있다
