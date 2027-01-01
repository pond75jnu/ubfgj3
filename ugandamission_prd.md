# 우간다 힐링미션 관리 기능 제품 요구사항 정의서

| 항목 | 내용 |
|---|---|
| 문서 | v1.1 · 2027-01-01 · 개발 및 인수 검토용 |
| 대상 | UBF 광주 3부 수양회 관리 사이트 · WebRoot / DB |
| 목적 | 매년 반복되는 우간다 힐링미션의 명단 입력, 등록비 집계, 수입·지출 기록과 결산을 한 곳에서 처리한다. |
| 완료 범위 | 웹 화면 5개, 상단 전환, 권한·메뉴, SQL Server 테이블·SP, 운영 반영 및 검증 |
| 현재 상태 | 요구사항 및 구현 설계 단계. 이 문서는 구현·배포 결과 보고서가 아니다. |

> **처음 맡은 개발자에게**  
> 1~3장에서 용어와 화면 이동 규칙을 읽은 뒤 **11장 개발 실습**의 0단계부터 진행한다. 화면은 4~6장, SQL 계약은 7장, 파일 배치는 8장에서 찾는다. 구현 중에는 12장의 오류 대응표를 사용한다. 10장의 검증을 개발 환경에서 마친 뒤에만 9장의 운영 절차로 넘어간다.

### 읽기 전에 구별할 용어

| 용어 | 이 문서에서의 뜻 | 예시 |
|---|---|---|
| 차수 번호 | 사람이 부르는 순번 mission_no | 제12차 |
| 차수 ID | DB가 발급한 uganda_mission.seq. 자식 테이블에서는 mission_seq | 제12차의 내부 ID는 41 |
| 활성 차수 | 전 사용자가 새로 진입할 때 적용되는 기본 차수, DB에 저장 | 제13차 |
| 선택 차수 | 화면을 조회할 때 활성 상태였던 차수 | 제12차 |
| 등록자 | 미션 명단에 입력한 사람. 로그인 회원과 연결할 필요가 없다. | 동명이인 2명은 등록 ID 2개 |
| 등록비 잔액 | 그 사람에게서 실제 받은 금액 중 돌려주지 않은 금액. 입력 오류 정정도 반영한다. | 100만 원 수납 후 30만 원 환불 → 70만 원 |
| 등록 취소 | 명단에서 인원을 제외하는 업무 처리. 금전 이동과 별개다. | 취소 후 환불 대기 가능 |

**v1.1 변경 요약** — 기존 수양회에 미치는 영향, 차수 선택 우선순위, 취소·환불·정정, 변경 이력, 권한, 첨부 복구, 메뉴 재설치 기준을 보완했다. 아래의 SQL·C# 예시는 구현 위치와 입출력을 설명하는 부분 예제다. 실제 배포 스크립트와 완성 코드는 개발 단계에서 작성한다.

## 1. 목표와 판단 기준

담당 실무자는 한 차수의 명단과 납부금액을 입력한 뒤 등록비를 다시 수입으로 입력할 필요가 없다. 추가 수입과 지출을 기록하면 전체현황에서 등록 인원과 잔액을 바로 확인할 수 있다. 다음 해에는 새 차수를 만들어 시작하고 이전 차수의 자료를 계속 조회할 수 있다.

**핵심 불변 조건**

1. 모든 등록·회계 자료의 소속은 힐링미션 차수 ID로 확정한다. 같은 번호의 수양회가 있어도 서로 조회·변경하지 않는다.
2. 취소되지 않은 등록 행 한 건은 한 명이다. 납부금액이 1원 이상인 경우에만 등록할 수 있다. 등록비는 취소 여부와 관계없이 실제 남아 있는 납부금액을 한 번만 합산한다.
3. 상단 힐링미션 전환에서만 사용 차수를 바꾼다. 실무 메뉴에서는 현재 차수를 읽기 전용으로 표시한다.
4. 요회, 회비구분, 참석여부, 완전·부분등록, 참석현황을 미션의 화면·검증·테이블·집계에 도입하지 않는다. 행삭제 후 저장하면 해당 명단과 납부액을 집계에서 제거한다.
5. 수양회의 기존 메뉴, 권한, 활성 상태, 등록·회계·정산 결과 및 첨부파일은 보존한다.

### 1.1 확정 요구와 제안 기본값

메뉴 명칭과 순서, 등록 입력 7개 항목, 학사/학생 선택, 등록비 자동 수입, 추가 수입·지출 관리, 등록·수입지출 현황, 독립 전환, 운영 DB 반영은 요청 범위다. 아래 세부 정책은 기존 화면과 업무 목적을 바탕으로 제안한다. 개발 전 담당자와 검토하고 변경 시 관련 인수 조건도 함께 수정한다.

| 판단 항목 | 제안 기본값 | 이유 및 영향 |
|---|---|---|
| 담당 권한 (확정) | 전체관리자(admin)와 실무자(manager)는 차수 관리를 포함한 힐링미션 전체를 사용할 수 있다. | 수양회와 사용 권한만 공유한다. 일반 회원과 비로그인 사용자는 차단한다. |
| 등록 조건 | 납부금액 1원 이상, 납부방법 필수. 성별·회원구분·학생여부는 첫 저장부터 선택 필수 | 미확인 정보를 임의로 채우지 않는다. |
| 납부 기록 | 1인당 원화 잔액과 한 가지 방법을 입력한다. 동일 방법 추가 납부와 환불·정정은 변경 이력에 남긴다. | 혼합 납부와 자동 외화 환산은 지원하지 않는다. 실제 혼합 수납이 필요하면 4.2의 확장안을 먼저 결정한다. |
| 이전 차수 | 상단 힐링미션 전환으로 활성화한 뒤 실무 자료를 조회·수정한다. | 귀국 후 정산을 지원한다. 마감 잠금은 후속 범위다. |
| 회계 분류 | 미션 전용 분류를 초기 제공하고 코드관리에서 추가 가능 | 수양회 분류 변경에 따른 과거 결산 변동을 차단한다. |
| 부가 기능 | 기존 관리의 소개·납부계좌·첨부, 거래 증빙 포함. 전용 인쇄·엑셀, 공개 모집, 전년도 명단 이관은 후속 검토 | 요청한 실무 화면과 결산을 우선 구현한다. |

## 2. 메뉴·경로·권한

### 2.1 메뉴 트리

```text
실무자                       기존 위치와 하위 메뉴 보존
우간다실무                   신규
  ├─ 등록관리                 /uganda/registration
  ├─ 수입관리                 /uganda/income
  ├─ 지출관리                 /uganda/expenses
  └─ 전체현황                 /uganda/status
시스템
  ├─ …                       기존 순서 보존
  ├─ 수양회관리               /staff/retreat
  ├─ 힐링미션 수입·지출코드관리 /uganda/items
  ├─ 힐링미션관리             /uganda/mission
  └─ …                       기존 나머지 메뉴
```

상단 계정 영역에는 힐링미션 화면에서 **[힐링미션 전환]**만, 그 밖의 화면에서 기존 **[수양회 전환]**만 표시한다. 각 영역은 자체 차수 번호, 활성 차수, 기간, 계좌, 분류, 명단, 회계 자료와 첨부파일을 사용한다. 한쪽에 활성 차수가 없어도 다른 쪽은 독립적으로 운영한다.

| 기능 | admin | manager | user / 비로그인 |
|---|---|---|---|
| 미션 차수 관리 | 허용 | 허용 | 차단 |
| 등록·수입·지출 관리, 거래 증빙, 분류 추가 | 허용 | 허용 | 차단 |
| 분류 비활성화·재활성화 | 허용 | 허용 | 차단 |
| 전체현황 및 힐링미션 전환 | 허용 | 허용 | 차단 |

- 실제 운영 DB에서 시스템 부모와 수양회관리의 menu_auth, 상위·하위 노출 및 직접 접근을 사전 대조한다. 권한이 표와 다르면 기존 권한을 임의로 확대하지 않는다.
- [상단 메뉴](WebRoot/usercontrol/top_nav.ascx.cs)의 부모·자식 조회 SP는 admin을 별도 처리하고 manager에는 manager/user 메뉴를 제공한다. 우간다실무 부모·자식은 menu_auth='manager'로 설정한다. 경로 검사와 페이지별 서버 권한 검사까지 일치시킨다.
- 페이지 초기 요청, 포스트백, 저장·삭제·전환·파일 요청마다 권한을 재검사한다. 권한 조회 실패나 메뉴 누락 시 거부한다. 비로그인은 로그인 유도, 권한 부족은 403 또는 기존 차단 화면으로 종료한다. 리디렉션 뒤 저장 코드가 계속 실행되지 않게 한다.
- DB menu_path는 기존 규약에 맞춰 .aspx를 포함하고 노출 URL은 [Global.asax](WebRoot/Global.asax) 기준으로 확장자를 생략한다. 현재 페이지 강조, 좌측 하위 메뉴와 페이지 제목도 검증한다.

**서버 검사 순서**

1. [기존 역대 실무자 화면](WebRoot/staff/history.aspx.cs)의 OnInit을 참고한다. 요청별로 로그인 여부와 현재 역할을 확인하고, 인증된 사용자의 ViewStateUserKey를 초기화한다. 메뉴 렌더링 여부로 인가를 결정하지 않는다.
2. UgandaMissionHelper에 CanManageMission(), CanAccessStaff(), CanSwitchMission(), CanManageItems()를 둔다. 각각 관리 링크, 현재 업무 링크, 우간다실무 부모와 등록관리 링크, 분류 관리가 실행되는 수입/지출 링크의 배포 상태 및 역할을 대조한다. CanManageItems는 admin과 manager를 허용한다. 관리 첨부는 관리 화면 권한, 거래 증빙은 해당 수입·지출 화면 권한을 재사용한다.
3. 경로별 권한 결과는 정확한 역할 단위로 비교한다. [경로 권한 SP](DB/StoredProcedure/SP_menu_auth_by_path_sel.sql)는 manager를 admin/manager로 반환하므로 /로 나누어 일치 여부를 본다. 결과가 정확히 한 행이 아니거나 역할이 비어 있으면 거부한다. 배포 전후에는 신규 부모·자식 연결까지 확인한다.
4. [공용 GetAuth](WebRoot/usercontrol/top_nav.ascx.cs)는 최초 요청에서만 실행되고 조회 결과가 없을 때 통과할 수 있다. 신규 페이지는 별도 검사를 매 요청에 수행한다. 변경 이벤트는 서버의 POST·요청 위조 방지 검증과 기능별 권한 재검사 후에만 SP를 호출한다. 상단 버튼은 수양회 페이지에서도 이 검사를 수행한다.
5. 관리자에게도 차수·거래 유형·행 ID의 소속 검사는 생략하지 않는다. 요청자 ID는 서버의 UserInfo.UserID에서 가져온다. 권한 실패 시 목록·파일·변경 결과를 반환하지 않는다.

### 2.2 메뉴 마이그레이션

1. dbo.menu_master에서 menu_depth=0의 실무자·시스템, 시스템 아래 /staff/retreat 경로를 각각 유일하게 식별한다. 확장자·대소문자를 정규화한다. 부모가 없거나 중복되면 중단하고 원인을 보고한다.
2. 적용 전 seq, parent_seq, menu_order, menu_auth, menu_path를 보관한다. 상위의 parent_seq 및 링크 관례는 실무자를 따른다. menu_order=0인 숨김 항목은 보존한다.
3. 한 트랜잭션에서 실무자 바로 다음에 우간다실무, 힐링미션 수입·지출코드관리 바로 다음에 힐링미션관리를 배치한다. 기존 형제의 상대 순서를 유지하고 필요한 범위만 뒤로 민다. 두 기존 상위 메뉴가 인접하지 않으면 배치 확인 후 적용한다.
4. 신규 부모의 실제 seq로 네 자식을 순서대로 등록한다. 신규 대상은 부모 1개와 링크 5개다. 이미 같은 경로가 있으면 부모와 권한을 검증하고 재사용한다. 재실행 시 순서 밀림·중복이 없어야 한다.

**경로 충돌과 복구 주의사항**

- 전체 메뉴의 경로를 영문 소문자로 바꾸고 앞뒤 공백·끝 슬래시·.aspx를 정리해 후보 경로와 비교한다. [좌측 메뉴 SP](DB/StoredProcedure/SP_menu_left_by_path_auth_sel.sql)는 하나의 경로에서 부모 한 건을 기대한다. 중복 경로나 다른 부모에 이미 연결된 경로가 있으면 자동 병합하지 않고 롤백한다.
- 우간다실무 부모는 자식과 다른 경로 **/uganda-home**를 사용한다. 해당 주소는 [Global.asax](WebRoot/Global.asax)의 인증 후 단계에서 권한을 확인하고 등록관리로 리디렉션한다. 기존 라우트와 충돌하지 않도록 /uganda-home과 /uganda-home/ 모두 확인한다. 미공개 시 차단하고 등록관리에 들어갈 때 권한을 재검사한다.
- [상위 메뉴 SP](DB/StoredProcedure/SP_menu_top_nav_parent_sel.sql)는 menu_order=0을 제외하지만 [하위 메뉴 SP](DB/StoredProcedure/SP_menu_top_nav_child_sel.sql)와 좌측 메뉴는 제외하지 않는다. 숨김 처리만으로 복구하지 않는다. 배포 당시 새로 추가한 행의 seq를 저장해 자식부터 제거하고 기존 행은 최초 스냅샷으로 복원한다. 재실행 시 원본 백업을 덮어쓰지 않는다.

