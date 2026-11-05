-- Onaylanmış bir kuruluşu yöneten üye hesapları, işletme/kurum hesabı
-- sahipleriyle aynı yönetim paneline düşmelidir. Onay akışı artık bunu
-- yazma anında yapıyor; bu migration daha önce onaylanmış kayıtları eşitler.
-- Yalnız hâlâ 'member' olan sahipler yükseltilir; mevcut operatör türü korunur.
-- municipality/university türleri kurum panelinde yönetilir; hesap türü
-- olarak 'institution' karşılığına eşlenir.
UPDATE "users" AS u
SET "account_kind" = CASE
      WHEN o."type"::text = 'business' THEN 'business'::"account_kind"
      ELSE 'institution'::"account_kind"
    END,
    "updated_at" = now()
FROM "organizations" AS o
WHERE o."owner_user_id" = u."id"
  AND o."status" = 'active'
  AND u."account_kind" = 'member';
