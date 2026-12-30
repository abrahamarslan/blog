-- One row for each drawing. `up` is 0 until it's been looked at.
CREATE TABLE sheets (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	words TEXT NOT NULL,
	-- The strokes, as src/lib/doodle.ts describes them.
	drawing TEXT NOT NULL,
	-- A hash of the key in the sender's browser, which can take the drawing down again.
	key_hash TEXT NOT NULL,
	up INTEGER NOT NULL DEFAULT 0,
	sent TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX sheets_up ON sheets (up, id);

-- One star for each browser. `who` is a random number that browser made up.
CREATE TABLE stars (
	sheet INTEGER NOT NULL REFERENCES sheets (id) ON DELETE CASCADE,
	who TEXT NOT NULL,
	PRIMARY KEY (sheet, who)
) WITHOUT ROWID;