## 3. 차수 관리와 전환

### UM-01 힐링미션관리

[수양회관리](WebRoot/staff/retreat.aspx)와 [코드 비하인드](WebRoot/staff/retreat.aspx.cs)의 목록 → 신규/상세 → 저장·삭제·취소 흐름과 스타일을 따른다.

- 목록은 연번, 차수, 미션명, 장소, 기간, 사용여부를 표시하고 차수 내림차순으로 정렬한다. 빈 목록에는 첫 차수 등록 안내와 신규 버튼을 제공한다.
- 필수값은 차수(양의 정수, 중복 불가), 미션명(앞뒤 공백 제거 후 1~100자), 장소(1~200자), 시작일, 종료일이다. 사용여부는 읽기 전용이다. 종료일은 시작일 이상이다. 소개, 납부계좌(300자 이내), 첨부 1개는 선택이다. 서로 다른 차수에는 같은 미션명을 쓸 수 있다.
- 입력은 차수 12, 미션명 ‘우간다 힐링미션’, 시작일 2027-01-10으로 분리한다. 관리 목록의 표시명은 ‘제12차 우간다 힐링미션’이다. 자동 접두사와 연도는 저장하지 않는다. 기존 자료의 소속은 번호를 정정하더라도 seq로 유지한다.
- 미션이 0건일 때만 활성 0건을 허용한다. 첫 생성은 사용으로 고정하고 서버와 SP에서도 강제한다. 이후 신규 차수는 미사용으로 생성하며 차수 정보 저장으로는 활성 차수를 바꿀 수 없다.
- 활성 차수 단독 해제·삭제는 차단하고 다른 차수로 먼저 전환하도록 안내한다. 취소·삭제 표시된 행을 포함한 등록자료나 수동 거래가 한 건이라도 있으면 삭제를 거부하고 관련 건수를 보여 준다. 빈 비활성 차수만 확인 후 삭제한다.
- 취소 시 DB와 기존 첨부를 변경하지 않는다. 저장 성공 후 목록에 돌아와 변경 결과를 표시한다. 중복·기간 오류 시 입력을 유지한다.

### UM-02 힐링미션 전환

- [상단 전환 UI](WebRoot/usercontrol/top_nav.ascx)와 동일하게 모달을 연다. 현재 사용 차수, 차수·명칭·기간 목록, 전환/취소를 제공한다. 현재 항목에 [사용]을 표시한다. 빈 목록은 등록 안내와 함께 전환을 비활성화한다.
- ‘제12차에서 제13차로 모든 사용자의 기본 힐링미션이 변경됩니다’라는 안내 후 확정한다. 같은 활성 차수를 고르면 DB는 갱신하지 않는다. 현재 탭에서 다른 차수를 보고 있었다면 확정한 차수로 이동한다.
- 전환은 미션 테이블에만 적용한다. 수양회 전환도 미션의 전역 기본값과 열려 있는 명시적 차수 선택을 변경하지 않는다. 두 모달의 DOM ID, 이벤트, 검증 그룹을 분리한다.
- 동시 전환 시 서버가 기존 활성 ID와 버전을 대조한다. 먼저 처리된 전환을 보존하고 늦은 요청에는 최신 상태를 표시한다. 처리 실패 시 기존 사용 차수가 유지된다.

### UM-03 실무 차수 표시

등록관리, 수입관리, 지출관리, 전체현황은 현재 활성 차수만 조회한다. 상단 드롭다운은 읽기 전용이며 다른 차수로 이동하려면 힐링미션 전환을 사용한다. 이전 주소의 missionId는 적용하지 않는다. 차수가 없으면 첫 차수 등록 링크를 제공한다.

- 전환 시 저장하지 않은 변경을 버릴지 확인한다. 전환 후 현재 경로에서 다시 조회하고 전체현황 탭은 유지한다.
- 다른 사용자가 전환하면 이전 실무 화면의 저장과 비활성 차수 조회를 거부한다. 힐링미션관리에서는 비활성 차수의 기본 정보를 수정할 수 있다.
- 미션의 일반 페이지 진입과 미션 전환에서 [SetBelong](WebRoot/usercontrol/top_nav.ascx.cs)을 호출하지 않는다. 이 메서드는 [회원 소속 갱신 SP](DB/StoredProcedure/SP_member_belong_upd.sql)를 실행할 수 있다.
- [page_header](WebRoot/usercontrol/page_header.ascx.cs)의 ShouldShowPastRetreatNotice는 /uganda 하위에서 즉시 false를 반환한다. 기존 경로의 수양회 안내와 미션 차수 안내가 섞이지 않게 한다.

## 4. UM-04 등록관리

[구성원 관리](WebRoot/group/usermanage.aspx)의 행 추가·삭제·일괄 저장 방식을 따른다. 진입하면 활성 차수의 명단이 보인다. 요회 선택, 기존 수양회에서 가져오기, 납부 기준액과 참석 관련 열은 표시하지 않는다.

```text
등록관리   [제12차 우간다 힐링미션 ▾]                [행 추가] [저장]
등록 3명    납부 합계 1,500,000원
이름  | 성별 | 회원구분 | 학생여부 | 납부금액 | 납부방법 | 비고 | 삭제
```

| 순서 | 입력 | 규칙 |
|---|---|---|
| 1 | 이름 | 필수, 앞뒤 공백 제거 후 1~50자. 동명이인은 별도 ID로 저장한다. 같은 차수 내 같은 이름은 확인을 요청하되 차단하지 않는다. |
| 2 | 성별 | 필수 선택, 남자 M / 여자 F |
| 3 | 회원구분 | 필수 선택, 목자 1 / 목동 2 / 양 3. 사이트 로그인 역할과 독립이다. |
| 4 | 학생여부 | 필수 선택, 학사 G / 학생 S. 회원구분에서 자동 추정하지 않는다. |
| 5 | 납부금액 | 필수, 1원 이상의 정수. 3자리 쉼표 표시를 지원하고 음수·소수·범위 초과를 거부한다. |
| 6 | 납부방법 | 계좌이체 1 / 현금납부 2. 등록 시 필수 |
| 7 | 비고 | 선택, 500자 이내. 따옴표·쉼표·한글을 보존하고 출력 시 인코딩한다. |

연번과 삭제 버튼은 조작용이다. 성별·회원구분·납부방법 코드는 [기존 입력 코드](WebRoot/common/js/custom.js)를 따른다. 학생여부는 신규 코드다.

### 4.1 편집과 저장

1. 유효한 명단을 안정적인 등록 ID 순으로 불러온다. 데이터가 없으면 바로 입력할 수 있도록 빈 행 하나를 표시한다. 빈 행도 연속해서 추가할 수 있다. 비고를 제외한 필수 항목이 누락되거나 납부금액이 잘못된 행은 행 번호와 항목을 알림창에 표시하고 입력값을 유지한다.
2. 행 추가 시 첫 입력에 초점을 둔다. 금액 변경·행 삭제에 따라 상단 인원과 합계 미리보기를 갱신하고 저장 전임을 표시한다. 실제 수입·현황은 저장 성공 후에만 바뀐다.
3. ‘행삭제’는 선택한 행만 화면에서 제거한다. 저장할 때 기존 등록 ID와 버전을 확인해 해당 행을 DB에서 삭제하고 총 등록비에서 납부액을 제외한다. 등록되지 않은 새 행은 삭제 요청을 보내지 않는다.
4. 완성된 신규·수정 행과 명시적인 삭제 요청만 한 트랜잭션으로 저장한다. 미완성인 기존 행은 DB에서 원래대로 유지한다. 저장 중 다른 사용자의 변경과 충돌하면 덮어쓰지 않고 전송한 작업 전체를 취소한다.
5. 납부금액은 저장 후 남을 금액이다. 30만 원 납부자가 같은 방법으로 20만 원을 더 내면 50만 원으로 수정한다. 금액이 감소하거나 납부방법을 정정하면 기존 값·변경 값과 사유를 확인한다.
6. 저장 중 중복 클릭을 막고 같은 요청 재전송이 신규 행을 중복 생성하지 않게 한다. 오래된 행 버전 충돌 시 덮어쓰기 없이 재조회와 재입력을 안내한다.

### 4.2 등록 취소·환불·오입력 정정

입력 열 7개는 유지한다. 행삭제는 실제 등록 데이터 삭제이며 취소 내역에 추가하지 않는다. 취소 자료가 있을 때만 ‘취소 내역’을 표시한다. 취소 내역은 같은 차수만 조회하고 취소일, 이름, 남은 금액, 납부방법을 보여 준다. 환불은 실제 송금·현금 반환이 끝난 뒤 담당자가 기록한다. 사이트가 은행으로 돈을 보내지는 않는다.

| 상황 | 허용 동작 | 인원 변화 | 등록비 변화 |
|---|---|---:|---:|
| 저장 전 빈 행 | 화면에서 제거 | 없음 | 없음 |
| 기존 등록 행삭제 후 저장 | 등록 원본 삭제. 작업 이력은 유지하고 실제 송금은 하지 않는다. | −1 | 기존 납부액만큼 감소 |
| 취소 전후 실제 환불 | 건별 환불액과 사유 입력. 0원 초과, 기존 잔액 이하만 허용 | 0 | 실제 환불액만큼 감소 |
| 잘못 입력한 금액·방법 | 정정 전후 값과 사유 기록. 돈의 이동이 없는 입력 실수임을 확인 | 0 | 정정 차액 |
| 취소 철회 또는 재등록 | 취소 내역에서 원래 ID로 복원, 사유 필수 | +1 | 0 |

- 등록 중인 명단에는 1원 이상만 허용한다. 전액 환불은 등록 취소 후 처리하며 잔액이 0원이면 복원할 수 없다.
- 취소 상태는 인원에서만 빠진다. 반환 전 금액을 이전 취소 내역에서 표시하고 전체 등록비에 포함한다. 취소 내역에서는 환불·입력 정정·복원만 허용한다. 환불 후 0원이 되면 방법을 NULL로 바꾸고 원래 방법은 이력에 남긴다. 부분 환불은 남은 금액과 방법을 유지한다.
- 취소와 환불은 독립된 작업이다. 한 번의 일괄 저장에 같은 기존 등록 ID의 작업은 하나만 보낸다. 함께 처리할 때는 취소 저장 후 취소 내역에서 환불을 저장한다. 취소만 성공했다면 잔액이 그대로 보여야 한다. 환불을 별도 지출로 다시 입력하지 않도록 안내한다.
- 금액 감소는 일반 편집 저장으로 처리하지 않는다. ‘실제 환불’과 ‘입력 정정’ 중 하나를 선택하고 사유를 1~200자로 입력한다. 환불은 서버에서 기존 잔액에서 환불액을 뺀다. 기존 납부방법을 바꾸는 것은 입력 정정일 때만 허용한다.
- ‘계좌이체 100만 원 + 현금 50만 원’처럼 서로 다른 방법을 한 행에 합산하거나 같은 사람을 두 행에 나누지 않는다. 혼합 납부가 실제로 필요하면 개발 전에 별도 수납 내역 테이블과 방법별 합계·환불 배분 규칙을 확정한다. 현재 범위는 개인별 단일 방법이다.

## 5. UM-05 수입관리 및 UM-06 지출관리

[수입관리](WebRoot/staff/income.aspx)와 [지출관리](WebRoot/staff/expenses.aspx)의 목록, 금액 합계, 등록·수정 폼, 삭제 확인, 증빙 조회 흐름을 유지한다. 상단 선택 기준은 미션 차수다.

### 5.1 수입의 첫 행

| 수입항목 | 수입내용 | 수입금액 | 수입일자 | 증빙자료 | 비고 |
|---|---|---:|---|---|---|
| 등록비 | 등록비 전체 | 1,500,000원 | — | — | 자동 집계 |
| 후원금 | 교회 후원 | 300,000원 | 2027-01-10 | 보기 | 예시 |

- **등록비 전체**는 항상 맨 위에 한 줄만 표시한다. 남은 납부금이 전혀 없으면 0원이다. 유효 등록자가 없어도 취소 후 미반환 금액이 남을 수 있다. 특정 일자나 영수증을 임의로 부여하지 않는다. 수동 수정·삭제·증빙 첨부는 불가하며 같은 차수 등록관리로 이동할 수 있다.
- 유효·취소 행의 잔액을 조회 시 합산한다. 자동 행은 수동 거래 테이블에 복제하지 않는다. 등록 취소만으로 금액이 바뀌지 않는다. 환불과 정정 결과는 저장 직후 목록·현황에 동일하게 반영한다.
- 수동 수입 분류에서 예약 명칭 ‘등록비’, ‘등록비 전체’, ‘수양회비’를 제외한다. 서버와 DB도 동일하게 차단한다. 등록비 수납·환불은 등록관리에서만 처리한다. 지출 분류에 ‘등록비 환불’을 생성하지 못하게 한다. 수동 거래 내용에 유사한 문구가 있으면 중복 여부를 확인한다.
- 수동 수입 목록은 등록비 아래에 표시한다. 상단 총수입은 등록비와 수동 수입의 합계다. 자동 행은 페이징과 관계없이 한 번만 집계한다.

