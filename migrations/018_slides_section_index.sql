-- Round 189: a song's sections are written again each time it is saved, and SQLite looks for the slides of every section it removes.
-- Without this it read every slide in the library each time: 12 ms for each save with 2,500 songs, and 16 s to erase them all.
CREATE INDEX idx_slides_section ON slides(section_id);
