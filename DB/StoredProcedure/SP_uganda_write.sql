CREATE OR ALTER PROCEDURE dbo.SP_uganda_write @m int,@kind varchar(20),@actor nvarchar(256),@admin bit=NULL,@request uniqueidentifier,@json nvarchar(max),@filename nvarchar(255)=null,@file varbinary(max)=null
AS
BEGIN
SET XACT_ABORT ON;
SET NOCOUNT ON;
-- Keep @admin for callers using the previous signature. Only membership grants access.
IF NOT EXISTS (
    SELECT 1
    FROM dbo.aspnet_Users AS u
    JOIN dbo.aspnet_Applications AS a ON a.ApplicationId = u.ApplicationId
    JOIN dbo.aspnet_UsersInRoles AS ur ON ur.UserId = u.UserId
    JOIN dbo.aspnet_Roles AS r ON r.RoleId = ur.RoleId AND r.ApplicationId = u.ApplicationId
    WHERE a.LoweredApplicationName = N'/'
      AND u.LoweredUserName = LOWER(@actor)
      AND r.LoweredRoleName IN (N'admin', N'manager')
)
    THROW 51008, N'우간다실무 권한이 없습니다.', 1;
BEGIN TRAN;
DECLARE @lock int;
EXEC @lock=sys.sp_getapplock @Resource='uganda_write',@LockMode='Exclusive',@LockTimeout=5000;
IF @lock<0 THROW 51002,N'잠시 후 다시 시도하세요',1;
DECLARE @hash binary(32)=hashbytes('SHA2_256',concat(@kind,':',@m,':',@json,':',@filename,convert(varchar(64),hashbytes('SHA2_256',@file),2))),
@a int=0,@av varchar(18)='',@op varchar(20)=json_value(@json,'$.op'),@id int=isnull(json_value(@json,'$.seq'),0),@v varchar(18)=json_value(@json,'$.v'),@why nvarchar(200)=json_value(@json,'$.reason'),@remove bit=isnull(json_value(@json,'$.remove'),0),@t int=case @kind when 'income' then 1 when 'expenses' then 2 end,@old decimal(18,0),@amt decimal(18,0),@result int=@m;
IF EXISTS(select 1 from dbo.uganda_write_request where request_id=@request)
BEGIN
 IF NOT EXISTS(select 1 from dbo.uganda_write_request where request_id=@request and actor=@actor and payload_hash=@hash) THROW 51006,N'요청 충돌',1;
 select result_seq from dbo.uganda_write_request where request_id=@request;
 COMMIT;
 RETURN;
END
IF @kind='items' OR (@t IS NOT NULL AND @op='toggle')
BEGIN
 IF EXISTS(SELECT 1 FROM dbo.uganda_cash_item WHERE seq=@id AND is_registration_fee=1)
    THROW 51003,N'등록비는 자동 집계되는 고정 코드로 수정할 수 없습니다.',1;
END
IF @kind='items'
BEGIN
 DECLARE @codeName nvarchar(4000)=TRIM(JSON_VALUE(@json,'$.item_nm')),
         @description nvarchar(4000)=TRIM(JSON_VALUE(@json,'$.item_desc')),
         @enabled int=JSON_VALUE(@json,'$.enabled');
 SET @t=JSON_VALUE(@json,'$.cash_type');
 IF @m<>0 OR ISNULL(@op,'')<>'save' OR ISNULL(@t,0) NOT IN (1,2)
    OR ISNULL(@enabled,-1) NOT IN (0,1) OR @file IS NOT NULL
    OR LEN(@codeName)>50 OR LEN(@description)>200
    OR REPLACE(ISNULL(@codeName,''),' ','') IN ('',N'등록비',N'등록비전체',N'수양회비',N'등록비환불')
    THROW 51003,N'코드구분, 코드명과 사용 여부를 확인해 주세요. 등록비는 자동 집계됩니다.',1;
 IF @id=0
 BEGIN
    INSERT dbo.uganda_cash_item(cash_type,item_nm,item_desc,enabled)
    VALUES(@t,@codeName,@description,@enabled);
    SET @id=SCOPE_IDENTITY();
 END
 ELSE
 BEGIN
    IF NOT EXISTS(SELECT 1 FROM dbo.uganda_cash_item WHERE seq=@id AND cash_type=@t
                  AND CONVERT(varchar(18),CONVERT(binary(8),rv),1)=@v)
        THROW 51002,N'코드 변경 충돌',1;
    IF EXISTS(SELECT 1 FROM dbo.uganda_payment WHERE cash_item_seq=@id)
       AND EXISTS(SELECT 1 FROM dbo.uganda_cash_item WHERE seq=@id AND CONVERT(varbinary(100),item_nm)<>CONVERT(varbinary(100),@codeName))
        THROW 51003,N'거래에 사용된 코드명은 변경할 수 없습니다.',1;
    UPDATE dbo.uganda_cash_item SET item_nm=@codeName,item_desc=@description,enabled=@enabled WHERE seq=@id;
 END
