-- 메뉴만 복원한다. 회계 데이터와 SP는 보존한다.
SET XACT_ABORT ON;
IF DB_NAME()<>'ubfgj3' OR OBJECT_ID('dbo.uganda_menu_backup_20270101') IS NULL THROW 51000,N'백업 확인',1;
BEGIN TRAN;
DELETE dbo.menu_master WHERE menu_depth=1 AND menu_path IN ('/uganda/registration.aspx','/uganda/income.aspx','/uganda/expenses.aspx','/uganda/status.aspx','/uganda/mission.aspx');
DELETE dbo.menu_master WHERE menu_path='/uganda-home' AND menu_nm=N'우간다실무';
UPDATE m SET menu_order=b.menu_order FROM dbo.menu_master m JOIN dbo.uganda_menu_backup_20270101 b ON b.seq=m.seq
WHERE ((m.menu_depth=0 AND b.menu_order>=4) OR (m.parent_seq=4 AND b.menu_order>=6)) AND m.menu_order=b.menu_order+1;
COMMIT;
