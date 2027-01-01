# 우간다 힐링미션 공개 순서

2027-01-01에 운영 ubfgj3 DB에 20270101_uganda_schema.sql, SP_uganda_read.sql 및 SP_uganda_write.sql을 적용했다. 운영에서 위 세 파일을 다시 실행할 필요가 없다. 현재 기본 분류는 수입 2개와 지출 6개다.

1. 기존 프로젝트 배포 방식으로 WebRoot를 배포한다. 배포 대상에는 App_Code/UgandaApi.cs, App_Code/UserInfo.cs, uganda 폴더, common/js/uganda.js, common/css/uganda.css, Global.asax, master/master_main.master, usercontrol/top_nav.ascx.cs, usercontrol/page_header.ascx.cs가 포함된다.
2. 운영 홈과 기존 메뉴가 정상인지 확인한다. 공개 전 신규 경로의 직접 요청은 권한을 제한한다.
3. SSMS에서 대상 서버와 DB를 확인하고 ubfgj3에 20270101_uganda_menu.sql을 한 번 실행한다. 이 스크립트는 기존 메뉴 순서를 백업하고 메뉴 6개를 생성한다. 웹 배포만으로는 메뉴가 활성화되지 않는다.
4. 20270101_uganda_verify.sql로 menus=6, items=8을 확인한다. admin 또는 manager 계정으로 새로고침하고 시스템 → 우간다힐링미션관리에서 실제 첫 차수를 등록한다. 테스트 금액을 운영에 입력하지 않는다.
5. 메뉴 복구가 필요하면 20270101_uganda_rollback.sql을 실행하고 웹 소스를 이전 버전으로 복구한다. 차수·거래·파일·이력은 삭제하지 않는다.

## 실제 구현과 초기 설계의 차이

- Web Forms 공통 페이지와 uganda/api.ashx에서 권한, 세션 토큰, 파일 입출력을 처리한다. JS는 같은 출처의 API로 목록과 변경을 요청한다.
- 조회 SP의 kind는 access, mission, switch, registration, income, expenses, status다. 일반 조회 결과는 차수, 명단, 항목, 거래, 요약, 항목별 합계 순이다. 저장은 JSON 변경 요청과 SQL Server OPENJSON을 사용한다. 행별 작업 문자는 PRD 7.2와 같다.
- 거래 증빙과 차수 첨부는 DB에 varbinary(max)로 저장한다. 파일당 최대 10 MiB이며 DB 백업과 저장 용량에 포함된다. 별도 공개 파일 폴더를 생성하지 않는다.
- 같은 저장 요청에 대한 재시도 키는 현재 탭에서 유지된다. 응답이 유실된 상태로 페이지를 새로 열었다면 기존 저장 여부를 조회한 후 입력한다.

