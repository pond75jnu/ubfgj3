# 우간다 힐링미션 공개 순서

기존 등록비 코드 설치가 끝난 DB는 20270102_uganda_registration_positive.sql과 최신 SP_uganda_write.sql을 적용한다. 등록 중인 명단은 1원 이상이어야 하며 취소 후 전액 환불한 잔액은 0원이 될 수 있다.

신규 설치 순서로 안내한다. 코드관리까지 설치된 DB는 20270101_uganda_fee.sql과 최신 SP_uganda_read.sql, SP_uganda_write.sql만 순서대로 적용한다. 기존 코드와 사용 여부를 유지한다.

1. 신규 DB는 20270101_uganda_schema.sql, 20270101_uganda_fee.sql, SP_uganda_read.sql, SP_uganda_write.sql을 순서대로 적용한다. 기존 프로젝트 배포 방식으로 WebRoot를 배포한다. 배포 대상에는 App_Code/UgandaApi.cs, App_Code/UserInfo.cs, uganda 폴더, common/js/uganda.js, common/css/uganda.css, Global.asax, master/master_main.master, usercontrol/top_nav.ascx.cs, usercontrol/page_header.ascx.cs가 포함된다.
2. 운영 홈과 기존 메뉴가 정상인지 확인한다. 공개 전 신규 경로의 직접 요청은 권한을 제한한다.
3. SSMS에서 대상 서버와 DB를 확인하고 ubfgj3에 신규 설치 시 20270101_uganda_menu.sql로 기존 6개 메뉴를 생성한다. 이후 20270101_uganda_items.sql로 비고 열, 기본 코드, 시스템 메뉴를 추가한다. 기존 6개 메뉴에서 업그레이드할 때는 이 시점에 20270101_uganda_fee.sql과 SP_uganda_read.sql 및 SP_uganda_write.sql을 적용한다. 기존 코드와 사용 여부는 유지한다.
4. 20270101_uganda_verify.sql로 menus=7, 기본 수입 6개(자동 집계 등록비 포함)·지출 15개, invalid_payment_codes=0을 확인한다. admin 또는 manager 계정으로 새로고침하고 시스템 → 힐링미션관리에서 실제 첫 차수를 등록한다. 테스트 금액을 운영에 입력하지 않는다.
5. 메뉴 복구가 필요하면 20270101_uganda_rollback.sql을 실행하고 웹 소스를 이전 버전으로 복구한다. 차수·거래·파일·이력은 삭제하지 않는다.

등록관리 행삭제를 적용할 때는 최신 SP_uganda_write.sql을 먼저 배포한다. 저장한 행삭제(D)는 해당 차수와 등록 ID, 행 버전이 일치하는 명단 원본을 삭제한다. 변경 이력과 기존 취소 자료는 보존한다.

## 실제 구현과 초기 설계의 차이

- Web Forms 공통 페이지와 uganda/api.ashx에서 권한, 세션 토큰, 파일 입출력을 처리한다. JS는 같은 출처의 API로 목록과 변경을 요청한다.
- 조회 SP의 kind는 access(기존 6개), accessItems(7개), items(코드 목록), mission, switch, registration, income, expenses, status다. 일반 조회 결과는 차수, 명단, 항목, 거래, 요약, 항목별 합계 순이다. 저장은 JSON 변경 요청과 SQL Server OPENJSON을 사용한다. 행별 작업 문자는 PRD 7.2와 같다.
- 거래 증빙과 차수 첨부는 DB에 varbinary(max)로 저장한다. 파일당 최대 10 MiB이며 DB 백업과 저장 용량에 포함된다. 별도 공개 파일 폴더를 생성하지 않는다.
- 같은 저장 요청에 대한 재시도 키는 현재 탭에서 유지된다. 응답이 유실된 상태로 페이지를 새로 열었다면 기존 저장 여부를 조회한 후 입력한다.

