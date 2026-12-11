-- Git Rewind visit counters. No usernames or IPs are stored: the dedupe keys are salted SHA-256 hashes.
CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,        -- 'home_views' (the landing, /) | 'link_views' (/u/ story links)
  value INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO counters (name, value) VALUES ('home_views', 0), ('link_views', 0);

-- Once-a-day dedupe: a viewer counts at most once per day per page. Old days are pruned.
CREATE TABLE IF NOT EXISTS seen_today (
  day  TEXT NOT NULL,
  kind TEXT NOT NULL,
  id   TEXT NOT NULL,
  PRIMARY KEY (day, kind, id)
);
