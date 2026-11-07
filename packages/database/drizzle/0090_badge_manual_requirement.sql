-- Yöneticinin koşula bağlı olmayan, kendi oluşturduğu rozeti elle verebilmesi
-- için serbest atama türü. Bu türü kullanan rozetler hiçbir uygunluk hesabına
-- girmez: `refreshBadges` bunları ne otomatik verir ne de geri alır; yalnızca
-- yönetim panelinden atanır ve kaldırılır.
--
-- ADD VALUE yeni değeri aynı transaction içinde kullanmadığımız için güvenlidir
-- (PostgreSQL 12+); mevcut satırlar ve enum sırası değişmez.
ALTER TYPE "badge_requirement_type" ADD VALUE IF NOT EXISTS 'manual_assignment';
