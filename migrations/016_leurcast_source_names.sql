-- Round 136: the name of LeurCast's source in OBS and of its input in vMix, saved as "CueDeck" before the app was renamed, becomes
-- "LeurCast" (OBS and vMix showed the app as CueDeck). A name the operator chose themselves is left alone. LeurCast renames the old
-- source in OBS and the old input in vMix the next time it connects (src/shared/legacyName.ts).
UPDATE settings SET value = json_set(value, '$.sourceName', 'LeurCast'), updated_at = datetime('now')
WHERE key = 'obs' AND json_valid(value) AND lower(trim(json_extract(value, '$.sourceName'))) = 'cuedeck';
UPDATE settings SET value = json_set(value, '$.inputName', 'LeurCast'), updated_at = datetime('now')
WHERE key = 'vmix' AND json_valid(value) AND lower(trim(json_extract(value, '$.inputName'))) = 'cuedeck';
