ALTER TABLE club ADD COLUMN login_notice varchar(500) NOT NULL DEFAULT '';
UPDATE persons SET phone = replace(phone, ' ', '')
WHERE replace(phone, ' ', '') ~ '^[+][1-9][0-9]{6,14}$'
AND (phone NOT LIKE '+420%' OR length(replace(phone, ' ', '')) = 13);