### 5.2 수동 거래 공통 사양

| 항목 | 동작 |
|---|---|
| 목록 | 연번, 수입/지출항목, 내용, 금액, 일자, 증빙자료, 비고. 수동 거래는 거래일 내림차순, 같은 날은 ID 내림차순 |
| 항목 | 필수. 유형별 코드 목록에서 선택한다. 새 코드는 ‘코드관리’에서 등록한다. |
| 내용 | 필수, 공백 제외 유효한 내용 1~200자 |
| 금액 | 필수, 양의 원화 정수. 0원·음수·소수 거부. 지출도 양수로 보관한다. |
| 일자 | 필수, 유효한 달력 날짜. 기본값 한국 기준 오늘. 사전 준비·사후 정산을 위해 행사 기간 밖도 허용한다. |
| 증빙자료 | 선택 1개, 첨부·조회·교체·명시적 삭제. 새 파일이 없으면 기존 파일을 유지한다. |
| 비고 | 선택, 1,000자 이내 |
| 저장·삭제 | 차수, 유형, 항목, 금액을 확인하고 실행한다. 금액 감소·삭제 시 사유 입력이 필수다. 성공 후 선택 차수 목록·합계를 다시 조회한다. 취소 시 원본을 유지한다. |

- 분류 예시로 수입은 후원금·기타수입, 지출은 항공료·숙박비·식비·교통비·의료물품비·기타지출을 제공한다. 모든 차수에서 공유하는 미션 전용 분류다. 수입·지출 목록에서 ‘신규’는 거래 입력 폼을 열고 ‘코드관리’는 해당 유형의 코드 목록을 연다.
- 지출에는 자동 행이 없다. 빈 목록은 0원이다. 지출이 수입을 초과해도 저장할 수 있고 잔액은 음수로 표시한다.
- 상세 조회·수정·삭제 시 거래 ID, 차수 ID, 거래 유형을 함께 확인한다. 편집 중 다른 차수나 유형으로 이전하는 기능은 제공하지 않는다.

**분류 운영** — 힐링미션 수입·지출 코드는 모든 차수에 공통으로 적용하며 적용 범위 확인창을 띄우지 않는다. 등록비는 수정·중지할 수 없는 고정 수입 코드다. 수입관리와 전체현황은 이 코드에 연결된 차수별 자동 집계 금액을 표시한다. admin과 manager는 힐링미션 수입·지출코드관리에서 1~50자의 분류명을 등록할 수 있다. 앞뒤 공백을 없애고 연속 공백은 하나로 정리한다. 같은 유형에서 공백 제거 후 같은 이름은 비활성 항목까지 포함해 중복을 막는다. admin과 manager 모두에게 기존 분류의 사용 중지·재사용 기능을 제공한다. 이미 사용한 분류명은 바꾸거나 삭제하지 않는다. 과거 거래를 수정할 때 기존 비활성 분류를 유지하거나 사용 중인 분류로 교체할 수 있다.

**현지 지출** — 장부에는 원화 정수만 넣는다. 원화 청구액이 있으면 그 금액을 적용한다. 없으면 담당자가 확인한 환산 기준을 적용해 거래별로 원 단위 반올림한다. 비고에 원통화·금액·기준일·환율의 방향·출처를 남긴다. 예를 들어 ‘예시 100,000 UGX × 0.37 KRW/UGX = 37,000원, 2027-01-10 환전 영수증’처럼 적는다. 예시 환율은 테스트용이다. 환전 자체와 현지 물품 구입을 모두 비용으로 기록하지 않는다.

### 5.3 파일 처리

관리 첨부와 거래 증빙 모두 제안 기본값은 PDF/JPEG/PNG 1개, 최대 10 MiB다. 기존 운영 업로드 제한과 실제 필요한 문서 형식을 출시 전에 대조한다. 확장자, 파일 형식과 크기를 서버에서 검증한다. 사용자 파일명은 표시용으로만 저장한다.

비공개 저장소를 설정하고 서버에서 매번 새 파일 키를 발급한다. 최종 키는 uganda/{mission 또는 payment}/{GUID}.{검증된 확장자}로 정한다. 아직 발급되지 않은 신규 차수 ID에 의존하지 않는다. 차수와 파일의 소속은 DB 행에서 확인한다. 기존 수양회 _attatch 폴더와 분리하고 FTP 동기화 대상에서 제외한다. 웹 루트 밖을 우선하며 호스팅 제약 시 정적 접근이 차단된 폴더를 쓴다.

| 순서 | 수행 | 실패 처리 |
|---|---|---|
| 1 | 권한·입력 확인 후 비공개 임시 영역에 업로드하고 검증 | 임시 파일 삭제. 기존 DB와 파일 보존 |
| 2 | 새 키로 최종 위치에 이동하고 읽기 가능 여부 확인 | 새 임시 파일 정리. DB 저장 중단 |
| 3 | 저장 SP에 파일 메타데이터와 KEEP, REPLACE, REMOVE 중 하나 전달 | 롤백 확정 시 새 파일만 정리. 응답이 끊기면 요청 ID로 커밋 여부를 확인하기 전 어떤 파일도 지우지 않는다. |
| 4 | 저장 성공 후 기존 키가 더 이상 참조되지 않는지 확인 후 정리 | 정리 실패는 재처리 목록에 남기고 정상 거래를 다시 저장하지 않는다. |

신규 무첨부는 KEEP으로 빈 상태를 유지한다. 삭제 시에도 참조가 사라진 파일을 같은 절차로 정리한다. 장시간 남은 임시·미참조 파일은 처리 중 요청을 제외하고 DB 참조 여부를 다시 대조한다. 다운로드는 권한·차수·대상 유형·대상 ID 검사 후 DB에 기록된 키로만 제공한다. 사용자 입력 경로를 직접 열지 않는다.

다운로드 예시는 /uganda/file.ashx?missionId=41&kind=payment&id=19&cashType=1 이다. kind=mission은 id와 missionId가 같아야 한다. kind=payment는 cashType 1/2를 추가로 받아 DB 행의 거래 유형까지 일치시킨다. 파일이 없거나 소속이 다르면 404로 종료한다. 허용된 MIME과 안전하게 인코딩한 다운로드 이름으로 응답한다.

## 6. UM-07 전체현황

[실무자 현황](WebRoot/staff/status.aspx)의 탭과 항목별 합계 표를 참조한다. 탭은 **등록현황**, **수입지출현황** 두 개다. 차수 전환 시 현재 탭을 유지하고 같은 차수의 데이터만 새로 조회한다.

### 6.1 등록현황

- 맨 위에 유효 등록 인원과 전체 등록비를 표시한다. 동명이인을 별도 인원으로 집계한다. 취소·삭제 행은 인원에서 제외한다. 등록관리와 전체현황 상단에는 총 등록비와 인원만 표시한다.
- 보조 지표로 학사/학생, 남자/여자, 목자/목동/양 각각의 유효 인원 및 전체 등록비의 계좌이체/현금납부 금액을 구분한다. 서로 다른 분류 축을 더하지 않는다.
- 요회별 표, 미등록 포함 토글, 완전·부분등록, 참석현황 탭은 두지 않는다. 빈 차수는 모두 0명·0원이다.

### 6.2 수입지출현황

상단에는 총수입, 총지출, 잔액을 표시한다. 하단에는 항목별 수입·지출 금액 및 각 합계를 표시한다. 좁은 화면에서는 두 표를 세로로 배치한다. 수입 첫 항목은 등록비다. 수동 거래가 없는 분류는 생략한다.

| 지표 | 동일 차수 기준 산식 |
|---|---|
| 등록 인원 N | reg_state=A인 행 수. 이름 DISTINCT 사용 금지 |
| 등록비 R | 유효(A) 잔액 합계 + 취소(C) 잔액 합계. 삭제(D)는 0원. 환불액은 잔액에서 이미 차감했으므로 다시 빼지 않는다. |
| 추가 수입 I | 수동 거래 중 cash_type=1 금액 SUM |
| 지출 E | 수동 거래 중 cash_type=2 금액 SUM |
| 총수입 T | R + I |
| 잔액 B | T − E |

NULL 합계는 0으로 처리한다. 등록과 거래 원본을 차수 ID로 직접 조인해 행 수가 곱해지지 않도록 각각 집계한 뒤 결합한다. 조회 시 동일한 기준 시점의 자료를 사용한다. 브라우저에서 현재 표시 중인 행만 합산해 결산하지 않는다.

### 6.3 인수용 계산 예시

제12차에 가명 A(학사·계좌이체 100만 원), B(학생·현금납부 50만 원)를 먼저 등록한다. 추가 수입은 후원금 30만 원과 기타수입 5만 원, 지출은 항공료 90만 원과 식비 10만 원이다. 제13차에는 별도 70만 원 납부자 1명을 둔다.

| 순차 작업 | 등록 인원 | 등록비 | 총수입 | 총지출 | 잔액 |
|---|---:|---:|---:|---:|---:|
| 제12차 최초 조회 | 2 | 1,500,000 | 1,850,000 | 1,000,000 | 850,000 |
| C(학생)가 20만 원 계좌이체 후 등록 | 3 | 1,700,000 | 2,050,000 | 1,000,000 | 1,050,000 |
| B 등록 취소, 환불 전 | 2 | 1,700,000 | 2,050,000 | 1,000,000 | 1,050,000 |
| B에게 현금 20만 원 환불 | 2 | 1,500,000 | 1,850,000 | 1,000,000 | 850,000 |
| B에게 나머지 30만 원 환불 | 2 | 1,200,000 | 1,550,000 | 1,000,000 | 550,000 |
| 기타수입 5만 원 삭제 | 2 | 1,200,000 | 1,500,000 | 1,000,000 | 500,000 |
| 항공료를 150만 원으로 수정 | 2 | 1,200,000 | 1,500,000 | 1,600,000 | -100,000 |
| 제13차 조회 | 1 | 700,000 | 700,000 | 0 | 700,000 |

B 취소 직후 유효 등록분 120만 원과 취소 잔액 50만 원을 합하면 170만 원이다. 계좌이체 120만 원과 현금 50만 원을 합해도 같은 값이 나와야 한다. B 환불 두 건은 현금 잔액만 감소시키며 지출 100만 원은 유지된다.

## 7. SQL Server 데이터 설계안

기존 ubfgj3 DB의 dbo 스키마에 기능을 추가한다. 수양회 테이블에 가상 수양회·요회·회비를 넣지 않는다. 공용 사용자 인증 및 menu_master는 기존 구조를 사용한다. 아래 이름과 자료형은 구현 기준안이다. 운영 DB에서 객체 충돌, SQL Server 버전, 호환성 수준, 계정 권한을 먼저 확인한다.

### 7.1 테이블

모든 업무 테이블의 기본키 seq는 INT IDENTITY PK, 생성·수정 이력은 created_at, updated_at DATETIME2(0) UTC 및 created_by, updated_by NVARCHAR(256) 로그인 ID로 관리한다. 변경 가능한 행은 rv ROWVERSION을 둔다. 아래에서 ?는 NULL 허용이다.

| 테이블 | 열 | 제약 및 용도 |
|---|---|---|
| uganda_mission | mission_no INT, mission_name NVARCHAR(100), place NVARCHAR(200), start_date DATE, end_date DATE | 차수 양수, 차수 식별용으로 mission_no에 UNIQUE, 같은 미션명 반복 허용, 종료일 ≥ 시작일 |
| 위와 동일 | introduction NVARCHAR(MAX)?, bank_info NVARCHAR(300)?, is_active BIT NOT NULL DEFAULT 0 | is_active=1 필터 UNIQUE 인덱스. 첨부 메타데이터 포함 |
| uganda_registration | mission_seq INT FK, person_name NVARCHAR(50), gender CHAR(1), member_type TINYINT, student_type CHAR(1) | M/F, 1/2/3, G/S CHECK. 이름은 UNIQUE로 제한하지 않는다. |
| 위와 동일 | paid_amount DECIMAL(18,0), pay_method TINYINT?, memo NVARCHAR(500)? | 금액 ≥ 0. 0이면 방법 NULL, 양수면 IS NOT NULL 및 1/2를 명시적으로 검사 |
| 위와 동일 | reg_state CHAR(1) DEFAULT 'A', cancelled_at DATETIME2(0)? | A 유효 / C 취소 / D 삭제. C만 취소시각 필수, A·D는 NULL. D는 잔액 0 필수 |
| uganda_cash_item | cash_type TINYINT, item_nm NVARCHAR(50), enabled BIT DEFAULT 1, normalized_name AS REPLACE(item_nm, N' ', N'') PERSISTED | 1 수입 / 2 지출. UNIQUE(cash_type,normalized_name), UNIQUE(seq,cash_type). 예약 명칭 금지 |
| uganda_payment | mission_seq INT FK, cash_type TINYINT, cash_item_seq INT, payment_item NVARCHAR(200) | (cash_item_seq,cash_type) 복합 FK로 분류 유형 일치. 자동 등록비 행 저장 금지 |
| 위와 동일 | payment DECIMAL(18,0), payment_dt DATE, payment_item_desc NVARCHAR(1000)? | 금액 > 0, 첨부 메타데이터 포함 |

