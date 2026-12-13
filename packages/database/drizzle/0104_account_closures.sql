-- Financial and audit rows keep an inert user FK. No deletion is scheduled without approval.
CREATE TABLE account_closures (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 reason text CHECK(reason IN ('unused','privacy','unwanted','problems','duplicate','other','unspecified')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cancelled','approved','rejected','erased')),
 requested_at timestamptz NOT NULL DEFAULT now(),
 decided_by uuid REFERENCES users(id) ON DELETE RESTRICT,
 decided_at timestamptz,
 erase_at timestamptz,
 erased_at timestamptz,
 CHECK (decided_by IS DISTINCT FROM user_id),
 CHECK ((status IN ('approved','erased')) = (erase_at IS NOT NULL)),
 CHECK ((status IN ('approved','rejected','erased')) = (decided_by IS NOT NULL AND decided_at IS NOT NULL)),
 CHECK (erase_at IS NULL OR erase_at = decided_at + interval '2160 hours'),
 CHECK ((status='erased') = (erased_at IS NOT NULL)),
 CHECK (erased_at IS NULL OR erased_at >= erase_at)
);
CREATE UNIQUE INDEX account_closures_active_idx ON account_closures(user_id) WHERE status IN ('pending','approved','erased');
CREATE INDEX account_closures_due_idx ON account_closures(erase_at) WHERE status='approved';
CREATE INDEX account_closures_history_idx ON account_closures(user_id,requested_at DESC);
--> statement-breakpoint
CREATE TABLE account_preservation_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 case_number varchar(100) NOT NULL,
 actor_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL CHECK(expires_at > created_at)
);
CREATE INDEX account_preservation_orders_expiry_idx ON account_preservation_orders(user_id,expires_at);
-- When the sender is erased first, retain only messages covered by a recipient order.
-- Never read these copies in the normal inbox or outside the audited export.
CREATE TABLE account_preserved_inbox (
 recipient_user_id uuid NOT NULL REFERENCES users(id),
 channel text NOT NULL CHECK(channel IN ('direct','showcase')),
 conversation_id uuid NOT NULL,
 message_id uuid NOT NULL,
 sender_user_id uuid NOT NULL REFERENCES users(id),
 created_at timestamptz NOT NULL,
 deleted_at timestamptz,
 body text NOT NULL,
 PRIMARY KEY(channel,message_id)
);
CREATE INDEX account_preserved_inbox_scope ON account_preserved_inbox(recipient_user_id,created_at);
CREATE TABLE account_media_cleanup (
 storage_key text PRIMARY KEY,
 next_attempt_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE FUNCTION protect_closed_account_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status <> 'disabled' AND EXISTS(SELECT 1 FROM account_closures WHERE user_id=NEW.id AND status IN ('approved','erased')) THEN
   RAISE EXCEPTION 'ACCOUNT_CLOSED';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_closed_account_status_trg BEFORE UPDATE OF status ON users
 FOR EACH ROW WHEN(OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION protect_closed_account_status();
--> statement-breakpoint
-- The API scheduler executes one item per transaction. SKIP LOCKED supports multiple API instances.
CREATE FUNCTION erase_due_account() RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE subject_uid uuid; tombstone text; mailbox text;
BEGIN
 DELETE FROM account_preserved_inbox i WHERE NOT EXISTS (
   SELECT 1 FROM account_preservation_orders h WHERE h.user_id=i.recipient_user_id AND h.expires_at>now()
 );
 SELECT c.user_id INTO subject_uid FROM account_closures c JOIN users u ON u.id=c.user_id
 WHERE c.status='approved' AND c.erase_at<=now() AND u.status='disabled'
 AND NOT EXISTS(SELECT 1 FROM account_preservation_orders h WHERE h.user_id=c.user_id AND h.expires_at>now())
 ORDER BY c.erase_at LIMIT 1 FOR UPDATE OF u,c SKIP LOCKED;
 IF subject_uid IS NULL THEN RETURN false; END IF;
 IF EXISTS (SELECT 1 FROM account_preservation_orders h WHERE h.user_id=subject_uid AND h.expires_at>now()) THEN RETURN false; END IF;
 tombstone:='deleted_'||left(replace(gen_random_uuid()::text,'-',''),23);
 mailbox:=tombstone||'@deleted.invalid';

 -- Save object keys transactionally. Storage deletion is retried after commit.
 INSERT INTO account_media_cleanup(storage_key)
 SELECT k FROM (
   SELECT avatar_key k FROM user_profiles WHERE user_id=subject_uid
   UNION SELECT cover_key FROM user_profiles WHERE user_id=subject_uid
   UNION SELECT m.storage_key FROM post_media m JOIN posts p ON p.id=m.post_id WHERE p.author_user_id=subject_uid
   UNION SELECT m.storage_key FROM story_media m JOIN stories s ON s.id=m.story_id WHERE s.user_id=subject_uid
   UNION SELECT image_key FROM showcase_item_images i JOIN showcase_items s ON s.id=i.item_id WHERE s.owner_user_id=subject_uid
   UNION SELECT storage_key FROM post_media_uploads WHERE owner_user_id=subject_uid AND status='pending'
   UNION SELECT u.storage_key FROM local_news_revision_media m JOIN local_news n ON n.id=m.news_id
     JOIN post_media_uploads u ON u.id=m.upload_id WHERE n.author_user_id=subject_uid
 ) keys WHERE k IS NOT NULL AND length(k)>0 ON CONFLICT DO NOTHING;
 DELETE FROM post_media WHERE post_id IN (SELECT id FROM posts WHERE author_user_id=subject_uid);
 DELETE FROM story_media WHERE story_id IN (SELECT id FROM stories WHERE user_id=subject_uid);
 DELETE FROM showcase_item_images WHERE item_id IN (SELECT id FROM showcase_items WHERE owner_user_id=subject_uid);
 UPDATE showcase_items SET title='Silindi',description='İçerik silindi.',status='removed',removed_at=now() WHERE owner_user_id=subject_uid;
 UPDATE stories SET text=NULL,deleted_at=now() WHERE user_id=subject_uid;
 UPDATE event_reviews SET body='Silindi',status='deleted',deleted_at=now() WHERE user_id=subject_uid;
 UPDATE events SET contact_name=NULL,contact_phone=NULL,contact_email=NULL,contact_url=NULL WHERE organizer_user_id=subject_uid;
 DELETE FROM neighborhood_replies WHERE author_id=subject_uid;
 DELETE FROM neighborhood_posts WHERE author_id=subject_uid;
 DELETE FROM neighborhood_responses WHERE user_id=subject_uid;
 DELETE FROM neighborhood_changes WHERE user_id=subject_uid;
 DELETE FROM neighborhood_members WHERE user_id=subject_uid;
 DELETE FROM local_news_revision_media WHERE news_id IN (SELECT id FROM local_news WHERE author_user_id=subject_uid);
 UPDATE local_reporters SET status='revoked',updated_at=now() WHERE user_id=subject_uid;
 UPDATE local_news_revisions SET title='Silindi',body='Silindi',public_archive=false
 WHERE news_id IN (SELECT id FROM local_news WHERE author_user_id=subject_uid);
 UPDATE local_news SET status='removed',public_slug=NULL,reason=NULL WHERE author_user_id=subject_uid;
 UPDATE posts SET body=NULL,status='deleted',deleted_at=now(),updated_at=now() WHERE author_user_id=subject_uid;
 WITH gone AS (UPDATE post_comments SET body='Silindi',status='deleted',deleted_at=now(),updated_at=now()
   WHERE author_user_id=subject_uid AND status<>'deleted' RETURNING post_id)
 UPDATE posts p SET comment_count=greatest(0,p.comment_count-g.n)
 FROM (SELECT post_id,count(*) n FROM gone GROUP BY post_id) g WHERE p.id=g.post_id;
 UPDATE post_comments SET body='Silindi' WHERE author_user_id=subject_uid;
 WITH gone AS (DELETE FROM post_likes WHERE user_id=subject_uid RETURNING post_id)
 UPDATE posts p SET like_count=greatest(0,p.like_count-1) FROM gone WHERE p.id=gone.post_id;
 DELETE FROM content_mentions WHERE mentioned_user_id=subject_uid OR created_by_user_id=subject_uid;
 DELETE FROM saved_items WHERE user_id=subject_uid;
 DELETE FROM story_likes WHERE user_id=subject_uid;
 DELETE FROM story_views WHERE viewer_user_id=subject_uid;
 DELETE FROM post_polls WHERE post_id IN (SELECT id FROM posts WHERE author_user_id=subject_uid);
 WITH gone AS (DELETE FROM post_poll_votes WHERE user_id=subject_uid RETURNING option_id)
 UPDATE post_poll_options o SET vote_count=greatest(0,o.vote_count-1) FROM gone WHERE o.id=gone.option_id;
 WITH ended AS (UPDATE group_memberships SET status='left',ended_at=now(),updated_at=now()
     WHERE user_id=subject_uid AND status='active' RETURNING group_id)
 UPDATE groups g SET member_count=greatest(0,g.member_count-1) FROM ended WHERE g.id=ended.group_id;
 UPDATE moderation_reports SET target_summary=NULL,evidence_json=NULL
 WHERE target_user_id=subject_uid AND target_type::text IN ('post','comment','dm_message','group_chat_message','story','review');
 INSERT INTO account_preserved_inbox(recipient_user_id,channel,conversation_id,message_id,sender_user_id,created_at,deleted_at,body)
 SELECT recipient,channel,conversation,message,subject_uid,created_at,deleted_at,body FROM (
   SELECT CASE WHEN c.user_low_id=subject_uid THEN c.user_high_id ELSE c.user_low_id END recipient,
     'direct' AS channel,c.public_id AS conversation,m.public_id AS message,m.created_at,m.deleted_at,m.body
   FROM dm_messages m JOIN dm_conversations c ON c.id=m.conversation_id WHERE m.sender_user_id=subject_uid
   UNION ALL
   SELECT CASE WHEN c.buyer_user_id=subject_uid THEN c.seller_user_id ELSE c.buyer_user_id END,
     'showcase',c.public_id,m.public_id,m.created_at,NULL,m.body
   FROM showcase_messages m JOIN showcase_conversations c ON c.id=m.conversation_id WHERE m.sender_user_id=subject_uid
 ) records WHERE EXISTS(SELECT 1 FROM account_preservation_orders h WHERE h.user_id=recipient AND h.expires_at>now());
 UPDATE dm_messages SET body='Silindi',deleted_at=coalesce(deleted_at,now()) WHERE sender_user_id=subject_uid;
 UPDATE dm_conversations c SET (last_message_at,last_message_preview)=
   (SELECT m.created_at,left(m.body,160) FROM dm_messages m WHERE m.conversation_id=c.id AND m.deleted_at IS NULL
    ORDER BY m.created_at DESC,m.id DESC LIMIT 1)
 WHERE subject_uid IN (c.user_low_id,c.user_high_id);
 UPDATE group_channel_messages SET body='Silindi',deleted_at=coalesce(deleted_at,now()) WHERE sender_user_id=subject_uid;
 UPDATE group_channels c SET (last_message_at,last_message_preview)=
   (SELECT m.created_at,left(m.body,160) FROM group_channel_messages m WHERE m.channel_id=c.id AND m.deleted_at IS NULL ORDER BY m.created_at DESC,m.id DESC LIMIT 1)
 WHERE EXISTS (SELECT 1 FROM group_channel_messages m WHERE m.sender_user_id=subject_uid AND m.channel_id=c.id);
 DELETE FROM showcase_messages WHERE sender_user_id=subject_uid;
 UPDATE showcase_conversations c SET (last_message_at,last_message_preview)=
   (SELECT m.created_at,left(m.body,160) FROM showcase_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC,m.id DESC LIMIT 1)
 WHERE subject_uid IN (c.buyer_user_id,c.seller_user_id);
 DELETE FROM notifications WHERE actor_user_id=subject_uid OR recipient_user_id=subject_uid;
 DELETE FROM notification_preferences WHERE user_id=subject_uid;
 DELETE FROM friendships WHERE subject_uid IN (user_low_id,user_high_id);
 DELETE FROM friend_requests WHERE subject_uid IN (recipient_user_id,requester_user_id);
 DELETE FROM user_blocks WHERE subject_uid IN (blocker_user_id,blocked_user_id);
 DELETE FROM user_mutes WHERE subject_uid IN (muter_user_id,muted_user_id);
 UPDATE contact_tickets SET email=NULL,subject='Silindi',body='Silindi' WHERE user_id=subject_uid;
 UPDATE contact_ticket_replies SET body='Silindi' WHERE author_user_id=subject_uid;
 DELETE FROM user_online_sessions WHERE user_id=subject_uid;
 DELETE FROM user_online_activity WHERE user_id=subject_uid;
 DELETE FROM user_online_days WHERE user_id=subject_uid;
 UPDATE security_events SET user_id=NULL,metadata='{}'::jsonb WHERE user_id=subject_uid;
 DELETE FROM sessions WHERE user_id=subject_uid;
 DELETE FROM auth_accounts WHERE user_id=subject_uid;
 DELETE FROM password_change_codes WHERE user_id=subject_uid;
 DELETE FROM password_reset_tokens WHERE user_id=subject_uid;
 DELETE FROM email_verification_tokens WHERE user_id=subject_uid;
 DELETE FROM user_location_change_requests WHERE user_id=subject_uid;
 DELETE FROM user_location_history WHERE user_id=subject_uid;
 DELETE FROM user_locations WHERE user_id=subject_uid;
 DELETE FROM user_interests WHERE user_id=subject_uid;
 DELETE FROM user_interest_scores WHERE user_id=subject_uid;
 DELETE FROM user_survey_answers WHERE user_id=subject_uid;
 DELETE FROM user_passport_stamps WHERE user_id=subject_uid;
 DELETE FROM user_badges WHERE user_id=subject_uid;
 UPDATE user_profiles SET username=tombstone,normalized_username=tombstone,first_name='Silinmiş',last_name='Kullanıcı',
   birth_date='1900-01-01',bio=NULL,interest_survey_completed_at=NULL,theme_preference='system',avatar_key=NULL,cover_key=NULL,updated_at=now() WHERE user_id=subject_uid;
 UPDATE users SET email=mailbox,normalized_email=mailbox,phone=NULL,last_login_at=NULL,email_verified_at=NULL,updated_at=now() WHERE id=subject_uid;
 UPDATE account_closures SET reason=NULL WHERE user_id=subject_uid;
 UPDATE account_closures SET status='erased',erased_at=now() WHERE user_id=subject_uid AND status='approved';
 RETURN true;
END $$;
