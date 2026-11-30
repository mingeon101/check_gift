# 경품 당첨 확인

Firebase Realtime Database의 `/number`를 총 당첨 인원으로 사용합니다. 서버가 요청을 트랜잭션으로 확정한 순서대로 당첨 순번을 배정합니다. 남은 인원은 총 당첨 인원에서 확정된 당첨 인원을 뺀 값입니다.

## GitHub Pages 배포

저장소의 **Settings → Pages**에서 다음과 같이 설정하고 저장하세요.

- Source에서 **Deploy from a branch** 선택
- Branch에서 **main**, 폴더에서 **/docs** 선택

배포 후 사이트 주소는 [경품 당첨 확인](https://mingeon101.github.io/check_gift/)입니다. 사이트 파일은 `docs/`에 있습니다.

## Firebase 당첨 API 배포

Firebase 프로젝트 `coupon-be4b5`에 Cloud Functions를 배포할 수 있는 Blaze 요금제 및 배포 권한이 필요합니다. Firebase CLI로 로그인 후 저장소 루트에서 실행하세요.

```sh
npm --prefix functions install
firebase deploy --only functions:gift --project coupon-be4b5
```

GitHub Pages는 [당첨 API](https://us-central1-coupon-be4b5.cloudfunctions.net/gift)를 호출합니다. 운영 도메인을 변경하면 `functions/index.js`의 CORS 허용 주소도 변경하세요.

## 운영

- `/number`에는 0 이상의 정수를 입력합니다. 0이면 신규 당첨을 마감합니다.
- 당첨 내역은 `/giftEvent`에 저장됩니다. 운영자만 두 경로를 쓸 수 있도록 기존 RTDB 보안 규칙을 설정하세요. `/giftEvent`는 공개 읽기도 차단하세요. 상위 경로에서 이미 허용한 권한은 하위 경로에서 취소할 수 없습니다. Cloud Functions는 Admin SDK로 접근합니다.
- 방문자 식별은 브라우저에 저장한 임의 토큰으로 합니다. 저장 데이터를 지우거나 다른 브라우저를 쓰면 별도의 참여로 처리됩니다. 사람별 1회가 필요한 행사에는 참가자 인증이 필요합니다.
- 새 행사로 전환할 때는 `/number`를 0으로 설정하고 진행 중인 요청이 끝난 뒤 `/giftEvent`를 초기화하고 새 인원을 입력합니다. 기존 당첨 기록이 필요하면 초기화 전에 백업하세요.