- 두 첨부 대상에 file_key NVARCHAR(260)?, file_name NVARCHAR(255)?, file_size BIGINT?, file_mime VARCHAR(100)?를 둔다. 파일이 없을 때 모두 NULL이다.
- 두 mission_seq 모두 uganda_mission(seq)를 참조하며 연쇄 삭제를 허용하지 않는다. 거래가 있는 분류를 물리 삭제하지 않는다. 과거 조회에서는 비활성 분류도 표시한다.
- 인덱스 후보는 등록(mission_seq,seq) INCLUDE(paid_amount,pay_method,gender,member_type,student_type), 거래(mission_seq,cash_type,payment_dt DESC,seq DESC) INCLUDE(cash_item_seq,payment)다. 실제 실행 계획으로 검토한다.
- 합계는 SQL에서 충분한 정밀도로 계산한다. C# decimal 변환 범위와 JavaScript 정수 정밀도를 검증하고 큰 값은 문자열로 전달한다. 소수는 SQL 파라미터 바인딩 전에 거부한다.
- 중복 전송 방지를 위해 uganda_write_request(request_id UNIQUEIDENTIFIER PK, actor NVARCHAR(256), operation VARCHAR(50), mission_seq INT NULL, payload_hash BINARY(32), result_seq INT NULL, completed_at DATETIME2)를 필수로 둔다. 같은 요청 ID·사용자·작업·대상·내용의 성공 요청에만 기존 처리 결과를 반환하고 ID 재사용 충돌은 거부한다. 동일 내용이라도 다른 요청 ID면 별도 업무로 간주한다. 업무 트랜잭션에 포함하며 원본 명단은 기록하지 않는다.
- 필수 변경 이력 uganda_change_log는 아래 7.1.1을 따른다. 요청 및 변경 이력의 mission_seq는 삭제 후에도 남기며 공통 분류 작업은 NULL로 둔다.

#### 7.1.1 변경 이력과 재전송

| 열 | SQL 형식 | 작성 규칙 |
|---|---|---|
| seq, request_id | BIGINT IDENTITY PK, UNIQUEIDENTIFIER NOT NULL | 요청 하나에 여러 행을 기록할 수 있으므로 로그의 request_id는 고유키가 아니다. |
| mission_seq, entity, entity_seq, action | INT NULL, VARCHAR(30), INT, VARCHAR(30) | 대상 차수·종류·행 ID·행위. 삭제 이후에도 기록을 유지한다. |
| old_amount, new_amount | DECIMAL(18,0) NULL | 납부·거래 변경 전후. 생성 전·삭제 후처럼 값이 없는 경우 NULL. 실제 0원과 구분한다. |
| old_method, new_method, old_state, new_state | TINYINT NULL 두 개, CHAR(1) NULL 두 개 | 납부방법과 등록 상태 전후. 환불액은 REFUND 행의 이전 금액 − 이후 금액이다. |
| old_mission_seq, new_mission_seq | INT NULL 두 개 | 최초 활성화와 전환의 이전·이후 대상 |
| reason, actor, changed_at | NVARCHAR(200) NULL, NVARCHAR(256), DATETIME2(0) UTC | 변경 사유, 서버 사용자 ID, DB UTC 시각. 사유에 개인정보를 쓰지 않도록 안내 |

1. 등록·거래의 생성/수정/취소/복원/환불/정정/삭제, 차수 변경·전환, 분류 변경을 행 단위로 기록한다. 최초 활성화의 이전 ID는 NULL이다. 성공한 상태 변경마다 로그를 쓴다. 이름·계좌·파일·비고 원문은 복제하지 않는다. 앱 계정에 로그 직접 수정·삭제 권한을 주지 않는다.
2. 쓰기 SP는 요청 ID를 잠금으로 선점한 뒤 중복 여부를 검사한다. 성공한 재시도는 행 버전 검사보다 먼저 판정한다. 동일 요청은 추가 처리 없이 기존 ID와 성공 여부를 돌려주고 최신 목록을 재조회한다. 다른 사용자의 결과는 돌려주지 않는다.
3. 요청 기록, 업무 변경, 변경 로그를 같은 트랜잭션에 넣는다. 로그 입력이 실패해도 전부 롤백한다. 감사 로그를 현재 잔액에 다시 더하지 않는다. 보관기간과 조회 담당자는 운영 전 확정한다.

### 7.2 저장 프로시저 계약

각 이름 앞에는 **dbo.SP_uganda_**를 붙인다. 예를 들어 mission_get_list는 dbo.SP_uganda_mission_get_list다. 차수에 속하는 등록·거래·현황 조회는 mission_seq를 명시하며 모든 변경은 인증된 서버가 actor와 request_id를 제공한다. 수정·삭제 시 expected_rv BINARY(8)를 비교한다. 클라이언트가 전달한 사용자명이나 합계는 신뢰하지 않는다.

| SP 접미사 | 주요 입력 | 결과 및 처리 |
|---|---|---|
| menu_get_access | 없음 | 신규 메뉴 6건의 seq, parent_seq, menu_depth, menu_order, menu_path, menu_auth, menu_nm을 반환. 중복·누락·잘못된 부모는 공개하지 않는다. |
| mission_get_list | 없음 | seq·차수·명칭·기간·장소·사용·rv 목록. 전환 모달과 업무 드롭다운 공용 |
| mission_get_active | 없음 | 현재 사용 차수 ID·표시명·rv 또는 0행 |
| mission_get_detail | mission_seq | 편집 정보·첨부 메타데이터·rv |
| mission_save | 신규/수정 ID, 수정 시 rv, 관리 필드, 파일 변경 지시, 기존 활성 정보 | 중복·기간 검사 후 저장. 최초 차수만 자동 활성화하고 이후 저장 시 사용 상태를 유지한다. 확정 ID·rv 반환 |
| mission_set_active | 대상 ID, 기존 활성 ID·rv | 대상 존재 및 동시성 확인, 기존 해제와 신규 활성화, 현재 활성 정보 반환 |
| mission_dependency_check | mission_seq | 등록·거래 건수 및 활성 여부 |
| mission_delete | mission_seq, rv | 잠금 후 의존성 재검사, 빈 비활성 차수만 삭제 |
| registration_get_list | mission_seq, 상태 A 또는 C | 해당 상태의 등록 ID·7개 필드·상태·취소일·rv, 차수 전체의 유효 인원 및 등록비 구분 합계 |
| registration_save_batch | mission_seq, 변경 행 TVP | 일괄 검증·추가·수정·삭제, 저장 건수 및 최신 합계 반환 |
| cash_item_get_options | cash_type, include_disabled | 사용 가능한 수동 분류를 이름순 반환. 관리 시 비활성 포함 |
| cash_item_insert | cash_type, item_nm | 중복·예약명 검사 후 새 ID 반환 |
| cash_item_set_enabled | seq, cash_type, enabled, rv | admin과 manager 허용. 기존 거래는 변경하지 않는다. |
| write_request_get | request_id, actor | 본인의 성공한 요청 여부 및 확정된 대상 ID를 확인한다. |
| payment_get_list | mission_seq, cash_type | 수입은 자동 행과 수동 목록, 지출은 수동 목록. 별도 결과 집합으로 총액 반환 |
| payment_get_detail | mission_seq, cash_type, seq | 단일 수동 거래·첨부·rv |
| payment_insert | mission_seq, cash_type, 분류·내용·금액·일자·비고·첨부 | 분류 유효성 검사, ID 반환 |
| payment_update | 위 입력, seq, rv, 파일 변경 지시 | 같은 차수·유형의 행 1개만 갱신 |
| payment_delete | mission_seq, cash_type, seq, rv | 수동 행만 삭제하고 정리할 파일 키 반환 |
| file_get | mission_seq, 대상 구분, 대상 ID, 거래 시 cash_type | 관리 첨부 또는 증빙의 소속 확인 후 저장 키와 원래 이름 반환 |
| status_get | mission_seq | ① 인원·유효분·취소 잔액·등록비·추가수입·총수입·지출·잔액 ② 등록 분류별 집계 ③ 수입 항목별 ④ 지출 항목별 결과 집합 |

**공통 집계** — dbo.vw_uganda_income_source를 제안한다. A와 C의 잔액을 합한 차수별 등록비 집계 결과를 차수 마스터에 LEFT JOIN해 0원도 보존하고 수동 수입과 UNION ALL한다. 자동 행은 source_kind='REGISTRATION', 거래 ID NULL, 수동 행은 'MANUAL'과 실제 거래 ID를 반환한다. payment_get_list와 status_get 모두 같은 소스를 사용한다. 지출은 유형 2로 제한한다. [기존 목록 SP](DB/StoredProcedure/SP_staff_payment_get_list.sql)는 저장소에서 개별 정의를 확인할 수 없는 SP_income_get_list를 호출한다. 신규 기능은 해당 내부 구현에 의존하지 않는다.

**일괄 입력** — dbo.UgandaRegistrationChangeType TVP에 client_row_no, op, seq?, expected_rv?, 등록 7개 필드, refund_amount?, reason?을 둔다. 차수는 상위 파라미터로만 받는다. 신규 ID 조작, 중복 대상, 소속 불일치, 오래된 버전은 행 번호와 오류 코드로 반환한다. SqlParameter의 Structured 및 TypeName 전달을 [EfStoredProcedure](WebRoot/App_Code/EfStoredProcedure.cs)에서 통합 테스트한다.

| op | 기존 상태 → 결과 | 필수값과 검증 |
|---|---|---|
| I 신규 | 없음 → A | seq와 rv는 NULL. 4장의 신규 입력 검증 적용 |
| U 수정 | A → A | 기존 ID·rv와 전체 입력. 잔액 감소 또는 기존 양수의 방법 변경은 거부. 0원에서 입금 시 방법 선택 |
| C 취소 | A → C | ID·rv·사유. 금액 불변, 취소일 기록 |
| R 복원 | C → A | ID·rv·사유. 금액 불변, 취소일 초기화 |
| F 환불 | A 또는 C 유지 | ID·rv·사유·환불액. 원래 잔액과 비교해 초과·중복 거부. 기록 행위 REFUND |
| E 입력 정정 | A 또는 C 유지 | ID·rv·사유·정정 후 금액과 방법. 다른 필드는 유지한다. 기록 행위 CORRECTION |
| D 삭제 | A → D | ID·rv·사유. 기존 잔액이 0일 때만 허용 |

허용되지 않은 필드는 NULL로 보낸다. 변경 유형·원래 상태·잔액·금액 제한은 SP에서도 확인한다. 유효한 등록을 모두 제거하더라도 취소·삭제 이력과 미반환 잔액은 보존한다.

**트랜잭션** — SET XACT_ABORT ON, TRY/CATCH, 실패 시 ROLLBACK과 THROW를 적용한다. 전환은 공통 잠금으로 직렬화하고 기존 활성 해제 후 대상 활성화를 같은 트랜잭션에서 수행한다. 필터 인덱스는 최대 1개를 보장하고 저장·삭제 SP가 최초 생성 이후 최소 1개를 유지한다. 합산 결과는 한 번의 조회에서 일관되도록 개발 DB에서 허용된 SNAPSHOT 트랜잭션 또는 짧은 SERIALIZABLE 트랜잭션에서 대상 자료를 임시 테이블에 한 번 담아 모든 결과 집합에 재사용한다. DB 전체의 격리 설정을 임의로 바꾸지 않는다. 오류는 중복·소속 오류·동시 변경·의존 자료·검증 실패로 구분해 사용자 문구로 바꾼다.

## 8. 웹 구현 지침과 작업 분해

| 작업 | 대상 파일 및 기준 |
|---|---|
| 공통 | WebRoot/App_Code/UgandaMissionHelper.cs에 접근 검사, 선택 차수 검증, 표시명, 금액 검증, SP 호출 공통 처리. CodeHelper.RetreatCode를 미션 ID로 사용하지 않는다. |
| 관리 | WebRoot/uganda/mission.aspx 및 .aspx.cs. staff/retreat의 목록·편집 모드 참고 |
| 등록 | WebRoot/uganda/registration.aspx 및 .aspx.cs, common/js/uganda-registration.js. 기존 custom.js의 수양회 전용 열 인덱스·구분자 직렬화와 분리 |
| 회계 | WebRoot/uganda/income.aspx, expenses.aspx 및 각각의 .aspx.cs. 공용 폼·목록 컨트롤을 사용하고 페이지에서 거래 유형을 고정 |
| 현황 | WebRoot/uganda/status.aspx 및 .aspx.cs. 두 탭과 서버 합계. WebRoot/uganda/file.ashx에 관리 첨부·거래 증빙 다운로드 구현 |
| 내비게이션 | usercontrol/top_nav.ascx와 코드 비하인드, common/js/custom.js, usercontrol/left_menu.ascx.cs, page_header의 소속 갱신·안내 분리. WebRoot/uganda/switch.ashx에 상단 전환 POST 연결. Global.asax에서 /uganda-home 리디렉션 처리 |
| 스타일 | master/master_main.master와 로컬 Tailwind, custom.css 재사용. 전용 스타일은 common/css/uganda.css에 범위를 한정하고 캐시 버전 갱신 |
| DB·문서 | DB/Migration, DB/StoredProcedure, DB/DB.sqlproj에 개별 스크립트를 기존과 같이 None Include로 등록, WebRoot/doc/tech_doc.md와 운영 절차 갱신 |

