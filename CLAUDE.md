# Autofac 작업 규칙

태블릿용 공장 자동화 게임. 빌드 도구 없이 `index.html` + `css/` + `js/`(전역 스크립트)로 동작한다.

## 업데이트할 때마다

1. 코드를 고친 뒤 `node tests/progression.js`로 전체 진행 테스트를 돌린다(진행 가능성·모든 레시피·목표→엔딩→발사→행성 왕복·저장·모든 화면).
   새 기능은 Playwright로 iPad 화면(`devices['iPad Pro 11 landscape']`)에서 따로 확인한다.
2. `python3 tools/stamp_version.py`로 버전을 찍고(GitHub 사이트 자동 업데이트용), `main` 브랜치에 커밋하고 GitHub에 push한다.
   GitHub Pages(https://kjs1015.github.io/Autofac/)는 1분마다 `version.json`을 확인해 새 버전이면 저장 후 스스로 새로고침한다.
3. `python3 tools/build_artifact.py <스크래치 경로>/autofac.html`로 한 파일을 만들고,
   같은 아티팩트 https://claude.ai/artifact/MbqnutVpaqMxCABkb9WWKQ 에 `url`로 다시 게시한다.
   capabilities는 `{"db": {}, "user": {}, "downloads": true}`를 유지한다(클라우드 저장과 백업 파일).
   링크가 바뀌면 안 된다. 열려 있는 게임은 자동으로 새 버전을 받는다.

## 저장 형식은 고정

`SAVE_FORMAT.md`를 먼저 읽는다. 아이템·건물·레시피·목표의 키는 바꾸거나 지우지 말고 추가만 한다.
저장을 읽는 코드(`js/save.js`의 `applySave`, `migrateV1`)는 지우지 않는다.

## 밸런스

엔딩(마지막 목표 `core`)은 하루 한 시간쯤 플레이해서 2~3주가 걸리도록 맞춘다(총 15시간 안팎).
목표는 누적 납품(`need`)과 분당 납품 속도(`rate`, 60초 유지)로 이루어진다. 플레이 시간은 기다림이 아니라 공장 규모로 늘린다:
누적은 목표 속도로 8분 안팎이면 채워지게 두고, 길이를 늘릴 때는 누적이 아니라 요구 속도나 콘텐츠를 늘린다.