END
ELSE
BEGIN
select @a=seq,@av=convert(varchar(18),convert(binary(8),rv),1) from dbo.uganda_mission where is_active=1;
IF isnull(json_value(@json,'$.active'),'!')<>@av THROW 51002,N'활성 차수 변경',1;
IF @m<>0 and not exists(select 1 from dbo.uganda_mission where seq=@m) THROW 51001,N'차수 없음',1;
IF @kind<>'mission' AND @m<>@a THROW 51003,N'현재 사용 중인 차수가 아닙니다. 새로 조회해 주세요.',1;
IF @m<>@a and @m>0 and @op<>'switch' and isnull(json_value(@json,'$.confirm'),0)<>1 THROW 51007,N'비활성 확인 필요',1;
IF @m=0 and @kind<>'mission' THROW 51001,N'차수 없음',1;
IF @kind='mission'
BEGIN
 IF @m>0 and not exists(select 1 from dbo.uganda_mission where seq=@m and convert(varchar(18),convert(binary(8),rv),1)=@v) THROW 51002,N'변경됨',1;
 IF @op='delete'
 BEGIN
 IF @m=@a or exists(select 1 from dbo.uganda_registration where mission_seq=@m) or exists(select 1 from dbo.uganda_payment where mission_seq=@m) THROW 51004,N'삭제 불가',1;
 delete dbo.uganda_mission where seq=@m;
 SET @result=0;
 END
 ELSE IF @op='save'
 BEGIN
 IF @a<>0 AND @m<>@a AND JSON_VALUE(@json,'$.use')='1'
    THROW 51003,N'사용 차수는 힐링미션 전환에서만 변경할 수 있습니다.',1;
 DECLARE @no int=json_value(@json,'$.mission_no'),@name nvarchar(100)=trim(json_value(@json,'$.mission_name')),@place nvarchar(200)=trim(json_value(@json,'$.place')),@s date=json_value(@json,'$.start_date'),@e date=json_value(@json,'$.end_date'),@intro nvarchar(max)=(select introduction from openjson(@json) with(introduction nvarchar(max))),@bank nvarchar(300)=json_value(@json,'$.bank_info');
 IF isnull(@name,'')='' or isnull(@place,'')='' or @s>@e THROW 51003,N'입력 오류',1;
 IF @m=0
 BEGIN
 insert dbo.uganda_mission(mission_no,mission_name,place,start_date,end_date,introduction,bank_info,filename,attachment) values(@no,@name,@place,@s,@e,@intro,@bank,@filename,@file);
 SET @m=scope_identity(); SET @result=@m;
 END
 ELSE
 BEGIN
 update dbo.uganda_mission set mission_no=@no,mission_name=@name,place=@place,start_date=@s,end_date=@e,introduction=@intro,bank_info=@bank,filename=case when @remove=1 then null else coalesce(@filename,filename) end,attachment=case when @remove=1 then null else coalesce(@file,attachment) end where seq=@m;
 END
 END
 ELSE IF isnull(@op,'')<>'switch' THROW 51003,N'작업 오류',1;
 IF @op='switch' OR (@op='save' and @a=0)
 BEGIN
 IF @m=0 THROW 51001,N'차수 없음',1;
 IF @m<>@a
 BEGIN
 update dbo.uganda_mission set is_active=0 where seq=@a;
 update dbo.uganda_mission set is_active=1 where seq=@m;
 insert dbo.uganda_change_log(request_id,actor,mission_seq,entity,entity_seq,action,old_mission_seq,new_mission_seq) values(@request,@actor,@m,'mission',@m,'switch',nullif(@a,0),@m);
 END
 END
 SET @id=@m;