- ASP.NET Web Site의 CodeFile·Inherits와 클래스명을 기존 페이지와 분리한다. .aspx 및 .cs는 UTF-8 BOM, CRLF로 저장한다. [README 개발 기준](README.md)을 따른다.
- 공통 상단이 모든 페이지에서 실행되므로 수양회 화면이 미션 조회 실패로 중단되지 않게 한다. 상단 전환 모달과 본문 저장은 별도 ValidationGroup을 사용한다. ViewStateUserKey, 요청 위조 방지, POST 변경, 서버 입력 검증, 파라미터 바인딩, HTML 인코딩을 적용한다.
- 320px·390px에서는 등록 행을 카드로 쌓거나 표 내부에서만 스크롤한다. 문서 전체에 가로 넘침이 없어야 한다. 금액은 숫자 키패드, 입력별 레이블과 오류 연결, 모달 초점 복귀·Escape 닫기, 긴 이름·큰 금액의 줄바꿈을 확인한다.
- 네트워크 실패 시 성공으로 표시하지 않는다. 동일 요청 재시도 및 최신 결과 확인을 제공한다. 운영 오류에는 요청 ID를 표시하고 SQL, 물리 경로, 계좌 등 민감한 정보는 노출하지 않는다.

### 구현 순서

1. 운영 메뉴·역할·SQL 호환성·증빙 저장 위치를 읽기 전용으로 확인하고 1.1의 업무 정책을 확정한다.
2. 개발 DB에 테이블·제약·TVP·뷰·SP를 배포하고 집계와 전환 동시성 테스트를 통과한다.
3. 관리 화면·차수 선택·상단 전환·메뉴를 개발 환경에서 연결한다.
4. 명단 일괄 저장과 자동 등록비를 구현하고 6.3 수치로 검증한다.
5. 수동 수입·지출·증빙과 현황을 연결하고 권한·모바일·기존 수양회 회귀 테스트를 진행한다.
6. 운영 배포 리허설과 복구 검증 후 아래 순서로 운영에 반영한다.

## 9. 운영 반영 계획

**출시 완료에는 운영 DB 적용이 포함된다.** [GitHub Actions](.github/workflows/deploy.yml)는 main push 또는 수동 실행 시 WebRoot만 FTP로 전송한다. [솔루션](ubfgj3.slnx)에서도 DB 자동 빌드·배포가 꺼져 있다. 웹 배포 성공만으로 DB 적용을 판단할 수 없다.

### 9.1 개발 산출물

- DB/Migration/YYYYMMDD_uganda_mission_schema.sql — 업무·기술 테이블, FK, CHECK, 인덱스, TVP, 뷰, 기본 분류. 날짜는 실제 배포일로 정한다.
- DB/Migration/YYYYMMDD_uganda_mission_menu.sql — 운영 메뉴 백업, 순서 조정 및 권한 등록. 스키마와 분리해 웹 준비 후 실행한다.
- DB/Migration/YYYYMMDD_uganda_mission_verify.sql — 객체·권한·인덱스·메뉴·중복·활성 수·집계 대사 결과를 반환하는 읽기 전용 검증.
- DB/Migration/YYYYMMDD_uganda_mission_rollback.sql — 신규 메뉴 비노출과 순서 복원, 버전별 복구 절차. 운영 데이터가 존재하는 테이블을 자동 삭제하지 않는다.
- DB/StoredProcedure/SP_uganda_*.sql — SP별 CREATE OR ALTER 스크립트. [통합 생성 스크립트](DB/Build-AllStoredProcedures.ps1)를 실행해 All_SP_LIST.sql을 함께 커밋한다. 통합본과 개별본의 정의 일치를 검사한다.
- 릴리스 기록에 적용 커밋, DB 대상, 백업 위치, 실행자, 적용 시각, 스크립트 목록, 검증·복구 결과를 남긴다. 자격증명과 실제 참가자 정보는 제외한다.

### 9.2 적용 순서와 중단 기준

| 단계 | 수행 내용 | 통과 조건 |
|---|---|---|
| 사전 | 운영과 같은 환경에서 신규 설치·재실행·복구 리허설. 운영 DB와 웹·파일 백업, 복원 가능 여부, 현재 활성 수양회 및 기존 합계 기록 | 복구 경로와 기존 기준값 확보 |
| DB 선배포 | 실제 대상 DB 확인 후 스키마 → TVP·뷰 → 개별 신규 SP → 필요한 실행·타입 참조 권한 순으로 적용. 통합본 전체 실행은 기존 SP 변경 차이를 검토한 경우에만 수행 | 신규 객체 및 권한 정상, 기존 웹 정상, 메뉴 미공개 |
| 웹 | DB 준비 후 main 병합·FTP 배포. 운영 설정과 업로드 폴더 유지, 페이지 컴파일·인증·상단 동작 확인. 메뉴 적용 전 새 전환 버튼과 직접 접근은 비활성으로 유지 | 기존 페이지·로그인·수양회 전환 정상 |
| 메뉴 공개 | 메뉴 스크립트 적용 후 노출 조건 활성화. 부모와 하위 경로, 역할별 접근, 모바일 메뉴 확인 | 신규 메뉴 6건, 정확한 순서, 중복 없음 |
| 운영 확인 | 검증 SQL과 승인된 계정으로 조회 검증. 실제 차수와 자료는 담당자가 확정한 값만 등록한다. 테스트용 금액·가명은 운영에 남기지 않는다. | 0건 상태 또는 실제 명단·수입·지출의 합계 일치, 기존 기준값 보존 |
| 사후 | 오류 로그, 파일 접근 실패, 전환 충돌, 중복 입력과 합계 불일치를 점검하고 담당자에게 명단→결산 사용 순서 전달 | 미해결 데이터 손상·권한·정산 오류 없음 |

배포 상태는 신규 메뉴 6건의 정확한 등록과 부모 관계, 경로, 각 기능에 맞는 역할을 서버에서 확인한다. 배포가 불완전하면 미션 링크·전환·직접 URL·저장·다운로드를 차단한다. 공용 메뉴와 좌측 메뉴에서도 미공개 미션 링크만 제외한다. 신규 SP가 없는 이전 DB나 조회 실패 시에도 수양회 메뉴 구성은 계속한다. DB 단계 오류 시 웹 배포를 중단한다. 메뉴 오배치, 권한 노출, 금액 불일치, 수양회 기능 장애가 발견되면 공개를 중지한다.

### 9.3 복구

1. 신규 쓰기와 전환을 차단하고 메뉴 스냅샷으로 기존 순서를 복원한다. 메뉴 제거 후 직접 URL도 거부됨을 확인한다.
2. 마지막 정상 웹 버전을 복원하고 상단·로그인·기존 수양회 업무를 확인한다. 문제 발생 버전, 적용 SQL과 처리된 요청 ID를 보관한다.
3. 신규 자료와 증빙은 별도 백업한다. 기존 DB 전체 복원으로 배포 이후 정상 거래가 유실되지 않게 한다. 데이터가 있으면 신규 객체를 유지한 채 수정 배포를 우선한다.
4. 설치 취소가 필요한 빈 환경에서만 의존성 역순으로 SP·뷰·TVP·자식 테이블·부모 테이블을 정리한다. 운영 재개 전 등록비·수입·지출·잔액을 다시 대사한다.

## 10. 인수 테스트 및 완료 조건

아래 항목은 **실행할 테스트**다. 개발·검증 환경에서 결과와 근거를 기록하고 운영에서는 실제 데이터 변경을 최소화한다.

| ID | 시나리오 | 기대 결과 |
|---|---|---|
| AC-01 | 메뉴 SQL을 두 번 실행 | 기존 상대 순서 유지, 실무자 → 우간다실무 → 시스템, 힐링미션 수입·지출코드관리 바로 아래 힐링미션관리, 네 하위 링크 각 1개 |
| AC-02 | admin/manager/user/비로그인으로 메뉴·직접 URL·저장 POST·파일 접근 | 2.1 권한표와 일치. 거부 시 데이터 변경·파일 노출 없음 |
| AC-03 | 0건에서 미사용으로 최초 생성 시도, 같은 이름으로 다음 차수 생성, 중복 번호·기간 역전 | 최초 강제 활성, 이름 반복 허용, 중복 번호와 기간 역전 거부 |
| AC-04 | 두 번째 차수 생성, 활성 교체, 의존성 있는 차수 삭제 | 활성 1건, 기존 기록 보존, 삭제 차단 및 건수 표시 |
| AC-05 | 사용자 A가 차수 선택, B가 상단 전환, A가 편집 저장 | A의 저장을 거부한다. 새로 조회하면 변경된 차수가 보인다. |
| AC-06 | 수양회와 미션 각각 전환, 같은 시점에 두 미션 전환 요청 | 상대 영역 불변, 동시 요청 중 오래된 요청은 충돌 안내, 활성 1건 |
| AC-07 | 등록 화면 열기, 여러 행 추가·변경·명시적 삭제·취소 | 차수 선택과 지정한 7개 입력만 제공. 제외 대상 필드와 해당 필드에 대한 검증은 없다. 지정된 필수 입력은 검증한다. 취소 시 원본 유지 |
| AC-08 | 동명이인, 0원, 양수인데 납부방법 없음, 음수·소수·빈 금액 | 동명이인은 허용하고 0원은 거부, 잘못된 행은 위치와 누락 항목을 표시하고 완성된 행만 저장 |
| AC-09 | 행 하나 충돌, 타 차수 ID 변조, 저장 버튼 중복 클릭, 통신 재시도 | 오염·부분 저장·중복 생성 없음. 오류 후 입력 복구 가능 |
| AC-10 | 빈 차수 수입 조회, 등록비 수동 등록·수정·삭제 시도 | 등록비 전체 0원 한 행, 자동 행 조작 거부 |
| AC-11 | 6.3의 작업을 순서대로 실행 | 모든 단계에서 등록·수입·지출·전체현황의 인원과 원 단위 금액 일치 |
| AC-12 | 수동 수입/지출 신규 분류, 거래 추가·수정·삭제, 유형 불일치 | 올바른 유형만 허용, 해당 차수 합계만 변경, 과거 분류 보존 |
| AC-13 | 증빙 첨부·유지·교체·삭제, 형식·크기 오류, 저장 실패 | 정상 파일만 접근 가능. 실패 시 기존 파일·DB 유지. 차수와 파일의 소속 불일치·직접 정적 경로 접근 차단 |
| AC-14 | 전체현황 두 탭, 0건·음수 잔액·다수 거래 | 등록 총인원 중심, 분류별 검산 일치, 참석 탭 없음, 금액 중복 없음 |
| AC-15 | 320px·390px·데스크톱에서 메뉴·모달·7개 필드·저장·증빙·표 사용 | 문서 가로 넘침 없음, 입력과 버튼 접근 가능, 금액·제목 잘림 없음 |
| AC-16 | 기존 수양회 관리, 요회 구성원, 수입·지출, 현황, 식사 조사, 계정 접근 회귀 | 기존 자료·활성값·권한·첨부·집계 유지 |
| AC-17 | DB 선배포, 웹 배포, 메뉴 공개, 오류 후 복구 리허설 | 순서별 중단과 재개 가능, 재적용 중복 없음, 복구 후 원본 대사 성공 |
| AC-18 | 요회 불일치 회원으로 미션 진입·전환 후 기존 수양회 전환 | 미션 작업에서 member_master.belong 불변. 기존 수양회 전환 시에만 기존 갱신 동작 확인 |
| AC-19 | 제12차 거래 편집 중 제13차 전환, 현황 탭에서 다시 전환 | URL·선택값·자료 일치. 이전 편집 ID 제거, 탭 유지, 과거 수양회 안내 없음 |
| AC-20 | 납부자 삭제 요청, 등록 취소, 부분 환불, 전액 환불, 초과 환불, 복원 | 양수 삭제와 초과 환불 차단. 취소 시 인원만 감소. 환불은 수입만 감소. 복원 시 인원만 증가 |
| AC-21 | 0원 입력 거부, 양수 금액 정정, 방법 정정, 사유 누락 | 상태·금액·방법 전후와 처리자 기록. 사유 누락 거부. 환불과 정정 구분 |
| AC-22 | 개발 DB에서 로그 입력 실패 유도, 응답 유실 후 같은 요청 재전송 | 실패 시 업무·이력·요청 모두 롤백. 성공 재전송은 한 번만 반영 |
| AC-23 | 신규 차수 첨부 중 이동 실패, DB 실패, 응답 유실, 기존 파일 정리 실패 | 유실·깨진 참조 없음. 결과 확인 전 파일 삭제 없음. 재처리 시 정상 파일 보존 |
| AC-24 | 메뉴 미공개·중복 경로·메뉴 삭제 후 기존 폼 제출·권한 회수 | 미션 페이지·변경·파일 모두 차단. 공용 메뉴와 수양회는 정상 |
| AC-25 | 분류 중복·유사명, 비활성화, 과거 거래 편집, 재활성화 | 시스템관리자와 실무자 모두 분류 중지·재사용 가능. 일반 회원은 거부. 동일 분류 재생성 차단. 기존 거래와 합계 유지 |
| AC-26 | 비활성 차수로 실무 조회·저장 시도 | 비활성 차수의 조회와 저장을 차단한다. 상단 전환 후 다시 조회해야 한다. |
| AC-27 | 학사·학생 또는 성별 미선택, 양수 납부자의 방법 변경, 현지 비용 입력 | 필수 선택 강제. 정정 사유 없이 방법 변경 불가. 원화와 환산 근거 확인 |
| AC-28 | 등록 1명 전액 납부 후 취소, 환불 전후 조회 | 인원 0명일 때도 남은 돈은 등록비에 포함. 전액 반환 후 등록비 한 행 0원 |
| AC-29 | 같은 이름의 다른 차수, mission_no와 seq가 다른 데이터, 잘못된 ID | 표시명과 실제 ID 정확. 잘못된 요청은 다른 차수로 대체되지 않음 |
| AC-30 | 두 사용자가 동시에 첫 차수 생성, 활성 해제·삭제, 관리 저장과 상단 전환 경쟁 | 0건이면 활성 0개, 1건 이상이면 활성 정확히 1개. 충돌 시 재조회 |

