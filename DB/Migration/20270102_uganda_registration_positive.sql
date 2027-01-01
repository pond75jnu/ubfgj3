SET XACT_ABORT ON;
IF DB_NAME()<>'ubfgj3' OR OBJECT_ID('dbo.uganda_registration','U') IS NULL
    THROW 51000,N'힐링미션 등록 테이블 확인',1;
BEGIN TRAN;
IF EXISTS (SELECT 1 FROM dbo.uganda_registration WITH (UPDLOCK,HOLDLOCK) WHERE reg_state='A' AND paid_amount<=0)
    THROW 51003,N'기존 0원 등록 내역을 먼저 확인하세요.',1;
IF OBJECT_ID('dbo.CK_uganda_registration_positive','C') IS NULL
    ALTER TABLE dbo.uganda_registration WITH CHECK ADD CONSTRAINT CK_uganda_registration_positive CHECK (reg_state<>'A' OR paid_amount>0);
COMMIT;
