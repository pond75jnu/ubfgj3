SET XACT_ABORT ON;
IF DB_NAME()<>'ubfgj3' OR OBJECT_ID('dbo.SP_uganda_write') IS NULL THROW 51000,N'우간다 DB 설치 확인',1;
BEGIN TRAN;
IF NOT EXISTS(SELECT 1 FROM dbo.menu_master WHERE menu_nm=N'우간다실무') AND OBJECT_ID('dbo.uganda_menu_backup_20270101') IS NULL
 SELECT seq+0 seq,menu_order,menu_path,menu_nm,parent_seq INTO dbo.uganda_menu_backup_20270101 FROM dbo.menu_master WITH (TABLOCKX);
IF NOT EXISTS(SELECT 1 FROM dbo.menu_master WHERE menu_nm=N'우간다실무')
BEGIN
 IF (select count(*) from dbo.menu_master where (seq=3 and menu_nm=N'실무자' and menu_order=3) or (seq=4 and menu_nm=N'시스템' and menu_order=4) or (seq=10 and parent_seq=4 and menu_order=5 and menu_path='/staff/retreat.aspx'))<>3 or exists(select 1 from dbo.menu_master where menu_path like '/uganda%') THROW 51000,N'메뉴 확인',1;
 update dbo.menu_master set menu_order=menu_order+1 where menu_depth=0 and menu_order>=4;
 update dbo.menu_master set menu_order=menu_order+1 where parent_seq=4 and menu_order>=6;
 insert dbo.menu_master(parent_seq,menu_nm,menu_path,menu_depth,menu_order,menu_auth) values(NULL,N'우간다실무','/uganda-home',0,4,'manager');
 declare @p int=scope_identity();
 insert dbo.menu_master(parent_seq,menu_nm,menu_path,menu_depth,menu_order,menu_auth) values
 (@p,N'등록관리','/uganda/registration.aspx',1,1,'manager'),
 (@p,N'수입관리','/uganda/income.aspx',1,2,'manager'),
 (@p,N'지출관리','/uganda/expenses.aspx',1,3,'manager'),
 (@p,N'전체현황','/uganda/status.aspx',1,4,'manager'),
 (4,N'힐링미션관리','/uganda/mission.aspx',1,6,'manager');
END
IF (SELECT COUNT(*) FROM dbo.menu_master WHERE menu_path LIKE '/uganda%' AND menu_path<>'/uganda/items.aspx')<>6 OR
 (SELECT COUNT(*) FROM dbo.menu_master WHERE menu_path IN ('/uganda-home','/uganda/registration.aspx','/uganda/income.aspx','/uganda/expenses.aspx','/uganda/status.aspx','/uganda/mission.aspx') AND menu_auth='manager')<>6
 THROW 51000,N'메뉴 충돌',1;
UPDATE dbo.menu_master SET menu_nm=N'힐링미션관리'
WHERE parent_seq=4 AND menu_path='/uganda/mission.aspx' AND menu_nm=N'우간다힐링미션관리';
COMMIT;