### 출시 체크리스트

- [ ] 제안한 권한, 원화·누적 납부 방식, 1원 이상 등록, 이전 차수 수정, 분류와 첨부 정책 검토 완료
- [ ] 신규 5개 화면과 상단 전환, 모바일 및 서버 권한 검사 구현 완료
- [ ] 개별 SP와 통합 SQL, 스키마·메뉴·검증·복구 스크립트 버전 관리 완료
- [ ] AC-01~30 결과 기록 및 금액·권한·데이터 격리 오류 해소
- [ ] 운영 DB와 웹 반영, 메뉴 공개, 기존 수양회 회귀 및 담당자 검수 완료

## 11. 초보 개발자를 위한 구현 실습

아래 순서에서는 한 단계의 완료 기준을 만족한 다음에 다음 단계로 넘어간다. 먼저 **제12차 한 건을 생성해 화면에서 조회하는 경로**를 끝까지 연결한다. 그 뒤 등록, 수입, 지출, 집계를 차례로 추가하면 문제가 발생한 계층을 찾기 쉽다.

### 0단계. 개발 환경과 기준 데이터 준비

1. Windows에서 ASP.NET 웹 개발 기능과 .NET Framework 4.6.2 대상 팩, IIS Express, SQL Server 개발 인스턴스, SQL Server Management Studio(SSMS)를 준비한다. .slnx를 열 수 있는 Visual Studio를 사용한다. 기존 환경에서 홈과 로그인부터 확인한다.
2. 저장소 루트에서 아래 명령으로 작업 위치와 변경 파일을 확인한다. main push는 운영 배포를 시작하므로 개발 브랜치에서 작업한다. 기존 변경 파일은 보존한다.

```powershell
Set-Location C:\MyApps\ubfgj3.kr
git status --short --branch
git switch -c feature/uganda-mission
Test-Path .\WebRoot\appsettings.json
Test-Path .\WebRoot\Bin\EntityFramework.dll
```

3. [솔루션](ubfgj3.slnx)에서 WebRoot는 ASP.NET Web Site다. 별도 프로젝트를 만들지 않는다. .aspx는 화면, 같은 이름의 .aspx.cs는 C# 이벤트, App_Code는 공용 클래스, DB/StoredProcedure는 데이터 처리 코드다. 브라우저 → Page 이벤트 → EfStoredProcedure → SQL SP → DataSet → 화면 순으로 값이 이동한다.
4. [Web.config](WebRoot/Web.config)의 ExternalSettingsFile과 [설정 로더](WebRoot/App_Code/AppConfiguration.cs)를 확인한다. 기본 파일은 WebRoot/appsettings.json이다. .local 파일은 자동 적용되지 않는다. 기존 설정 구조를 유지하고 RetreatConnectionString 및 회원 인증용 설정이 **분리된 개발 DB**를 가리키는지 확인한다. 실제 연결 문자열·계정·파일 원문은 Git이나 작업 로그에 남기지 않는다.
5. 빈 DB에 이번 SQL만 실행하면 기존 로그인과 메뉴를 사용할 수 없다. 회원·역할·메뉴·기존 SP가 준비된 익명화 개발 DB가 필요하다. 기존 SP에 ubfgj3.dbo가 하드코딩되어 있으므로 같은 서버에서 DB 이름만 바꾸면 다른 DB를 참조할 수 있다. 별도 개발 인스턴스에 ubfgj3 이름으로 준비하고 운영 접근이 없는 개발 계정을 쓴다. 신규 SP 내부는 dbo.객체명으로 작성한다.
6. SSMS에서 다음 읽기 전용 쿼리로 대상과 메뉴 현황을 확인한다. 서버가 예상한 개발 인스턴스인지 먼저 대조한다. 권한표를 작성하고 기존 실무자·시스템·수양회관리의 seq와 순서를 보관한다.

```sql
SELECT @@SERVERNAME AS server_name, DB_NAME() AS db_name,
       ORIGINAL_LOGIN() AS login_name, SERVERPROPERTY('ProductVersion') AS version;
SELECT name, compatibility_level, snapshot_isolation_state_desc
FROM sys.databases WHERE name = DB_NAME();
SELECT seq, parent_seq, menu_depth, menu_order, menu_nm, menu_path, menu_auth
FROM dbo.menu_master
ORDER BY menu_depth, parent_seq, menu_order, seq;
SELECT name, type_desc FROM sys.objects
WHERE name LIKE N'%uganda%';
```

7. Visual Studio에서 WebRoot를 시작 사이트로 지정하고 IIS Express로 실행한다. 솔루션의 기본 포트는 5000이다. 실제 실행 주소를 사용한다. 로컬 실행 시 [LocalTestUser](WebRoot/App_Code/LocalTestUser.cs)가 자동 로그인할 수 있으므로 화면의 실제 로그인 사용자와 역할을 먼저 확인한다. 비로그인 테스트는 로그아웃 상태를 확인하고 진행한다.

**완료 기준** — 기존 홈·로그인·수양회관리·실무자 현황에 정상 접근하고, 테스트 계정별 권한과 기준 수치를 기록했다. 기존 데이터가 정상인지 확인하기 전에는 신규 기능의 오류로 판단하지 않는다.

### 1단계. DB 파일 만들기와 실행 순서

**용어** — PK는 행의 고유 번호, FK는 부모 행과 연결하는 키, SP는 SQL Server에서 실행하는 저장 프로시저다. TVP는 행 여러 개를 한 번에 SP로 보내는 표 형식 매개변수다. rv는 SQL Server가 행 변경 시 자동 갱신하는 8바이트 버전값이다. 날짜로 변환하거나 직접 증가시키지 않는다.

| 실행 순서 | 파일 또는 객체 | 초기에 확인할 결과 |
|---|---|---|
| 1 | 9.1의 schema.sql에서 uganda_mission, uganda_cash_item, uganda_registration, uganda_payment 순으로 생성 | 자식 테이블의 FK가 올바른 부모를 참조한다. |
| 2 | uganda_write_request, uganda_change_log, 인덱스 및 초기 분류 | 같은 스크립트를 다시 실행해도 분류 수가 늘지 않는다. |
| 3 | 같은 스키마 파일의 TVP와 집계 뷰 | SQL 배치 경계를 GO로 구분한다. 기존 타입은 구조를 검사한다. |
| 4 | 7.2의 조회 SP → 변경 SP → 집계·파일 SP | 파일 이름은 SP_uganda_접미사.sql이다. 각 파일은 CREATE OR ALTER PROCEDURE 한 개로 구성한다. |
| 5 | 개발 DB에만 menu.sql 실행 | 메뉴와 권한 검사를 연결할 수 있다. 운영에서는 9장의 공개 순서를 따른다. |
| 6 | verify.sql | 활성 개수, 소속, 등록비와 수동 거래 대사 결과를 확인한다. |

DDL 예시는 다음과 같다. 7.1의 다른 테이블도 같은 방식으로 PK, 필수값, CHECK, FK와 인덱스를 생성한다. 테이블이 이미 존재할 때는 예상 스키마와 다른 부분을 보고하고 중단한다. 운영 데이터를 지우고 다시 만드는 방식을 쓰지 않는다.

```sql
-- 최초 생성용 예시. 실제 마이그레이션에는 객체 존재 검사와 배치별 실패 처리를 추가한다.
CREATE TABLE dbo.uganda_registration (
    seq INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    mission_seq INT NOT NULL REFERENCES dbo.uganda_mission(seq),
    person_name NVARCHAR(50) NOT NULL CHECK (LEN(LTRIM(RTRIM(person_name))) > 0),
    gender CHAR(1) NOT NULL CHECK (gender IN ('M','F')),
    member_type TINYINT NOT NULL CHECK (member_type IN (1,2,3)),
    student_type CHAR(1) NOT NULL CHECK (student_type IN ('G','S')),
    paid_amount DECIMAL(18,0) NOT NULL CHECK (paid_amount >= 0),
    pay_method TINYINT NULL,
    memo NVARCHAR(500) NULL,
    reg_state CHAR(1) NOT NULL DEFAULT 'A' CHECK (reg_state IN ('A','C','D')),
    cancelled_at DATETIME2(0) NULL,
    created_at DATETIME2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
    created_by NVARCHAR(256) NOT NULL, updated_by NVARCHAR(256) NOT NULL,
    rv ROWVERSION NOT NULL,
    CHECK ((paid_amount = 0 AND pay_method IS NULL) OR
           (paid_amount > 0 AND pay_method IS NOT NULL AND pay_method IN (1,2))),
    CHECK ((reg_state = 'C' AND cancelled_at IS NOT NULL) OR
           (reg_state IN ('A','D') AND cancelled_at IS NULL)),
    CHECK (reg_state <> 'D' OR paid_amount = 0)
);
GO
CREATE UNIQUE INDEX UX_uganda_mission_active
    ON dbo.uganda_mission(is_active) WHERE is_active = 1;
GO
```

등록 변경 TVP는 다음 순서와 형식을 고정한다. CREATE TYPE은 동일 이름으로 다시 실행할 수 없으므로 TYPE_ID로 존재 여부를 확인한다. 호환되지 않는 변경은 새 버전 타입을 먼저 배포하고 의존 SP를 전환한다.

```sql
CREATE TYPE dbo.UgandaRegistrationChangeType AS TABLE (
    client_row_no INT NOT NULL PRIMARY KEY,
    op CHAR(1) NOT NULL,
    seq INT NULL, expected_rv BINARY(8) NULL,
    person_name NVARCHAR(50) NULL, gender CHAR(1) NULL,
    member_type TINYINT NULL, student_type CHAR(1) NULL,
    paid_amount DECIMAL(18,0) NULL, pay_method TINYINT NULL,
    memo NVARCHAR(500) NULL, refund_amount DECIMAL(18,0) NULL,
    reason NVARCHAR(200) NULL
);
GO
```

**완료 기준** — 개발 DB에서 미션 없는 상태의 목록 조회가 0행을 반환한다. SP 실행 권한과 TVP 타입의 실행·참조 권한을 실제 웹 개발 계정으로 확인한다. 가짜 등록자 데이터를 운영에 넣지 않는다.

### 2단계. SP와 화면 사이의 데이터 규약 확정

매개변수 이름은 아래와 같이 통일한다. 표의 개념명과 SQL 이름이 다르면 여기의 이름으로 양쪽을 맞춘다. SQL NULL은 C#에서 DBNull.Value를 보낸다. 문자열·금액·날짜는 각 테이블 열과 크기·정밀도를 맞춘다.

| 사용처 | 필수 입력 |
|---|---|
| 모든 변경 | @actor NVARCHAR(256), @request_id UNIQUEIDENTIFIER, @payload_hash BINARY(32). 서버가 검증한 업무 값과 파일 내용 식별값을 일정한 순서로 직렬화해 해시를 계산한다. 임시 경로·요청시각은 제외한다. |
| 원래 차수에 대한 쓰기 | @mission_seq INT, @expected_active_seq INT, @expected_active_rv BINARY(8), @confirmed_inactive BIT. 활성값을 잠금 안에서 대조한다. 최초 생성은 기존 활성 정보 NULL 허용 |
| 단일 행 수정·삭제 | @seq INT, @expected_rv BINARY(8). 차수 자체의 키는 @mission_seq만 사용한다. 사유가 필요한 작업에는 @reason NVARCHAR(200) |
| 차수 저장·전환 | mission_save는 신규 @mission_seq=NULL, 수정은 기존 ID·버전과 관리 필드. mission_set_active는 @mission_seq가 대상 ID이고 기존 활성 정보도 전달한다. |
| 등록 일괄 | @changes dbo.UgandaRegistrationChangeType READONLY. 행 버전은 TVP에 포함 |
| 수동 거래 | @cash_type TINYINT는 페이지에서 1 또는 2로 고정. @cash_item_seq INT, @payment_item NVARCHAR(200), @payment DECIMAL(18,0), @payment_dt DATE, @payment_item_desc NVARCHAR(1000) |
| 파일 포함 저장 | @file_action VARCHAR(7), @file_key, @file_name, @file_size, @file_mime. KEEP/REMOVE면 새 메타데이터 없음 |
| 분류 및 요청 결과 | 분류는 @cash_type, @item_nm 또는 @seq·@enabled·@expected_rv. 조회 시 @include_disabled BIT. write_request_get은 @actor와 @request_id만 사용 |

