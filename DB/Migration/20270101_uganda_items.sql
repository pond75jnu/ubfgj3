-- Run after the original Uganda schema and six menus. Existing IDs and disabled flags are preserved.
SET XACT_ABORT ON;
IF DB_NAME() <> 'ubfgj3' THROW 51000,N'DB 확인',1;
BEGIN TRAN;
DECLARE @lock int, @position int;
EXEC @lock=sys.sp_getapplock @Resource='uganda_write',@LockMode='Exclusive',@LockTimeout=5000;
IF @lock<0 THROW 51002,N'잠시 후 다시 시도하세요',1;
IF COL_LENGTH('dbo.uganda_cash_item','item_desc') IS NULL
    ALTER TABLE dbo.uganda_cash_item ADD item_desc nvarchar(200) NULL;

INSERT dbo.uganda_cash_item(cash_type,item_nm)
SELECT s.cash_type,s.item_nm FROM (VALUES
    (1,N'후원금'),(1,N'기타수입'),(1,N'선교헌금'),(1,N'교회지원금'),(1,N'모금행사수입'),
    (2,N'항공료'),(2,N'숙박비'),(2,N'식비'),(2,N'교통비'),(2,N'의료물품비'),(2,N'기타지출'),
    (2,N'비자·입국비'),(2,N'여행자보험료'),(2,N'의약품비'),(2,N'현지사역비'),
    (2,N'통역비'),(2,N'장소대여비'),(2,N'통신비'),(2,N'운송비'),(2,N'송금·환전수수료')
) s(cash_type,item_nm)
WHERE NOT EXISTS (SELECT 1 FROM dbo.uganda_cash_item i WITH (UPDLOCK,HOLDLOCK)
                  WHERE i.cash_type=s.cash_type AND i.norm=REPLACE(s.item_nm,' ',''));

SELECT @position=menu_order FROM dbo.menu_master WITH (UPDLOCK,HOLDLOCK)
WHERE menu_path='/uganda/mission.aspx' AND parent_seq=4 AND menu_depth=1 AND menu_auth='manager';
IF @@ROWCOUNT<>1 OR @position IS NULL OR NOT EXISTS
    (SELECT 1 FROM dbo.menu_master WHERE seq=4 AND menu_nm=N'시스템')
    THROW 51000,N'힐링미션 관리 메뉴 확인',1;
UPDATE dbo.menu_master SET menu_nm=N'힐링미션 수입·지출코드관리'
WHERE parent_seq=4 AND menu_path='/uganda/items.aspx' AND menu_nm=N'힐링미션수입지출코드관리';
IF NOT EXISTS(SELECT 1 FROM dbo.menu_master WHERE menu_path='/uganda/items.aspx' OR menu_nm=N'힐링미션 수입·지출코드관리')
BEGIN
    UPDATE dbo.menu_master SET menu_order=menu_order+1 WHERE parent_seq=4 AND menu_order>=@position;
    INSERT dbo.menu_master(parent_seq,menu_nm,menu_path,menu_depth,menu_order,menu_auth)
    VALUES(4,N'힐링미션 수입·지출코드관리','/uganda/items.aspx',1,@position,'manager');
END
IF (SELECT COUNT(*) FROM dbo.menu_master WHERE menu_path LIKE '/uganda%')<>7
 OR NOT EXISTS (SELECT 1 FROM dbo.menu_master i JOIN dbo.menu_master m
                ON i.parent_seq=m.parent_seq AND i.menu_order+1=m.menu_order
                WHERE i.menu_path='/uganda/items.aspx' AND i.menu_nm=N'힐링미션 수입·지출코드관리'
                  AND i.menu_depth=1 AND i.menu_auth='manager' AND m.menu_path='/uganda/mission.aspx')
    THROW 51000,N'힐링미션 코드관리 메뉴 확인',1;
COMMIT;
