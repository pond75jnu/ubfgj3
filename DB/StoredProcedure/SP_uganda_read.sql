CREATE OR ALTER PROCEDURE dbo.SP_uganda_read @m int=0,@kind varchar(20),@id int=0
AS
BEGIN
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRAN;
IF @kind IN ('access','accessItems')
BEGIN
 select menu_path,menu_auth,parent_seq,seq from dbo.menu_master where menu_path like '/uganda%'
   and (@kind='accessItems' or menu_path<>'/uganda/items.aspx'); -- Six rows for older web clients.
 COMMIT;
 RETURN;
END
IF @kind='items'
BEGIN
 SELECT i.seq,i.cash_type,i.item_nm,i.item_desc,i.enabled,i.is_registration_fee,
        CONVERT(varchar(18),CONVERT(binary(8),i.rv),1) v,
        (SELECT COUNT(*) FROM dbo.uganda_payment p WHERE p.cash_item_seq=i.seq) usage_count
 FROM dbo.uganda_cash_item i ORDER BY i.seq;
 COMMIT;
 RETURN;
END
DECLARE @type int=case @kind when 'income' then 1 when 'expenses' then 2 end;
IF @kind IN ('registration','income','expenses','status') AND @m<>0
   AND NOT EXISTS(SELECT 1 FROM dbo.uganda_mission WHERE seq=@m AND is_active=1)
    THROW 51003,N'현재 사용 중인 차수가 아닙니다. 새로 조회해 주세요.',1;
IF @id>0
BEGIN
 IF @kind='mission' select filename,attachment from dbo.uganda_mission where seq=@id and seq=@m;
 ELSE select filename,attachment from dbo.uganda_payment where seq=@id and mission_seq=@m and cash_type=@type;
END
ELSE
BEGIN
 select seq,mission_no,mission_name,place,start_date,end_date,is_active,convert(varchar(18),convert(binary(8),rv),1) v,
 case when @kind='mission' then introduction end introduction,case when @kind='mission' then bank_info end bank_info,filename
 from dbo.uganda_mission where @kind in ('mission','switch') or is_active=1 order by mission_no desc;
 IF @m=0 select @m=seq from dbo.uganda_mission where is_active=1;
 IF @m<>0 AND NOT EXISTS(select 1 from dbo.uganda_mission where seq=@m) THROW 51001,N'차수 없음',1;
 select seq,person_name,gender,member_type,student_type,convert(varchar(20),paid_amount) paid_amount,pay_method,memo,reg_state,cancelled_at,convert(varchar(18),convert(binary(8),rv),1) v from dbo.uganda_registration where mission_seq=@m and reg_state<>'D' and @kind in ('registration') order by seq;
 select seq,item_nm,enabled,convert(varchar(18),convert(binary(8),rv),1) v from dbo.uganda_cash_item where cash_type=@type and is_registration_fee=0 order by item_nm;
 select p.seq,p.cash_type,c.item_nm,p.cash_item_seq,p.payment_item,convert(varchar(20),p.payment) payment,p.payment_dt,p.payment_item_desc,p.filename,convert(varchar(18),convert(binary(8),p.rv),1) v from dbo.uganda_payment p join dbo.uganda_cash_item c on c.seq=p.cash_item_seq where p.mission_seq=@m and p.cash_type=@type order by payment_dt desc,p.seq desc;
 ;with r as (
  select count(case when reg_state='A' then 1 end) registered_count,
   coalesce(sum(case when reg_state='A' then paid_amount end),0) paid,
   coalesce(sum(case when reg_state='C' then paid_amount end),0) retained,
   count(case when reg_state='A' and gender='M' then 1 end) male,
   count(case when reg_state='A' and student_type='G' then 1 end) graduate,
   count(case when reg_state='A' and member_type=1 then 1 end) shepherd,
   count(case when reg_state='A' and member_type=2 then 1 end) leader,
   coalesce(sum(case when pay_method=1 then paid_amount end),0) transfer
  from dbo.uganda_registration where mission_seq=@m and reg_state in ('A','C')
 ), p as (
  select coalesce(sum(case when cash_type=1 then payment end),0) extra,
   coalesce(sum(case when cash_type=2 then payment end),0) spent
  from dbo.uganda_payment where mission_seq=@m
 )
 select fee.seq fee_item_seq,fee.item_nm fee_item_nm,registered_count,male,graduate,shepherd,leader,convert(varchar(40),transfer) transfer,
 convert(varchar(40),paid) paid,convert(varchar(40),retained) retained,
 convert(varchar(40),paid+retained) fees,convert(varchar(40),paid+retained+extra) income,
 convert(varchar(40),spent) spent,convert(varchar(40),paid+retained+extra-spent) balance from r cross join p
 cross join dbo.uganda_cash_item fee where fee.is_registration_fee=1;
 select p.cash_type,c.item_nm,convert(varchar(40),sum(p.payment)) total
 from dbo.uganda_payment p join dbo.uganda_cash_item c on c.seq=p.cash_item_seq
 where p.mission_seq=@m and @kind='status' group by p.cash_type,c.item_nm order by p.cash_type,c.item_nm;
END
COMMIT;
END