**조회 결과 계약** — DataSet의 Tables[0]이 첫 SELECT다. 결과가 없더라도 정해진 열과 결과 집합 순서는 유지한다. 디버깅용 SELECT가 중간에 들어가면 화면의 테이블 번호가 어긋난다.

| SP | Tables[0] | 후속 결과 집합 |
|---|---|---|
| mission_get_list | seq, mission_no, mission_name, place, start_date, end_date, is_active, rv | 없음. 목록·전환·드롭다운 공용 |
| registration_get_list | seq, person_name, gender, member_type, student_type, paid_amount, pay_method, memo, reg_state, cancelled_at, rv | [1] registered_count, active_paid, cancelled_paid, registration_total |
| payment_get_list | source_kind, seq, item_nm, payment_item, payment, payment_dt, has_file, payment_item_desc, rv | [1] total_amount. 자동 행은 seq·payment_dt·rv가 NULL이며 has_file=0 |
| status_get | registered_count, active_paid, cancelled_paid, registration_total, manual_income, total_income, total_expense, balance | [1] axis, code, label, person_count, amount / [2]·[3] item_nm, amount |
| 변경 성공 | result_seq, replayed. 단일 대상 ID가 없는 일괄 요청은 result_seq=NULL | 등록 일괄은 [1] changed_count, registered_count, registration_total. 재전송 시 changed_count=0, 최신 합계 반환 |

status_get의 axis는 GENDER, MEMBER, STUDENT, METHOD 네 가지다. 앞 세 축은 A의 인원, METHOD는 A와 C의 양수 잔액 합계를 반환한다. 각 축에 없는 항목도 0으로 채운다. 유효한 빈 차수의 요약은 0으로 채운 한 행을 반환한다. 존재하지 않는 차수는 오류다.

**변경 SP의 공통 처리 순서**

1. SET NOCOUNT ON, SET XACT_ABORT ON을 선언한다. TRY 안에서 트랜잭션을 열고 요청 ID를 고유 인덱스에서 UPDLOCK, HOLDLOCK으로 조회한다. 동일 요청 재처리는 7.1.1을 따른다. 신규 요청은 성공 처리 시점에 기록을 INSERT한다.
2. 잠금 순서를 요청 ID → 차수 → 대상 행 순으로 통일한다. 최초 생성처럼 기존 행이 없는 상황까지 직렬화할 수 있도록 생성·전환·활성값 확인에 동일한 트랜잭션 소유의 애플리케이션 잠금을 사용한다. 잠금 획득 실패 시 즉시 중단한다. 활성화는 이전 활성 해제 후 새 대상 활성 순으로 처리한다. 신규는 우선 미사용으로 삽입하고 같은 트랜잭션에서 활성화한다.
3. 업무 규칙과 버전을 검사한다. 예를 들어 거래 수정 WHERE 조건은 seq, mission_seq, cash_type, rv가 모두 일치해야 한다. 수정 직후 @@ROWCOUNT가 정확히 1인지 확인한다. 일괄 작업은 중복 ID, 행별 조건과 예상 변경 건수도 확인한다.
4. 변경 전후 값을 확보해 로그를 기록한다. 쓰기 결과와 요청 기록까지 성공하면 COMMIT 후 성공 결과를 반환한다. 실패하면 CATCH에서 XACT_STATE()가 0이 아닐 때 ROLLBACK하고 THROW한다. 성공을 먼저 응답하지 않는다.
5. 신규 요청은 폼에서 생성한 GUID를 보존한다. 서버는 같은 요청을 재시도할 때 그 ID를 유지한다. 저장 성공 또는 입력 내용을 수정해 새 요청을 만들 때는 새 GUID를 쓴다. 통신이 끊겼다면 상태 조회와 재조회부터 하고 같은 ID로만 재시도한다.

**첫 번째 조회 SP 작성 예시** — 다음을 DB/StoredProcedure/SP_uganda_mission_get_list.sql로 저장한다. 다른 SP도 같은 파일 규칙을 쓴다. 통합 생성기가 개별 파일 사이에 GO를 추가한다.

```sql
CREATE OR ALTER PROCEDURE dbo.SP_uganda_mission_get_list
AS
BEGIN
    SET NOCOUNT ON;
    SELECT seq, mission_no, mission_name, place, start_date, end_date, is_active, rv
    FROM dbo.uganda_mission
    ORDER BY mission_no DESC, seq DESC;
END
```

SSMS에서 별도 배치로 `EXEC dbo.SP_uganda_mission_get_list;`를 실행한다. 이 결과와 다음 단계의 MissionGrid가 같은 순서인지 대조한다. 다음 계약도 함께 확인한다.

- mission_save의 결과는 result_seq, replayed, rv다. 전환은 result_seq, replayed와 최신 활성 차수의 ID·표시명·rv를 돌려준다. 과거 요청을 재확인하는 경우에도 현재의 활성값을 다시 조회한다.
- 거래·차수의 파일 교체 또는 삭제는 커밋된 결과에 정리 후보인 이전 키를 서버 전용으로 추가한다. 같은 요청 재전송에서 기존 키를 알 수 없으면 미참조 파일 점검 절차로 넘긴다. 새로 올린 중복 파일도 참조 여부를 확인한다.
- 등록 배치와 거래 변경은 조회한 활성 차수 정보를 함께 보낸다. 분류 변경은 차수 공통이므로 활성 대조 대상에서 제외한다. 관리 화면에서 활성 전환을 수반하는 변경은 기존 활성 확인과 대상 행 버전 확인을 모두 거친다.

**완료 기준** — SSMS에서 차수 하나를 관리 SP로 생성하고 ID와 활성값을 조회한다. 같은 이름의 다음 차수는 허용하고 같은 번호는 거부한다. 변경 로그와 요청 기록이 생성되며 재시도에 중복 로그가 없다.

### 3단계. 첫 화면을 Web Forms에 연결하기

WebRoot/uganda 폴더에 mission.aspx와 mission.aspx.cs를 만든다. 먼저 아래처럼 조회만 연결하고 다음에 신규·상세·수정·삭제를 추가한다. **전제**는 2장의 권한 검사와 메뉴 공개 여부를 UgandaMissionHelper에 구현하고 mission_get_list를 배포한 상태다.

```aspx
<%@ Page Title="힐링미션관리" Language="C#"
    MasterPageFile="~/master/master_main.master" AutoEventWireup="true"
    CodeFile="mission.aspx.cs" Inherits="uganda_mission" %>
<%@ Register TagPrefix="uc" TagName="left_menu" Src="~/usercontrol/left_menu.ascx" %>
<asp:Content ID="Head" ContentPlaceHolderID="head" runat="server">
    <link rel="stylesheet" href="/common/css/uganda.css?v=1" />
</asp:Content>
<asp:Content ID="Body" ContentPlaceHolderID="ContentPlaceHolder1" runat="server">
    <uc:left_menu ID="Menu" runat="server" />
    <h1>힐링미션관리</h1>
    <asp:GridView ID="MissionGrid" runat="server" AutoGenerateColumns="false"
        DataKeyNames="seq" EmptyDataText="등록된 차수가 없습니다.">
        <Columns>
            <asp:BoundField DataField="mission_no" HeaderText="차수" />
            <asp:BoundField DataField="mission_name" HeaderText="미션명" HtmlEncode="true" />
            <asp:BoundField DataField="place" HeaderText="장소" HtmlEncode="true" />
        </Columns>
    </asp:GridView>
</asp:Content>
```

```csharp
using System;
using System.Data;
using System.Web;
using System.Web.UI;

public partial class uganda_mission : Page
{
    protected override void OnInit(EventArgs e)
    {
        ViewStateUserKey = Session.SessionID;
        base.OnInit(e);
        if (!User.Identity.IsAuthenticated)
        {
            System.Web.Security.FormsAuthentication.RedirectToLoginPage();
            return;
        }
        if (!UgandaMissionHelper.CanManageMission())
            throw new HttpException(403, "접근 권한이 없습니다.");
    }

    protected void Page_Load(object sender, EventArgs e)
    {
        if (!IsPostBack) BindMissions();
    }

    private void BindMissions()
    {
        DataSet ds = EfStoredProcedure.ExecuteDataSet("dbo.SP_uganda_mission_get_list");
        MissionGrid.DataSource = ds.Tables[0];
        MissionGrid.DataBind();
    }
}
```

- [마스터 페이지](WebRoot/master/master_main.master)에 이미 서버 form이 있다. 두 번째 form을 넣지 않는다. CodeFile과 실제 파일명, Inherits와 partial class 이름을 일치시킨다. 각각 uganda_registration, uganda_income, uganda_expenses, uganda_status로 분리한다.
- OnInit은 요청마다 실행된다. Page_Load의 !IsPostBack에서는 최초 목록만 설정한다. 매번 DropDownList를 다시 바인딩하면 사용자가 선택한 값이 사라질 수 있다. 저장 성공 후에는 지정된 목록 URL로 다시 이동한다.
- 입력폼에는 세션과 연결된 위조 방지 토큰을 사용하고 변경 이벤트에서 POST 여부, 토큰, 권한, 화면별 ValidationGroup, Page.IsValid를 검사한다. 파일 선택·상단 전환·행 추가가 본문 저장을 일으키지 않게 한다. ViewState나 숨은 필드에 저장한 금액을 정답으로 사용하지 않는다.
- 나머지 목록 열과 폼은 UM-01 기준으로 추가한다. 목록에서 행 선택은 표시 순번이 아닌 DataKeys의 seq를 사용한다. 상세 조회의 rv를 보존하고 수정·삭제에 함께 보낸다. 입력 오류 시 상세를 다시 바인딩하지 않는다.

**완료 기준** — /uganda/mission으로 직접 진입했을 때 권한 있는 사용자만 목록을 볼 수 있다. 신규·수정 후 목록에 반영되고 제목, 기간, 사용상태, 첨부가 일치한다.

### 4단계. 등록 화면과 TVP 연결

1. 읽기 전용 차수 드롭다운, 인원·금액 요약, 행 추가, 저장 버튼과 명단 표를 만든다. 선택란의 첫 항목은 빈 값으로 둔다. 최초 목록을 보관하고 변경된 행만 전송한다. 사용자 입력은 innerHTML로 조합하지 않고 텍스트와 폼 값으로 설정한다.
2. 서버가 발급한 편집 대상 ID·버전과 화면의 원래 차수를 유지한다. 각 행의 client_row_no는 한 요청 내에서 중복되지 않게 부여한다. 정렬이나 중간 삭제 후에도 오류 행을 찾을 수 있어야 한다.
3. 기존 custom.js의 요회·회비 열 순서를 사용하지 않는다. 아래 예시처럼 별도의 JSON 배열로 변경분을 전송한다. 금액은 쉼표를 제거한 십진 정수 문자열, rv는 원래 8바이트의 Base64 문자열이다. 예시 버전은 실제 조회값으로 대체한다.

```json
[
  {"client_row_no":1,"op":"I","person_name":"예시A","gender":"F","member_type":1,"student_type":"G","paid_amount":"1000000","pay_method":1,"memo":"첫 납부"},
  {"client_row_no":2,"op":"F","seq":25,"expected_rv":"AAAAAAAAB9E=","refund_amount":"200000","reason":"현금 반환 완료"}
]
```

4. 서버에서 요청을 형식이 정해진 DTO로 역직렬화한다. 문자열 길이, 코드, 음수, 소수, 18자리 초과, 올바르지 않은 천 단위 구분, 8바이트가 아닌 버전을 거부한다. JSON을 SQL 문자열에 붙이지 않는다. 아래 예시는 TVP 열과 파라미터를 만드는 부분이다.

```csharp
// using System.Data 및 using System.Data.SqlClient 필요
DataTable changes = new DataTable();
changes.Columns.Add("client_row_no", typeof(int));
changes.Columns.Add("op", typeof(string));
changes.Columns.Add("seq", typeof(int));
changes.Columns.Add("expected_rv", typeof(byte[]));
changes.Columns.Add("person_name", typeof(string));
changes.Columns.Add("gender", typeof(string));
changes.Columns.Add("member_type", typeof(byte));
changes.Columns.Add("student_type", typeof(string));
changes.Columns.Add("paid_amount", typeof(decimal));
changes.Columns.Add("pay_method", typeof(byte));
changes.Columns.Add("memo", typeof(string));
changes.Columns.Add("refund_amount", typeof(decimal));
changes.Columns.Add("reason", typeof(string));

// 신규 1행 예시. 실제로는 검증한 각 행을 같은 순서로 채운다.
changes.Rows.Add(1, "I", DBNull.Value, DBNull.Value, "예시A", "F",
    (byte)1, "G", 1000000m, (byte)1, "첫 납부", DBNull.Value, DBNull.Value);
SqlParameter rows = new SqlParameter("@changes", SqlDbType.Structured);
rows.TypeName = "dbo.UgandaRegistrationChangeType";
rows.Value = changes;
```

