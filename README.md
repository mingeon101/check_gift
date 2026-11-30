# 경품 당첨 확인

GitHub Pages에서 실행되며 Firebase Realtime Database의 `/number`를 총 당첨 인원으로 사용합니다. RTDB가 당첨 인원과 개인 당첨 순번을 동시에 저장하고, 보안 규칙이 정원과 중복 당첨을 검증합니다.

## Firebase 설정

1. Firebase 콘솔에서 `coupon-be4b5` 프로젝트를 열고, **프로젝트 설정 → 내 앱**에서 웹 앱을 선택하거나 등록합니다. 웹 앱 설정의 공개 `apiKey`를 `docs/firebase-config.js`에 넣어 커밋합니다.
2. **Authentication → Sign-in method**에서 **익명** 로그인을 사용 설정합니다. **Authentication → Settings → Authorized domains**에 `mingeon101.github.io`를 추가합니다.
3. **Realtime Database → Rules**에서 `database.rules.json`의 규칙을 적용합니다. 다른 기능의 규칙이 있다면 필요한 기존 규칙을 보존하면서 병합하고, 루트와 `/giftEvent` 상위 경로에서 전체 읽기 또는 쓰기를 허용하는 규칙을 제거하세요. 상위 경로에서 부여한 권한은 하위 경로에서 취소할 수 없습니다.

## GitHub Pages 배포

저장소 **Settings → Pages**에서 **Deploy from a branch → main → /docs**를 선택하고 저장합니다. 배포가 끝나면 [경품 당첨 확인](https://mingeon101.github.io/check_gift/)에서 열립니다.

## 운영

- `/number`에는 총 당첨 인원을 0 이상의 정수로 설정합니다. 0이면 신규 당첨이 마감됩니다.
- `/giftEvent/claimed`에는 당첨 인원, `/giftEvent/winners/{uid}`에는 해당 참가자의 당첨 순번이 기록됩니다. 참가자는 자신의 순번만 조회할 수 있습니다.
- 중복 확인은 브라우저에 유지되는 익명 계정 기준입니다. 다른 브라우저나 저장 데이터를 지운 브라우저에서는 다른 계정으로 참여할 수 있습니다.
- 새 행사는 `/number`를 0으로 설정한 뒤 `/giftEvent`를 초기화하고 새 정원을 입력하세요. 기록이 필요하면 초기화 전에 백업하세요.
