CREATE TABLE platform_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  district_id uuid NOT NULL REFERENCES districts(id),
  week_start date NOT NULL,
  question text NOT NULL CHECK (length(btrim(question)) BETWEEN 5 AND 240),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  deleted_at timestamptz
);
CREATE UNIQUE INDEX platform_questions_current ON platform_questions(district_id)
  WHERE archived_at IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX platform_questions_week ON platform_questions(district_id,week_start)
  WHERE deleted_at IS NULL;
CREATE TABLE platform_question_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL REFERENCES platform_questions(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position BETWEEN 0 AND 5),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 160),
  UNIQUE(question_id,position),
  UNIQUE(question_id,id)
);
CREATE TABLE platform_question_votes (
  question_id uuid NOT NULL REFERENCES platform_questions(id) ON DELETE CASCADE,
  option_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(question_id,user_id),
  FOREIGN KEY(question_id,option_id) REFERENCES platform_question_options(question_id,id) ON DELETE CASCADE
);
CREATE INDEX platform_question_votes_option ON platform_question_votes(option_id);
--> statement-breakpoint
-- Preserve public identifiers and votes when moving earlier weekly posts to platform questions.
INSERT INTO platform_questions(id,district_id,week_start,question,created_by,created_at,archived_at,deleted_at)
SELECT p.public_id,w.district_id,w.week_start,k.question,p.author_user_id,p.created_at,
 CASE WHEN w.week_start < max(w.week_start) OVER (PARTITION BY w.district_id)
      THEN now() END,
 CASE WHEN p.status <> 'published' THEN coalesce(p.deleted_at,now()) END
FROM district_weekly_questions w JOIN posts p ON p.id=w.post_id JOIN post_polls k ON k.post_id=p.id;
INSERT INTO platform_question_options(id,question_id,position,body)
SELECT o.public_id,p.public_id,o.position,o.body FROM district_weekly_questions w
JOIN posts p ON p.id=w.post_id JOIN post_polls k ON k.post_id=p.id JOIN post_poll_options o ON o.poll_id=k.id;
INSERT INTO platform_question_votes(question_id,option_id,user_id)
SELECT p.public_id,o.public_id,v.user_id FROM district_weekly_questions w JOIN posts p ON p.id=w.post_id
JOIN post_polls k ON k.post_id=p.id JOIN post_poll_votes v ON v.poll_id=k.id JOIN post_poll_options o ON o.id=v.option_id;
UPDATE posts SET status='deleted',deleted_at=now()
WHERE id IN (SELECT post_id FROM district_weekly_questions) AND status='published';
