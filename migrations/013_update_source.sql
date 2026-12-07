-- Round 46: CueDeck releases now come from ruelbadua/cuedeck-releases. A repository saved in Settings > Updates before this
-- version pointed at the old place, so it is cleared once: empty means "the official CueDeck releases" from now on.
-- Only the repository changes; "Update automatically" and "Test versions" stay as they were.
UPDATE settings SET value = json_set(value, '$.repo', ''), updated_at = datetime('now')
WHERE key = 'updates' AND json_valid(value) AND json_extract(value, '$.repo') <> '';