END
ELSE IF @kind='registration' and @op='batch'
BEGIN
 DECLARE @rows table(n int primary key,o varchar(5),i int,v varchar(18),nm nvarchar(50),g varchar(5),mt int,st varchar(5),p varchar(30),pm int,memo nvarchar(500),why nvarchar(200));
 insert @rows select * from openjson(@json,'$.rows') with(n int,o varchar(5),i int,v varchar(18),nm nvarchar(50),g varchar(5),mt int,st varchar(5),p varchar(30),pm int,memo nvarchar(500),why nvarchar(200));
 IF not exists(select 1 from @rows) or exists(select i from @rows where i>0 group by i having count(*)>1) THROW 51003,N'행 중복',1;
 DECLARE @n int,@o varchar(5),@nm nvarchar(50),@g varchar(5),@mt int,@st varchar(5),@p varchar(30),@pm int,@memo nvarchar(500),@state char,@next char,@method int,@error nvarchar(200);
 WHILE exists(select 1 from @rows)
 BEGIN
 select top 1 @n=n,@o=o,@id=i,@v=v,@nm=trim(nm),@g=g,@mt=mt,@st=st,@p=p,@pm=pm,@memo=memo,@why=why from @rows order by n;
 IF len(@why)>200 THROW 51003,N'사유 길이',1;
 SET @error=concat(@n,N'행 입력값 확인');
 SET @old=null; SET @state=null; SET @method=null;
 IF @o is null or @o not in('I','U','E','F','C','R','D') or (@o='I' and isnull(@id,0)<>0) or (@o not in('I','U') and isnull(trim(@why),'')='') THROW 51003,@error,1;
 IF @o<>'I'
 BEGIN
 select @old=paid_amount,@state=reg_state,@method=pay_method from dbo.uganda_registration where seq=@id and mission_seq=@m and convert(varchar(18),convert(binary(8),rv),1)=@v and reg_state<>'D';
 IF @state is null THROW 51002,N'등록 변경 충돌',1;
 IF (@state='C' and @o not in('R','F','E')) or (@state='A' and @o='R') THROW 51004,@error,1;
 END
 SET @next=case @o when 'C' then 'C' when 'D' then 'D' when 'R' then 'A' else isnull(@state,'A') end;
 IF @o in('I','U','E','F')
 BEGIN
 IF isnull(@p,'')='' or len(@p)>18 or @p like '%[^0-9]%' THROW 51003,@error,1;
 SET @amt=convert(decimal(18,0),@p);
 IF @o='F'
 BEGIN
 IF @amt<=0 or @amt>@old THROW 51003,@error,1;
 SET @amt=@old-@amt; SET @pm=@method;
 END
 IF @o='U' and (@amt<@old or (@old>0 and @method<>@pm)) THROW 51003,@error,1;
 IF @amt=0 SET @pm=null;
 IF @amt>0 and isnull(@pm,0) not in(1,2) THROW 51003,@error,1;
 END
 ELSE BEGIN SET @amt=@old; SET @pm=@method; END
 IF @next='A' AND @amt<=0
 BEGIN
    SET @error=concat(@n,N'행 납부금액은 1원 이상이어야 합니다. 전액 환불은 등록 취소 후 처리하세요.');
    THROW 51003,@error,1;
 END
 DECLARE @editDetails bit=CASE WHEN @o IN ('I','U') OR (@state='A' AND @o IN ('E','F')) THEN 1 ELSE 0 END;
 IF @editDetails=1 and (isnull(@nm,'')='' or isnull(@g,'') not in('M','F') or isnull(@st,'') not in('G','S') or isnull(@mt,0) not between 1 and 3) THROW 51003,@error,1;
 IF @o='I'
 BEGIN
 insert dbo.uganda_registration(mission_seq,person_name,gender,member_type,student_type,paid_amount,pay_method,memo) values(@m,@nm,@g,@mt,@st,@amt,@pm,@memo);
 SET @id=scope_identity();
 END
 ELSE IF @o='D'
 BEGIN
    -- Only explicit, version-checked selections from this mission can be removed.
    DELETE dbo.uganda_registration
    WHERE seq=@id AND mission_seq=@m AND reg_state='A' AND CONVERT(varchar(18),CONVERT(binary(8),rv),1)=@v;
    IF @@ROWCOUNT<>1 THROW 51002,N'등록 변경 충돌',1;
    SET @amt=0;
    SET @pm=NULL;
 END
 ELSE
 update dbo.uganda_registration set person_name=iif(@editDetails=1,@nm,person_name),gender=iif(@editDetails=1,@g,gender),student_type=iif(@editDetails=1,@st,student_type),member_type=iif(@editDetails=1,@mt,member_type),memo=iif(@editDetails=1,@memo,memo),paid_amount=@amt,pay_method=@pm,reg_state=@next,cancelled_at=case when @o='C' then sysutcdatetime() when @next='C' then cancelled_at end where seq=@id;
 insert dbo.uganda_change_log(request_id,actor,mission_seq,entity,entity_seq,action,old_amount,new_amount,old_method,new_method,old_state,new_state,reason) values(@request,@actor,@m,@kind,@id,@o,@old,@amt,@method,@pm,@state,@next,@why);
 delete @rows where n=@n;
 END
