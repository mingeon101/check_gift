# 경품 당첨 확인

GitHub Pages에서 Firebase Realtime Database에 REST API로 직접 연결합니다. RTDB의 `/number`가 총 당첨 인원입니다. 골드 티켓을 오른쪽으로 밀면 선착순 참여 또는 기존 결과 확인이 진행됩니다. RTDB의 조건부 쓰기로 빈 순번을 한 요청만 확정합니다. RTDB 규칙은 이미 확정된 순번의 변경과 정원 초과를 차단합니다.

## Firebase 설정

Firebase 콘솔의 **Realtime Database → Rules**에서 [database.rules.json](database.rules.json)의 규칙을 적용합니다. 다른 기능의 규칙이 있으면 필요한 기존 규칙을 보존하면서 병합하세요. 루트나 두 당첨 경로의 상위 경로에서 전체 읽기 또는 쓰기를 허용하면 하위 규칙에서 해당 권한을 취소할 수 없습니다.

## GitHub Pages 배포

저장소 **Settings → Pages**에서 **Deploy from a branch → main → /docs**를 선택하고 저장합니다. 배포가 끝나면 [경품 당첨 확인](https://mingeon101.github.io/check_gift/)에서 열립니다.

## 운영

- `/number`에 총 당첨 인원을 입력합니다. 0이면 신규 당첨이 마감됩니다.
- 브라우저의 `localStorage`에 무작위 참여 키와 확정 결과를 저장합니다. 같은 브라우저와 사이트 주소에서 다시 열면 당첨 또는 미당첨 결과를 그대로 보여 줍니다. 브라우저 데이터를 지우거나 다른 브라우저를 쓰면 새 참여로 처리됩니다.
- 참여 키는 256비트 무작위 값입니다. 새 당첨 순번은 `/giftSlots`에 참여 키의 SHA-256 해시와 함께 저장됩니다. 순번과 해시는 공개되며 원래 참여 키는 공개되지 않습니다. 기존 `/giftEvent` 기록은 읽기 전용으로 유지됩니다. 참여 제한은 브라우저 저장소 기준입니다.
- 새 행사는 관리자 화면의 초기화로 시작합니다. 초기화하면 `/giftEvent`와 `/giftSlots`가 삭제되고 `/giftRound`가 바뀝니다. 참여 페이지가 열려 있으면 RTDB 스트림에서 정원과 회차 변경을 실시간으로 감지합니다. 초기화 시 이전 회차의 참여 키와 결과를 삭제하며, 정원 변경 시에는 결과만 지우고 같은 회차의 참여 키를 보존합니다. 초기화로 정원은 바뀌지 않습니다. 기록이 필요하면 초기화 전에 백업하세요.

## 관리자 페이지

[경품 관리자](https://mingeon101.github.io/check_gift/admin/)에서 정원 설정, 당첨 기록 초기화, 참여 QR 다운로드를 할 수 있습니다.

관리자 페이지는 Firebase Authentication 이메일/비밀번호 로그인을 사용합니다. 참여 페이지에는 로그인이 필요하지 않습니다.

1. Firebase 콘솔의 **Authentication → Sign-in method**에서 **이메일/비밀번호**를 켭니다.
2. **Authentication → Users**에서 관리자 계정을 추가하고 해당 계정의 **UID**를 복사합니다.
3. **Realtime Database → Rules**에서 최신 [보안 규칙](database.rules.json)을 적용합니다.
4. **Realtime Database → Data**에서 `adminUsers/<UID>` 값을 문자열이 아닌 불리언 `true`로 추가합니다. 관리자 권한은 이 경로에서만 부여합니다.

참여 페이지 QR은 **QR 코드 보기**를 눌러 토스트로 열고 이미지로 저장할 수 있습니다. 관리자와 참여자 화면의 인원 표시에는 RTDB REST 스트림을 사용합니다.
