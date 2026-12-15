-- Round 100: releases now come from ruelbadua/leurcast-releases. A repository saved in Settings > Updates that still names the
-- old ruelbadua/cuedeck-releases is cleared, so it follows the official LeurCast releases. Any other repository is left alone.
UPDATE settings SET value = json_set(value, '$.repo', ''), updated_at = datetime('now')
WHERE key = 'updates' AND json_valid(value) AND lower(trim(json_extract(value, '$.repo'))) = 'ruelbadua/cuedeck-releases';
