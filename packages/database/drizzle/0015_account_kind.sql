CREATE TYPE account_kind AS ENUM ('member', 'business', 'institution');

ALTER TABLE users
  ADD COLUMN account_kind account_kind NOT NULL DEFAULT 'member';

CREATE INDEX users_account_kind_idx ON users (account_kind);
