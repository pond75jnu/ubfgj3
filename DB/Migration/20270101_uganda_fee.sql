-- Apply after the Uganda code-management migration and before the two Uganda procedures.
SET XACT_ABORT ON;
IF DB_NAME()<>'ubfgj3' OR COL_LENGTH('dbo.uganda_cash_item','item_desc') IS NULL
    THROW 51000,N'힐링미션 코드관리 설치 확인',1;
BEGIN TRAN;
DECLARE @lock int;
EXEC @lock=sys.sp_getapplock @Resource='uganda_write',@LockMode='Exclusive',@LockTimeout=5000;
IF @lock<0 THROW 51002,N'잠시 후 다시 시도하세요',1;
IF COL_LENGTH('dbo.uganda_cash_item','is_registration_fee') IS NULL
    ALTER TABLE dbo.uganda_cash_item ADD is_registration_fee bit NOT NULL
        CONSTRAINT DF_uganda_registration_fee DEFAULT (0);

-- Compile after the column exists. Never repurpose an existing manual code.
EXEC sys.sp_executesql N'
IF NOT EXISTS(SELECT 1 FROM dbo.uganda_cash_item WHERE is_registration_fee=1)
BEGIN
    IF EXISTS(SELECT 1 FROM dbo.uganda_cash_item WHERE cash_type=1 AND norm=N''등록비'')
        THROW 51003,N''기존 수동 등록비 코드 확인 필요'',1;
    INSERT dbo.uganda_cash_item(cash_type,item_nm,item_desc,is_registration_fee)
    VALUES(1,N''등록비'',N''등록관리에서 자동 집계'',1);
END
IF OBJECT_ID(''dbo.CK_uganda_registration_fee'',''C'') IS NULL
    ALTER TABLE dbo.uganda_cash_item WITH CHECK ADD CONSTRAINT CK_uganda_registration_fee CHECK (
        (is_registration_fee=1 AND cash_type=1 AND item_nm=N''등록비'' AND enabled=1)
        OR (is_registration_fee=0 AND (cash_type<>1 OR REPLACE(item_nm,'' '','''')<>N''등록비''))
    );
';
COMMIT;
