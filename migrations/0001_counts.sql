-- Git Rewind counters. Usernames are never stored: only a salted SHA-256 of the lowercased login.
CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,        -- 'link_views' | 'stories_finished'
  value INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO counters (name, value) VALUES ('link_views', 0), ('stories_finished', 0);

-- One row per developer who finished a story, ever.
CREATE TABLE IF NOT EXISTS devs (
  id         TEXT PRIMARY KEY,   -- hash of the login
  first_seen TEXT NOT NULL       -- YYYY-MM-DD
);

-- Once-a-day dedupe: a key counts at most once per day per kind. Old days are pruned.
CREATE TABLE IF NOT EXISTS seen_today (
  day  TEXT NOT NULL,
  kind TEXT NOT NULL,
  id   TEXT NOT NULL,
  PRIMARY KEY (day, kind, id)
);
