# 아이슬란드 링로드 2027

일행 4명이 보는 여행 페이지예요. https://daeheejeong.github.io/iceland-2027/

- 일정: 구글 시트 '일정' 탭을 하루 한 번 `data/itinerary.json`으로 옮겨요.
- 주유소·마트 선택지: `data/supplies.json`에 따로 둬요. 시트 동기화는 `itinerary.json`만 바꾸고 이 파일은 지우거나 덮어쓰지 않아요. 구간마다 날짜와 이동 항목 이름 일부(`match`)로 붙고, 못 찾으면 그날 마지막 이동 항목(또는 숙소)에 붙어요.
- 앱 지도선 경유점: `data/mapvia.json`에 따로 둬요. 구글맵이 잡는 길과 앱 지도선이 다른 구간만 앱 선을 구글 길에 맞추는 점이에요. 구글맵 경로 링크에는 넣지 않고, 시트 동기화 때 지우거나 덮어쓰지 않아요.
- 준비물·비용: `apps-script/Code.gs`를 시트의 Apps Script에 붙여 넣고 웹 앱으로 배포하면, 페이지에서 시트에 바로 읽고 써요.
- 배포한 웹 앱 주소는 `config.js`의 `API_URL`에 넣어요. 일행 암호는 저장소에 넣지 않고 Apps Script의 스크립트 속성 `PASSCODE`에만 둬요.