END
ELSE IF @t is not null
BEGIN
 DECLARE @item int=json_value(@json,'$.cash_item_seq'),@label nvarchar(50)=trim(json_value(@json,'$.item_nm')),@content nvarchar(200)=trim(json_value(@json,'$.payment_item')),@date date=json_value(@json,'$.payment_dt'),@memo2 nvarchar(1000)=json_value(@json,'$.payment_item_desc'),@money varchar(30)=json_value(@json,'$.payment');
 IF @op='addItem'
 BEGIN
 IF replace(isnull(@label,''),' ','') in ('',N'등록비',N'등록비전체',N'수양회비',N'등록비환불') THROW 51003,N'항목명 확인',1;
 insert dbo.uganda_cash_item(cash_type,item_nm) values(@t,@label);
 SET @id=scope_identity();
 END
 ELSE IF @op='toggle'
 BEGIN
 update dbo.uganda_cash_item set enabled=1-enabled where seq=@id and cash_type=@t and convert(varchar(18),convert(binary(8),rv),1)=@v;
 IF @@ROWCOUNT<>1 THROW 51002,N'항목 확인',1;
 END
 ELSE
 BEGIN
 IF @id<>0
 BEGIN
 select @old=payment from dbo.uganda_payment where seq=@id and mission_seq=@m and cash_type=@t and convert(varchar(18),convert(binary(8),rv),1)=@v;
 IF @old is null THROW 51002,N'거래 변경 충돌',1;
 END
 IF @op='delete' and @id>0 and isnull(trim(@why),'')<>''
 delete dbo.uganda_payment where seq=@id;
 ELSE IF @op='save'
 BEGIN
 IF isnull(@content,'')='' or isnull(@money,'')='' or @money like '%[^0-9]%' or len(@money)>18 or not exists(select 1 from dbo.uganda_cash_item c where seq=@item and cash_type=@t and is_registration_fee=0 and (enabled=1 or exists(select 1 from dbo.uganda_payment where seq=@id and cash_item_seq=@item))) THROW 51003,N'거래 확인',1;
 SET @amt=convert(decimal(18,0),@money);
 IF @amt<@old and isnull(trim(@why),'')='' THROW 51003,N'사유 필요',1;
 IF @id=0
 BEGIN
 insert dbo.uganda_payment(mission_seq,cash_type,cash_item_seq,payment_item,payment,payment_dt,payment_item_desc,filename,attachment) values(@m,@t,@item,@content,@amt,@date,@memo2,@filename,@file);
 SET @id=scope_identity();
 END
 ELSE update dbo.uganda_payment set cash_item_seq=@item,payment_item=@content,payment=@amt,payment_dt=@date,payment_item_desc=@memo2,filename=case when @remove=1 then null else coalesce(@filename,filename) end,attachment=case when @remove=1 then null else coalesce(@file,attachment) end where seq=@id;
 END
 ELSE THROW 51003,N'거래 확인',1;
 END
END
ELSE THROW 51003,N'작업 오류',1;
END
IF @kind<>'registration' and @op<>'switch'
insert dbo.uganda_change_log(request_id,actor,mission_seq,entity,entity_seq,action,old_amount,new_amount,reason) values(@request,@actor,NULLIF(@m,0),@kind,@id,@op,@old,@amt,@why);
insert dbo.uganda_write_request(request_id,actor,payload_hash,result_seq) values(@request,@actor,@hash,@result);
COMMIT;
select @result result_seq;
END