5. 2단계의 공통 쓰기 파라미터를 담은 `List<SqlParameter>`에 rows를 추가한 뒤 EfStoredProcedure.ExecuteDataSet("dbo.SP_uganda_registration_save_batch", parameters.ToArray())를 호출한다. [실제 공용 헬퍼](WebRoot/App_Code/EfStoredProcedure.cs)는 매 호출마다 별도 컨텍스트를 만든다. 화면에서 행마다 SP를 호출하면 일괄 취소가 어려워지므로 배치 SP 안에서 처리한다.
6. 저장 성공이면 명단·취소 내역·요약을 재조회한다. 실패하면 사용자가 입력한 행을 보존하고 client_row_no로 오류 위치를 표시한다. DB가 응답을 보내기 전에 연결이 끊기면 요청 ID로 처리 결과를 확인한다.

**완료 기준** — 두 행 중 한 행이 잘못된 경우 두 행 모두 저장되지 않는다. 같은 요청 재전송과 오래된 버전의 동시 저장을 각각 시험한다. 취소 후 잔액, 부분 환불과 복원이 4.2를 만족한다.

### 5단계. 공통 메뉴와 전환 처리 연결

| 수정 위치 | 확인할 코드와 동작 |
|---|---|
| Global.asax | 기존 URL 정규화와 충돌하지 않게 /uganda-home을 처리한다. 목적지는 등록관리로 고정한다. 다른 경로는 기존 처리를 유지한다. |
| top_nav.ascx | 기존 수양회 모달 옆에 미션 전용 Panel, DropDownList, 메시지, 저장 버튼을 추가한다. ID와 aria-labelledby를 분리한다. |
| top_nav.ascx.cs | SetMenu에서 권한이 있을 때만 버튼 출력. 전환 이벤트 안에서 권한을 다시 확인하고 이전 활성 ID·rv를 전달한다. 오류 시 모달을 다시 열고 최신 선택지를 표시한다. |
| page_header.ascx.cs | 미션 경로에서 수양회 안내를 조회하기 전에 반환한다. 미션 안내는 실제 선택이 결정된 뒤 업무 화면에서 표시한다. |
| left_menu.ascx.cs | 기존 수양회 GetRegistInfo, GetIncome, GetExpenses를 미션에 연결하지 않는다. 실무 링크는 차수 ID를 전달하지 않는다. |
| common/js/custom.js | data-uganda-switch-open, data-uganda-switch-modal, data-uganda-switch-close 전용 이벤트를 연결한다. 기존 수양회 선택자를 변경하지 않는다. |

**영역별 전환 검증** — 힐링미션 화면에서는 수양회 목록 조회, 수양회 전환 처리, SetBelong 호출을 모두 생략한다. 그 밖의 화면에서는 힐링미션 전환 스크립트를 로드하지 않는다. 서로 다른 탭에서 같은 번호의 차수를 전환해도 해당 영역의 활성값만 변경되는지 확인한다.

**완료 기준** — 두 브라우저에서 서로 다른 차수를 보고 한쪽에서 전환한다. 이전 차수의 실무 자료 저장은 차단한다. 수양회 회원 소속, 기존 메뉴와 수양회 선택이 그대로다.

### 6단계. 회계 화면과 전체현황 연결

1. 수입은 cash_type=1, 지출은 2를 코드에서 고정한다. 공용 거래 폼에서 분류 선택과 추가, 내용·금액·거래일·증빙·비고를 처리한다. 입력한 날짜는 DATE, 금액은 Precision=18, Scale=0인 SqlParameter로 보낸다.
2. 자동 등록비 행의 source_kind가 REGISTRATION이면 상세 수정·삭제 버튼과 파일 링크를 만들지 않는다. 등록관리로 가는 링크만 제공한다. 자동 행의 NULL seq를 int로 변환하면 예외가 발생하므로 먼저 유형부터 확인한다.
3. 전체현황은 status_get 한 번으로 요약과 세부 표를 받는다. 표의 금액은 표시할 때만 천 단위 구분을 넣는다. 총수입과 잔액을 문자열로 더하지 않는다. 수입·지출 각각의 하단 합계를 요약과 대조한다.
4. 아래 쿼리는 **검산용**이다. 화면에 사용하는 뷰나 SP를 다시 호출하지 않고 원본에서 독립적으로 계산한다. 테스트 중 동시 변경을 멈추고 6.3의 각 단계마다 실행해 화면과 비교한다. 실습에서 실제로 발급된 ID를 사용한다.

```sql
DECLARE @mission_seq INT = 41; -- 제12차의 실제 seq로 교체
IF NOT EXISTS (SELECT 1 FROM dbo.uganda_mission WHERE seq = @mission_seq)
    THROW 51001, N'검증할 차수가 없습니다.', 1;

WITH reg AS (
    SELECT COUNT(CASE WHEN reg_state = 'A' THEN 1 END) AS registered_count,
           COALESCE(SUM(CASE WHEN reg_state = 'A' THEN paid_amount END), 0) AS active_paid,
           COALESCE(SUM(CASE WHEN reg_state = 'C' THEN paid_amount END), 0) AS cancelled_paid
    FROM dbo.uganda_registration WHERE mission_seq = @mission_seq
), pay AS (
    SELECT COALESCE(SUM(CASE WHEN cash_type = 1 THEN payment END), 0) AS manual_income,
           COALESCE(SUM(CASE WHEN cash_type = 2 THEN payment END), 0) AS total_expense
    FROM dbo.uganda_payment WHERE mission_seq = @mission_seq
)
SELECT registered_count, active_paid, cancelled_paid,
       active_paid + cancelled_paid AS registration_total,
       manual_income, active_paid + cancelled_paid + manual_income AS total_income,
       total_expense,
       active_paid + cancelled_paid + manual_income - total_expense AS balance
FROM reg CROSS JOIN pay;

-- 아래 결과가 0행이어야 정상이다.
SELECT COUNT(*) AS mission_count, COUNT(CASE WHEN is_active=1 THEN 1 END) AS active_count
FROM dbo.uganda_mission
HAVING COUNT(*) > 0 AND COUNT(CASE WHEN is_active=1 THEN 1 END) <> 1;
```

5. 같은 차수에서 유효 인원과 성별·회원구분·학생여부별 인원 합계를 각각 대조한다. 취소 후 미반환분을 포함한 계좌이체와 현금의 합은 등록비와 같아야 한다. 인원이 0이면 등록비까지 강제로 0으로 만드는 코드를 두지 않는다.

**완료 기준** — 6.3의 여덟 결과가 모두 일치하고, 빈 차수·0원·한 명만 취소 후 환불 대기·음수 잔액까지 확인한다.

### 7단계. 검증과 배포 준비

- 6.3의 예시를 재현하려면 개발 DB에서 제12차와 제13차를 만든다. 아래 예시는 개발 DB에 해당 차수가 없을 때 사용하고, 기존에 있으면 새로운 두 차수로 대체한다. 제12차에 A(여자·목자), B(남자·목동), C(여자·양)를 입력하고 제13차에는 D(남자·목자·학사·계좌이체)를 입력한다. 나머지 값은 6.3을 따른다. 1차 검산은 3명, 여자 2명, 남자 1명, 학사 1명, 학생 2명, 등록비 150만 원이다.
- 화면·DB를 수정한 뒤 저장소 루트에서 통합 SQL을 다시 만든다. 아래 PowerShell 명령은 파일 생성·확인용이며 운영 SQL 실행이나 웹 배포를 하지 않는다.

```powershell
& .\DB\Build-AllStoredProcedures.ps1
Get-ChildItem .\DB\StoredProcedure -Filter 'SP_uganda_*.sql'
Select-String -Path .\DB\StoredProcedure\All_SP_LIST.sql -Pattern 'SP_uganda_'
git diff --check
git status --short
```

- Visual Studio에서 웹 사이트를 빌드하고 IIS Express로 모든 신규 페이지의 첫 요청과 저장 후 요청을 각각 실행한다. 브라우저 개발자 도구로 320px, 390px와 데스크톱에서 확인한다. 테이블 내부 스크롤과 문서 전체 넘침을 구별한다.
- DB/DB.sqlproj의 기존 None Include 항목처럼 SQL 파일을 등록한다. 이 항목은 SQL을 자동 적용하지 않는다. 신규 파일은 git diff에 빠질 수 있으므로 git status에서도 목록을 대조한다. 실제 설정, 업로드, 개발 DB 백업이 포함되지 않았는지 확인한다.
- 10장 각 테스트의 실행자·일시·환경·기대값·실제값·통과 여부와 증거를 기록한다. 실패 시 수정한 뒤 해당 항목과 연관 항목을 재시험한다. 개발 단계가 끝나면 9장으로 돌아가 운영 DB → 웹 → 메뉴 공개 순으로 진행한다.

## 12. 오류가 났을 때 확인할 곳

| 증상 | 먼저 확인할 원인 | 대응 |
|---|---|---|
| 실행 직후 설정 파일 오류 | ExternalSettingsFile, 실제 JSON 파일명, 웹 실행 계정 읽기 권한 | 개발 설정 경로와 권한을 확인하고 앱을 다시 시작한다. 설정값을 화면에 출력하지 않는다. |
| 신규 URL이 404 | 파일 위치·확장자·라우트 등록 시점 | WebRoot/uganda 아래 실제 파일과 Global.asax를 확인하고 개발 웹 사이트를 재시작한다. |
| 페이지 파서 오류 또는 컨트롤을 찾지 못함 | Inherits, CodeFile, partial class, ContentPlaceHolderID 오타 | 3단계 예제와 대조한다. 중복 form과 클래스명도 확인한다. |
| admin은 보이지만 manager가 안 보임 | 부모·자식 menu_auth가 다르거나 관리 링크 권한 제한 | 메뉴 6행과 기존 수양회관리의 실제 권한을 비교한다. 권한 검사를 제거하지 않는다. |
| 상단·좌측에서 같은 링크가 중복됨 | 동일 menu_path 또는 부모·자식에 같은 경로 사용 | 2.2의 정규화와 최초 스냅샷을 확인한다. |
| 저장 후 다른 차수 표시 | 모든 Page_Load에서 재바인딩, 잘못된 URL, mission_no와 seq 혼용 | URL·선택값·SP의 @mission_seq가 같은지 확인한다. |
| TVP 입력 오류 | 열 순서·자료형·TypeName·READONLY·권한 차이 | 1단계 SQL과 4단계 DataTable을 위에서 아래로 한 열씩 비교한다. |
| 등록비가 두 배 이상 표시됨 | 원본 테이블 직접 JOIN 또는 자동 등록비 수동 저장 | 원본 검산 쿼리와 집계 뷰를 대조하고 자동 행이 정확히 1개인지 본다. |
| 환불 후 잔액이 두 번 줄어듦 | 잔액 차감 외에 지출 또는 로그까지 집계 | 환불은 개인 잔액에서 한 번만 차감한다. 수동 지출에 중복 입력했는지 대사한다. |
| 저장 버튼을 눌렀는데 응답 없음 | 통신 단절 또는 DB 대기 | 새 요청을 만들기 전에 본인 요청 ID를 조회한다. 성공이면 재조회, 결과 불명이면 같은 ID로만 재시도한다. |
| 로그는 성공인데 파일이 열리지 않음 | 파일 키·저장소 권한·소속·기존 파일 정리 실패 | 5.3에 따라 DB 참조와 실제 키를 대조한다. 임의 경로로 다운로드를 허용하지 않는다. |
| 기존 유저의 요회가 바뀌거나 수양회 안내가 보임 | 공용 SetBelong, ShouldShowPastRetreatNotice | 11장 5단계의 호출 위치를 점검하고 AC-18·19를 재실행한다. |

### 권장 오류 코드와 화면 동작

| 코드 | 의미 | 사용자에게 보여 줄 내용 |
|---|---|---|
| 51001 | 대상 없음 또는 소속 불일치 | 선택한 자료를 찾을 수 없습니다. 목록을 다시 확인해 주세요. |
| 51002 | 활성 차수 또는 행 버전 충돌 | 다른 사용자가 먼저 변경했습니다. 입력 내용을 확인하고 다시 조회해 주세요. |
| 51003 | 입력 규칙 위반 | 해당 행 번호와 항목, 허용 범위를 표시한다. 예시 ‘2행 환불액이 남은 30만 원보다 큽니다.’ |
| 51004 | 삭제 의존성 또는 상태 오류 | 관련 건수나 남은 금액과 함께 허용되는 처리 방법을 안내한다. |
| 51005 | 차수 번호·분류 중복 | 기존 차수 또는 분류를 선택하도록 안내한다. |
| 51006 | 요청 ID 재사용 충돌 | 이전 요청의 처리 결과를 확인한 뒤 다시 시도하도록 안내한다. |
| 51007 | 비활성 차수 추가 확인 필요 | 차수명과 변경 내용을 보여 주고 재확인 전 저장을 중단한다. |

SQL의 예상 업무 오류는 번호로 매핑한다. 일괄 입력 오류는 행 번호, 필드, 사유 코드를 구조화해 전달하고 서버가 사용자 문구를 만든다. 예상하지 못한 오류는 요청 ID와 함께 서버에 기록하고 화면에는 민감한 세부 내용을 표시하지 않는다.
