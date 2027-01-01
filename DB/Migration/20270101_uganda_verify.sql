SELECT (SELECT COUNT(*) FROM dbo.uganda_mission) missions,
 (SELECT COUNT(*) FROM dbo.uganda_mission WHERE is_active=1) active_count,
 (SELECT COUNT(*) FROM dbo.uganda_registration) registrations,
 (SELECT COUNT(*) FROM dbo.uganda_payment) payments,
 (SELECT COUNT(*) FROM dbo.uganda_cash_item) items,
 (SELECT COUNT(*) FROM dbo.uganda_change_log) logs,
 (SELECT COUNT(*) FROM dbo.uganda_write_request) requests,
 (SELECT COUNT(*) FROM dbo.menu_master WHERE menu_path LIKE '/uganda%') menus;
SELECT m.seq,m.mission_no,r.people,r.fees,p.income,p.spent,r.fees+p.income-p.spent balance
FROM dbo.uganda_mission m
CROSS APPLY (SELECT count(case when reg_state='A' then 1 end) people,coalesce(sum(paid_amount),0) fees FROM dbo.uganda_registration WHERE mission_seq=m.seq and reg_state<>'D') r
CROSS APPLY (SELECT coalesce(sum(case when cash_type=1 then payment end),0) income,coalesce(sum(case when cash_type=2 then payment end),0) spent FROM dbo.uganda_payment WHERE mission_seq=m.seq) p;
SELECT menu_nm,menu_path,menu_order,menu_auth FROM dbo.menu_master
WHERE parent_seq=4 AND menu_path IN ('/uganda/items.aspx','/uganda/mission.aspx') ORDER BY menu_order;
SELECT cash_type,COUNT(*) codes,COUNT(CASE WHEN enabled=1 THEN 1 END) enabled_codes
FROM dbo.uganda_cash_item GROUP BY cash_type;
SELECT COUNT(*) AS invalid_payment_codes FROM dbo.uganda_payment p
LEFT JOIN dbo.uganda_cash_item i ON i.seq=p.cash_item_seq AND i.cash_type=p.cash_type WHERE i.seq IS NULL;
SELECT i.seq AS fee_item_seq,i.item_nm,i.enabled,COUNT(p.seq) AS manual_fee_payments
FROM dbo.uganda_cash_item i LEFT JOIN dbo.uganda_payment p ON p.cash_item_seq=i.seq
WHERE i.is_registration_fee=1 GROUP BY i.seq,i.item_nm,i.enabled;
