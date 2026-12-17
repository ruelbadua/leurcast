-- Round 112: where a media file was brought in from on this computer (a folder in the Local Library or a file picked with
-- "This computer"), so a file that goes missing can be found again at its original place. NULL for older files.
ALTER TABLE media_assets ADD COLUMN source_path TEXT;
