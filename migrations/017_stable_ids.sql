-- Round 185: what the operator ties to a slide or a service item stays with it.
-- A slide's own name. Saving a song or presentation writes its slides again, so their row numbers change and get used again by other
-- slides; macro cues are kept by slide, and moved to a neighbour. The name stays the same for as long as the slide exists. Slides saved
-- before this have none and go by their number, which becomes their name the next time they are saved.
ALTER TABLE slides ADD COLUMN uid TEXT;
CREATE INDEX idx_slides_uid ON slides(uid) WHERE uid IS NOT NULL;
-- The highest number ever used, so a new service, item or presentation never gets the number of a deleted one (and with it its timeline,
-- its start time or a scheduled action). A later migration that builds one of these tables again must make its trigger again too.
CREATE TABLE id_marks (name TEXT PRIMARY KEY, last INTEGER NOT NULL);
INSERT INTO id_marks(name, last)
  SELECT 'playlist_items', MAX(
    COALESCE((SELECT MAX(id) FROM playlist_items), 0),
    COALESCE((SELECT MAX(CAST(substr(j.key, 6) AS INTEGER)) FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '{}' END) j WHERE s.key = 'timelines'), 0),
    COALESCE((SELECT MAX(CAST(json_extract(j.value, '$.do.itemId') AS INTEGER)) FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '[]' END) j WHERE s.key = 'schedule' AND j.type = 'object'), 0));
INSERT INTO id_marks(name, last)
  SELECT 'playlists', MAX(
    COALESCE((SELECT MAX(id) FROM playlists), 0),
    COALESCE((SELECT MAX(CAST(j.key AS INTEGER)) FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '{}' END) j WHERE s.key = 'serviceStarts'), 0),
    COALESCE((SELECT MAX(CAST(json_extract(j.value, '$.do.playlistId') AS INTEGER)) FROM settings s, json_each(CASE WHEN json_valid(s.value) THEN s.value ELSE '[]' END) j WHERE s.key = 'schedule' AND j.type = 'object' AND json_extract(j.value, '$.do.type') = 'goLiveItem'), 0));
INSERT INTO id_marks(name, last) SELECT 'presentations', COALESCE(MAX(id), 0) FROM presentations;
CREATE TRIGGER mark_playlist_items AFTER DELETE ON playlist_items BEGIN
  UPDATE id_marks SET last = OLD.id WHERE name = 'playlist_items' AND last < OLD.id;
END;
CREATE TRIGGER mark_playlists AFTER DELETE ON playlists BEGIN
  UPDATE id_marks SET last = OLD.id WHERE name = 'playlists' AND last < OLD.id;
END;
CREATE TRIGGER mark_presentations AFTER DELETE ON presentations BEGIN
  UPDATE id_marks SET last = OLD.id WHERE name = 'presentations' AND last < OLD.id;
END;
