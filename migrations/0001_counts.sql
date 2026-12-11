-- Git Rewind visit counters: every hit on / and /u/, bots excluded. Nothing about visitors is stored.
CREATE TABLE IF NOT EXISTS counters (
  name  TEXT PRIMARY KEY,        -- 'home_views' (the landing, /) | 'link_views' (/u/ story links)
  value INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO counters (name, value) VALUES ('home_views', 0), ('link_views', 0);
