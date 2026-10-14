-- SosyoSpark kapsamlı iyileştirmeleri: video desteği, hikaye etkileşimleri,
-- öne çıkarılan gönderiler, çoklu il reklamları ve kullanıcı ilgi alanları.

-- 1) Medya türlerine video desteği eklenir.
ALTER TYPE post_media_type ADD VALUE IF NOT EXISTS 'video';
--> statement-breakpoint
ALTER TYPE story_media_type ADD VALUE IF NOT EXISTS 'video';
--> statement-breakpoint
-- Kaydedilebilir varlık türüne hikaye eklenir.
ALTER TYPE saved_entity_type ADD VALUE IF NOT EXISTS 'story';
--> statement-breakpoint

-- 2) Hikaye medyası video MIME türlerini kabul eder.
ALTER TABLE story_media
  DROP CONSTRAINT story_media_image_mime_chk;
--> statement-breakpoint
ALTER TABLE story_media
  ADD CONSTRAINT story_media_image_mime_chk CHECK (
    mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')
  );
--> statement-breakpoint

-- 3) Gönderi medyası video MIME türlerini kabul eder.
ALTER TABLE post_media
  DROP CONSTRAINT post_media_image_mime_chk;
--> statement-breakpoint
ALTER TABLE post_media
  ADD CONSTRAINT post_media_image_mime_chk CHECK (
    mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')
  );
--> statement-breakpoint
ALTER TABLE post_media_uploads
  DROP CONSTRAINT post_media_uploads_image_mime_chk;
--> statement-breakpoint
ALTER TABLE post_media_uploads
  ADD CONSTRAINT post_media_uploads_image_mime_chk CHECK (
    mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm')
  );
--> statement-breakpoint

-- 4) Hikayeler 24 saat sonra arşivlenir; profil sekmesinde görüntülenebilir.
ALTER TABLE stories
  ADD COLUMN archived_at timestamptz;
--> statement-breakpoint
CREATE INDEX stories_archive_idx
  ON stories (user_id, archived_at, created_at)
  WHERE deleted_at IS NULL;
--> statement-breakpoint

-- 5) Hikaye beğenileri.
CREATE TABLE story_likes (
  story_id uuid NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id)
);
--> statement-breakpoint
CREATE INDEX story_likes_user_created_idx
  ON story_likes (user_id, created_at);
--> statement-breakpoint

-- 6) Gönderilere ilgi alanı bağlantısı (günlük serbest paylaşım hakkı).
ALTER TABLE posts
  ADD COLUMN interest_id uuid REFERENCES interests(id) ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX posts_interest_feed_idx
  ON posts (interest_id, status, published_at, id);
--> statement-breakpoint

-- 7) Öne çıkarılan (sponsorlu) gönderiler.
CREATE TABLE boosted_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  package_type varchar(16) NOT NULL,
  participation_cost integer NOT NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT boosted_posts_package_chk CHECK (package_type IN ('1_day', '7_days')),
  CONSTRAINT boosted_posts_window_chk CHECK (ends_at > starts_at),
  CONSTRAINT boosted_posts_cost_chk CHECK (participation_cost > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX boosted_posts_active_post_uidx
  ON boosted_posts (post_id)
  WHERE active = true;
--> statement-breakpoint
CREATE INDEX boosted_posts_active_window_idx
  ON boosted_posts (active, ends_at);
--> statement-breakpoint
CREATE INDEX boosted_posts_organization_idx
  ON boosted_posts (organization_id, created_at);
--> statement-breakpoint

-- 8) Yönetim reklamları: işletme seçmeden oluşturma, çoklu il ve hedef URL.
ALTER TABLE manual_ads
  ALTER COLUMN organization_profile_id DROP NOT NULL;
--> statement-breakpoint
-- 0062 satır-içi REFERENCES ile oluştuğu için gerçek ad ..._fkey biçimindedir.
ALTER TABLE manual_ads
  DROP CONSTRAINT manual_ads_organization_profile_id_fkey;
--> statement-breakpoint
ALTER TABLE manual_ads
  ADD CONSTRAINT manual_ads_organization_profile_id_organization_profiles_id_fk
  FOREIGN KEY (organization_profile_id)
  REFERENCES organization_profiles(id)
  ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE manual_ads
  ADD COLUMN target_provinces jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
ALTER TABLE manual_ads
  ADD COLUMN target_url varchar(1000);
--> statement-breakpoint
-- UNIQUE bir constraint'tir; DROP INDEX reddedilir, DROP CONSTRAINT gerekir.
ALTER TABLE manual_ads
  DROP CONSTRAINT manual_ads_business_unique;
--> statement-breakpoint
CREATE INDEX manual_ads_business_idx
  ON manual_ads (organization_profile_id);
--> statement-breakpoint
ALTER TABLE manual_ads
  DROP CONSTRAINT manual_ads_target_scope_check;
--> statement-breakpoint
ALTER TABLE manual_ads
  ADD CONSTRAINT manual_ads_target_scope_check
  CHECK (target_scope IN ('province', 'district', 'custom'));
--> statement-breakpoint

-- 9) Kullanıcı ilgi alanları (kayıt ve ayarlardan çoklu seçim, en az 1 zorunlu).
CREATE TABLE user_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL REFERENCES interests(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX user_interests_user_interest_uidx
  ON user_interests (user_id, interest_id);
--> statement-breakpoint
CREATE INDEX user_interests_interest_idx
  ON user_interests (interest_id);
