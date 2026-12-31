//! History follows a show: when files were moved, renamed or replaced, what belongs to them (watch
//! history, ratings, My List, hand-made matches...) goes from the old rows to the new ones.
//!
//! - **Certain** (`carry_over`, after every scan): the old file is gone and a present one is the same
//!   file (same size, and the same date or name), or took its place (same show, season and episode).
//! - **Not certain** (`history_offers`): a show with the same name and history of its own, on a drive that
//!   isn't connected or with other files. The owner is asked once.

use super::*;

/// What moves and the questions already answered (version 18).
pub const SCHEMA_V18: &str = "
ALTER TABLE libraries ADD COLUMN removed_at INTEGER;
ALTER TABLE libraries ADD COLUMN volume TEXT;
ALTER TABLE libraries ADD COLUMN first_scan INTEGER;
UPDATE libraries SET first_scan = (SELECT MIN(added_at) FROM files f WHERE f.library_id = libraries.id);
CREATE INDEX IF NOT EXISTS files_size ON files (size);
CREATE TABLE IF NOT EXISTS move_answers (
    old_title INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    new_title INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    PRIMARY KEY (old_title, new_title)
);
";

/// Smaller files can be the same size by chance.
const MIN_SAME_SIZE: i64 = 1_000_000;

/// A show or movie found again somewhere else, its history with it.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Moved {
    pub title_id: i64,
    pub name: String,
    pub from: String,
    pub to: String,
    /// It had history, a rating or a place on My List (worth telling about).
    pub history: bool,
}

/// A show that may be one watched before, somewhere else.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HistoryOffer {
    pub old_title: i64,
    pub new_title: i64,
    pub name: String,
    pub from: String,
    /// Its drive isn't connected (false: the old files are gone).
    pub away: bool,
    pub watched: i64,
    pub started: i64,
}

type TitlePair = (i64, i64);

/// Matches files that are gone with the ones they became, and moves what belongs to them. `renamed`:
/// titles whose files the scan already gave to another title, with how many.
pub fn carry_over(conn: &Connection, renamed: &HashMap<TitlePair, i64>) -> rusqlite::Result<Vec<Moved>> {
    let mut pairs = renamed.clone();
    for (old, new) in same_files(conn)? {
        let titles: TitlePair = conn.query_row(
            "SELECT o.title_id, n.title_id FROM files o, files n WHERE o.id = ?1 AND n.id = ?2",
            [old, new],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        merge_file(conn, old, new, true)?;
        if titles.0 != titles.1 {
            *pairs.entry(titles).or_default() += 1;
        }
    }

    // Each title whose files all went: to the title most of them became.
    let mut best: HashMap<i64, (i64, i64)> = HashMap::new();
    let mut counts: HashMap<i64, i64> = HashMap::new();
    for (&(old, new), &n) in &pairs {
        *counts.entry(old).or_default() += n;
        let entry = best.entry(old).or_insert((new, n));
        if n > entry.1 || (n == entry.1 && new < entry.0) {
            *entry = (new, n);
        }
    }
    let mut moved = Vec::new();
    let mut order: Vec<_> = best.into_iter().collect();
    order.sort_unstable();
    for (old, (new, _)) in order {
        let (present, left): (i64, i64) = conn.query_row(
            "SELECT COALESCE(SUM(present), 0), COUNT(*) FROM files WHERE title_id = ?1",
            [old],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let is_there: bool = conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM titles WHERE id = ?1) AND EXISTS (SELECT 1 FROM titles WHERE id = ?2)",
            [old, new],
            |r| r.get(0),
        )?;
        // Still there in part (one movie moved out of a show's folder), or mostly something else.
        if !is_there || present > 0 || counts[&old] < left {
            continue;
        }
        let (name, from): (String, String) =
            conn.query_row("SELECT name, folder FROM titles WHERE id = ?1", [old], |r| Ok((r.get(0)?, r.get(1)?)))?;
        let history = has_history(conn, old)?;
        merge_title(conn, old, new, true)?;
        let to: String = conn.query_row("SELECT folder FROM titles WHERE id = ?1", [new], |r| r.get(0))?;
        let history = history || has_history(conn, new)?;
        moved.push(Moved { title_id: new, name, from, to, history });
    }

    for (old, new) in replaced_files(conn)? {
        merge_file(conn, old, new, true)?;
    }
    Ok(moved)
}

/// Files that are gone, each with the present file it is now: same size, and the same date (or, for
/// one copied by a program that doesn't keep dates, the same name).
fn same_files(conn: &Connection) -> rusqlite::Result<Vec<(i64, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT o.id, n.id, o.mtime, n.mtime, o.path, n.path, o.role = n.role AND o.episode IS n.episode, o.title_id = n.title_id
         FROM files o JOIN files n ON n.size = o.size AND n.present = 1
         WHERE o.present = 0 AND o.size >= ?1 ORDER BY o.id, n.id",
    )?;
    let mut best: Vec<(i64, i64, i32)> = Vec::new();
    let mut rows = stmt.query([MIN_SAME_SIZE])?;
    while let Some(r) = rows.next()? {
        let (old, new, old_time, new_time): (i64, i64, i64, i64) = (r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?);
        let (old_path, new_path): (String, String) = (r.get(4)?, r.get(5)?);
        // (Some drives keep dates to two seconds, or an hour off after the clocks change.)
        let apart = (old_time - new_time).abs();
        let same_date = apart <= 2 || (apart - 3600).abs() <= 2;
        let same_name = file_name(&old_path).eq_ignore_ascii_case(file_name(&new_path));
        if !same_date && !same_name {
            continue;
        }
        let score = 4 * same_date as i32 + 4 * same_name as i32 + 2 * r.get::<_, bool>(6)? as i32 + r.get::<_, bool>(7)? as i32;
        match best.last_mut() {
            Some(b) if b.0 == old => {
                if score > b.2 {
                    *b = (old, new, score);
                }
            }
            _ => best.push((old, new, score)),
        }
    }
    Ok(best.into_iter().map(|(old, new, _)| (old, new)).collect())
}

/// Episodes and movies replaced by another version (a sharper one, say): gone, with history, and one
/// present file without any in the same place of the same show.
fn replaced_files(conn: &Connection) -> rusqlite::Result<Vec<(i64, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT o.id, MIN(n.id) FROM files o JOIN titles t ON t.id = o.title_id
         JOIN files n ON n.title_id = o.title_id AND n.present = 1 AND n.role = o.role AND n.season_id IS o.season_id
              AND n.episode IS o.episode AND n.episode_end IS o.episode_end
         WHERE o.present = 0 AND (o.role = 'episode' AND o.episode IS NOT NULL OR o.role = 'movie' AND t.is_movie = 1)
           AND (EXISTS (SELECT 1 FROM watch w WHERE w.file_id = o.id AND (w.watched = 1 OR w.position > 0))
                OR EXISTS (SELECT 1 FROM viewings v WHERE v.file_id = o.id)
                OR EXISTS (SELECT 1 FROM ratings r WHERE r.kind = 'file' AND r.item_id = o.id))
           AND NOT EXISTS (SELECT 1 FROM watch w WHERE w.file_id = n.id AND (w.watched = 1 OR w.position > 0))
         GROUP BY o.id HAVING COUNT(*) = 1",
    )?;
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect();
    rows
}

fn file_name(path: &str) -> &str {
    path.rsplit(['\\', '/']).next().unwrap_or(path)
}

/// Copies a row to another key, all other columns as they are. A row already there is kept, unless
/// `replace`.
fn copy_row(conn: &Connection, table: &str, key: &str, old: i64, new: i64, filter: &str, replace: bool) -> rusqlite::Result<usize> {
    let mut stmt = conn.prepare(&format!("SELECT name FROM pragma_table_info('{table}') WHERE name <> '{key}'"))?;
    let columns = stmt.query_map([], |r| r.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?.join(", ");
    let or = if replace { "REPLACE" } else { "IGNORE" };
    conn.execute(
        &format!("INSERT OR {or} INTO {table} ({key}, {columns}) SELECT ?2, {columns} FROM {table} WHERE {key} = ?1 {filter}"),
        [old, new],
    )
}

/// Your rating (the later one, if both have one) and "don't ask" of a file, season or title.
fn merge_rating(conn: &Connection, kind: &str, old: i64, new: i64) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO ratings (kind, item_id, score, rated_at) SELECT kind, ?3, score, rated_at FROM ratings WHERE kind = ?1 AND item_id = ?2
         ON CONFLICT (kind, item_id) DO UPDATE SET score = excluded.score, rated_at = excluded.rated_at
         WHERE excluded.rated_at > ratings.rated_at",
        params![kind, old, new],
    )?;
    conn.execute(
        "INSERT OR IGNORE INTO rating_dismissed (kind, item_id) SELECT kind, ?3 FROM rating_dismissed WHERE kind = ?1 AND item_id = ?2",
        params![kind, old, new],
    )?;
    conn.execute("DELETE FROM ratings WHERE kind = ?1 AND item_id = ?2", params![kind, old])?;
    conn.execute("DELETE FROM rating_dismissed WHERE kind = ?1 AND item_id = ?2", params![kind, old])?;
    Ok(())
}

/// Gives everything known about one file to another. `gone`: the old file doesn't exist any more, so
/// its row goes too (otherwise it stays, without history). One that was watched counts as watched, not as
/// stopped where the new file was opened for a moment.
pub(super) fn merge_file(conn: &Connection, old: i64, new: i64, gone: bool) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO watch (file_id, position, duration, watched, updated_at)
         SELECT ?2, position, duration, watched, updated_at FROM watch WHERE file_id = ?1
         ON CONFLICT (file_id) DO UPDATE SET
             position = CASE WHEN excluded.updated_at > watch.updated_at OR (excluded.watched = 1 AND watch.watched = 0) THEN excluded.position ELSE watch.position END,
             duration = CASE WHEN watch.duration <= 0 OR (excluded.updated_at > watch.updated_at AND excluded.duration > 0)
                             THEN excluded.duration ELSE watch.duration END,
             watched = watch.watched OR excluded.watched,
             updated_at = MAX(watch.updated_at, excluded.updated_at)",
        [old, new],
    )?;
    copy_row(conn, "viewings", "file_id", old, new, "", false)?;
    conn.execute(
        "INSERT INTO watch_log (file_id, hour, seconds) SELECT ?2, hour, seconds FROM watch_log WHERE file_id = ?1
         ON CONFLICT (file_id, hour) DO UPDATE SET seconds = watch_log.seconds + excluded.seconds",
        [old, new],
    )?;
    copy_row(conn, "marks", "file_id", old, new, "", false)?;
    copy_row(conn, "tv_log", "file_id", old, new, "", false)?;
    merge_rating(conn, "file", old, new)?;
    // Its subtitle timing, and a subtitle file given to it.
    conn.execute(
        "INSERT OR IGNORE INTO settings (key, value) SELECT 'ui.file.' || ?2, value FROM settings WHERE key = 'ui.file.' || ?1",
        [old, new],
    )?;
    conn.execute("DELETE FROM settings WHERE key = 'ui.file.' || ?1", [old])?;
    copy_row(conn, "filler", "file_id", old, new, "AND hand IS NOT NULL", true)?;
    // What was looked up for it still fits while it's the same episode of the same kind of show;
    // what was picked by hand always does.
    let same_place: bool = conn.query_row(
        "SELECT o.role = n.role AND o.episode IS n.episode AND COALESCE(ot.kind, '') = COALESCE(nt.kind, '')
         FROM files o JOIN titles ot ON ot.id = o.title_id, files n JOIN titles nt ON nt.id = n.title_id WHERE o.id = ?1 AND n.id = ?2",
        [old, new],
        |r| r.get(0),
    )?;
    if same_place {
        copy_row(conn, "file_meta", "file_id", old, new, "", false)?;
    }
    let hand_made: bool = conn.query_row(
        "SELECT NOT EXISTS (SELECT 1 FROM file_meta WHERE file_id = ?1 AND locked = 1)",
        [new],
        |r| r.get(0),
    )?;
    if hand_made {
        copy_row(conn, "file_meta", "file_id", old, new, "AND locked = 1", true)?;
    }
    conn.execute(
        "UPDATE files SET added_at = MIN(added_at, (SELECT added_at FROM files WHERE id = ?1)) WHERE id = ?2",
        [old, new],
    )?;
    if gone {
        conn.execute(
            "UPDATE OR IGNORE promoted_specials SET path = (SELECT path FROM files WHERE id = ?2)
             WHERE path = (SELECT path FROM files WHERE id = ?1)",
            [old, new],
        )?;
        conn.execute("DELETE FROM files WHERE id = ?1", [old])?;
    } else {
        for table in ["watch", "viewings", "watch_log", "marks", "tv_log"] {
            conn.execute(&format!("DELETE FROM {table} WHERE file_id = ?1"), [old])?;
        }
    }
    Ok(())
}

/// What's kept for one show each, by its id: its sound and subtitles, its spoiler veil, whether it was
/// looked back at, whether it's hidden, which of its episodes may be on TV.
const TITLE_SETTINGS: [&str; 5] = ["ui.tracks.", "ui.veil.", "ui.lookedBack.", "ui.hide.", crate::library::tv::SHOW_SETTING];

/// Gives what belongs to a whole show (or movie) to another: My List, ratings, the match, the picture
/// picked, its sound and subtitle choice, and the same for its seasons.
fn merge_title(conn: &Connection, old: i64, new: i64, gone: bool) -> rusqlite::Result<()> {
    merge_rating(conn, "title", old, new)?;
    for table in ["my_list", "banner_choice", "continue_hidden", "filler_choice", "rounds", "tv_channel_shows"] {
        copy_row(conn, table, "title_id", old, new, "", false)?;
        if !gone {
            conn.execute(&format!("DELETE FROM {table} WHERE title_id = ?1"), [old])?;
        }
    }
    for setting in TITLE_SETTINGS {
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) SELECT ?3 || ?2, value FROM settings WHERE key = ?3 || ?1",
            params![old, new, setting],
        )?;
    }
    conn.execute(
        "UPDATE titles SET added_at = MIN(added_at, (SELECT added_at FROM titles WHERE id = ?1)) WHERE id = ?2",
        [old, new],
    )?;

    let same_kind: bool = conn.query_row(
        "SELECT COALESCE(o.kind, '') = COALESCE(n.kind, '') AND o.is_movie = n.is_movie FROM titles o, titles n WHERE o.id = ?1 AND n.id = ?2",
        [old, new],
        |r| r.get(0),
    )?;
    let locked = |id: i64| -> rusqlite::Result<bool> {
        conn.query_row("SELECT EXISTS (SELECT 1 FROM title_meta WHERE title_id = ?1 AND locked = 1)", [id], |r| r.get(0))
    };
    if same_kind {
        if locked(old)? && !locked(new)? {
            // Matched by hand: the new one's own (automatic) match goes, with what hung on it.
            let fresh: bool =
                conn.query_row("SELECT NOT EXISTS (SELECT 1 FROM title_meta WHERE title_id = ?1)", [new], |r| r.get(0))?;
            let same_match: bool = conn.query_row(
                "SELECT (SELECT provider || ':' || COALESCE(provider_id, '') FROM title_meta WHERE title_id = ?1)
                      IS (SELECT provider || ':' || COALESCE(provider_id, '') FROM title_meta WHERE title_id = ?2)",
                [old, new],
                |r| r.get(0),
            )?;
            copy_row(conn, "title_meta", "title_id", old, new, "", true)?;
            if !fresh && !same_match {
                conn.execute(
                    "DELETE FROM season_meta WHERE locked = 0 AND season_id IN (SELECT id FROM seasons WHERE title_id = ?1)",
                    [new],
                )?;
                conn.execute("DELETE FROM file_meta WHERE locked = 0 AND file_id IN (SELECT id FROM files WHERE title_id = ?1)", [new])?;
            }
        } else {
            copy_row(conn, "title_meta", "title_id", old, new, "", false)?;
        }
    }

    // Seasons, by their number (or their folder's name).
    let mut stmt = conn.prepare(
        "SELECT o.id, MIN(n.id) FROM seasons o JOIN seasons n ON n.title_id = ?2 AND n.present = 1
             AND (n.key = o.key OR n.number IS NOT NULL AND n.number = o.number)
         WHERE o.title_id = ?1 GROUP BY o.id HAVING COUNT(*) = 1 OR SUM(n.key = o.key) = 1",
    )?;
    let seasons: Vec<(i64, i64)> = stmt.query_map([old, new], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
    for &(o, n) in &seasons {
        merge_rating(conn, "season", o, n)?;
        if same_kind {
            copy_row(conn, "season_meta", "season_id", o, n, "", false)?;
            copy_row(conn, "season_meta", "season_id", o, n, "AND locked = 1", true)?;
        }
    }

    if gone {
        // Files that didn't come along (an episode deleted on the way) keep their history, with the
        // show as it is now.
        let library: i64 = conn.query_row("SELECT library_id FROM titles WHERE id = ?1", [new], |r| r.get(0))?;
        for (o, n) in &seasons {
            conn.execute(
                "UPDATE files SET title_id = ?3, season_id = ?2, library_id = ?4 WHERE season_id = ?1",
                params![o, n, new, library],
            )?;
        }
        conn.execute(
            "UPDATE files SET title_id = ?2, season_id = NULL, library_id = ?3 WHERE title_id = ?1",
            params![old, new, library],
        )?;
        for setting in TITLE_SETTINGS {
            conn.execute("DELETE FROM settings WHERE key = ?2 || ?1", params![old, setting])?;
        }
        conn.execute("DELETE FROM titles WHERE id = ?1", [old])?;
    }
    Ok(())
}

/// Anything of a title that would be missed: something watched or started, a rating, My List.
fn has_history(conn: &Connection, title_id: i64) -> rusqlite::Result<bool> {
    conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM my_list WHERE title_id = ?1)
             OR EXISTS (SELECT 1 FROM ratings WHERE kind = 'title' AND item_id = ?1)
             OR EXISTS (SELECT 1 FROM watch w JOIN files f ON f.id = w.file_id
                        WHERE f.title_id = ?1 AND (w.watched = 1 OR w.position >= ?2))",
        params![title_id, crate::library::watch::MIN_RESUME_SECONDS],
        |r| r.get(0),
    )
}

/// Shows that may be ones watched before: the same name, more watched there than here, where
/// the drive isn't connected or the files are gone.
pub fn history_offers(conn: &Connection) -> rusqlite::Result<Vec<HistoryOffer>> {
    let mut stmt = conn.prepare(
        "WITH seen AS (
             SELECT f.title_id AS id, SUM(w.watched = 1) AS watched, SUM(w.watched = 0 AND w.position >= ?1) AS started, MAX(w.updated_at) AS at
             FROM watch w JOIN files f ON f.id = w.file_id WHERE w.watched = 1 OR w.position >= ?1 GROUP BY f.title_id)
         SELECT o.id, n.id, n.name, o.folder, ol.online = 0 AND o.present = 1 AND ol.removed_at IS NULL, s.watched, s.started
         FROM seen s JOIN titles o ON o.id = s.id JOIN libraries ol ON ol.id = o.library_id
         JOIN titles n ON n.id <> o.id AND n.present = 1 AND n.is_movie = o.is_movie AND LOWER(n.name) = LOWER(o.name)
              AND (n.year IS NULL OR o.year IS NULL OR n.year = o.year)
         JOIN libraries nl ON nl.id = n.library_id AND nl.online = 1
         WHERE (o.present = 0 OR ol.online = 0)
           AND NOT EXISTS (SELECT 1 FROM seen WHERE seen.id = n.id AND seen.watched > 0 AND seen.watched >= s.watched)
           AND NOT EXISTS (SELECT 1 FROM move_answers a WHERE a.old_title = o.id AND a.new_title = n.id)
         ORDER BY n.id, s.at DESC",
    )?;
    let rows = stmt.query_map([crate::library::watch::MIN_RESUME_SECONDS], |r| {
        Ok(HistoryOffer {
            old_title: r.get(0)?,
            new_title: r.get(1)?,
            name: r.get(2)?,
            from: r.get(3)?,
            away: r.get(4)?,
            watched: r.get(5)?,
            started: r.get(6)?,
        })
    })?;
    // One question per show: the history that's latest.
    let mut asked = HashSet::new();
    let mut offers = rows.collect::<rusqlite::Result<Vec<_>>>()?;
    offers.retain(|o| asked.insert(o.new_title));
    Ok(offers)
}

/// The answer to an offer: `yes` brings the history over (by season and episode), "no" is remembered.
pub fn answer_offer(conn: &mut Connection, old: i64, new: i64, yes: bool) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    if yes {
        let gone: bool = tx.query_row("SELECT present = 0 FROM titles WHERE id = ?1", [old], |r| r.get(0))?;
        let mut pairs: Vec<(i64, i64)> = {
            let mut stmt = tx.prepare(
                "SELECT o.id, MIN(n.id) FROM files o LEFT JOIN seasons os ON os.id = o.season_id
                 JOIN files n ON n.title_id = ?2 AND n.present = 1 AND n.role = o.role
                 LEFT JOIN seasons ns ON ns.id = n.season_id
                 WHERE o.title_id = ?1 AND (n.size = o.size AND o.size >= ?3
                     OR o.role = 'movie'
                     OR o.role = 'episode' AND o.episode IS NOT NULL AND n.episode = o.episode
                        AND (ns.number IS NOT NULL AND ns.number = os.number OR ns.key = os.key))
                 GROUP BY o.id ORDER BY o.id",
            )?;
            let rows = stmt.query_map(params![old, new, MIN_SAME_SIZE], |r| Ok((r.get(0)?, r.get(1)?)))?;
            rows.collect::<rusqlite::Result<_>>()?
        };
        pairs.dedup();
        for (o, n) in pairs {
            merge_file(&tx, o, n, gone)?;
        }
        merge_title(&tx, old, new, gone)?;
        if !gone {
            tx.execute("INSERT OR IGNORE INTO move_answers (old_title, new_title) VALUES (?1, ?2), (?2, ?1)", [old, new])?;
        }
    } else {
        tx.execute("INSERT OR IGNORE INTO move_answers (old_title, new_title) VALUES (?1, ?2)", [old, new])?;
    }
    tx.commit()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::scan::scan_library;
    use crate::library::watch;
    use std::fs;
    use std::path::PathBuf;

    struct Shelf {
        root: PathBuf,
        conn: Connection,
    }

    impl Shelf {
        fn new(name: &str) -> Self {
            let root = std::env::temp_dir().join(format!("da-librarby-test-moves-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&root);
            fs::create_dir_all(&root).unwrap();
            Self { conn: open(Path::new(":memory:")).unwrap(), root }
        }

        /// A video of its own size (sparse, so it takes no time or room).
        fn video(&self, path: &str, size: u64) {
            let path = self.root.join(path);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::File::create(path).unwrap().set_len(size).unwrap();
        }

        fn show(&self, folder: &str, name: &str, episodes: u64) {
            for e in 1..=episodes {
                self.video(&format!("{folder}/{name}/{name} S01/{name} - S01E{e:02} - Part {e}.mkv"), 5_000_000 + e);
            }
        }

        fn mv(&self, from: &str, to: &str) {
            let to = self.root.join(to);
            fs::create_dir_all(to.parent().unwrap()).unwrap();
            fs::rename(self.root.join(from), to).unwrap();
        }

        fn add(&self, folder: &str) -> i64 {
            fs::create_dir_all(self.root.join(folder)).unwrap();
            add_library(&self.conn, &self.root.join(folder).to_string_lossy(), LibraryKind::Anime).unwrap()
        }

        fn scan(&mut self, library: i64) -> ScanStats {
            let path = super::super::library(&self.conn, library).unwrap().unwrap().path;
            let titles = scan_library(Path::new(&path), LibraryKind::Anime).unwrap();
            apply_scan(&mut self.conn, library, &titles).unwrap()
        }

        fn number(&self, sql: &str) -> i64 {
            self.conn.query_row(sql, [], |r| r.get(0)).unwrap()
        }

        fn title(&self, name: &str) -> i64 {
            self.conn.query_row("SELECT id FROM titles WHERE name = ?1 AND present = 1", [name], |r| r.get(0)).unwrap()
        }

        fn episode(&self, n: i64) -> i64 {
            self.conn.query_row("SELECT id FROM files WHERE episode = ?1 AND present = 1", [n], |r| r.get(0)).unwrap()
        }

        /// Episode 1 watched, episode 2 stopped part-way; rated, listed, matched and filler marked by hand.
        fn live_in(&self, name: &str) {
            let (one, two, title) = (self.episode(1), self.episode(2), self.title(name));
            watch::save_progress(&self.conn, one, 1300.0, 1400.0, Some(1)).unwrap();
            watch::save_progress(&self.conn, two, 10.0, 1400.0, Some(2)).unwrap();
            self.conn.execute("UPDATE watch SET position = 600 WHERE file_id = ?1", [two]).unwrap();
            self.conn.execute("INSERT INTO watch_log (file_id, hour, seconds) VALUES (?1, 1, 1000)", [one]).unwrap();
            crate::library::rating::set_rating(&self.conn, "title", title, Some(90)).unwrap();
            crate::library::rating::set_rating(&self.conn, "file", one, Some(70)).unwrap();
            let season: i64 = self.conn.query_row("SELECT season_id FROM files WHERE id = ?1", [one], |r| r.get(0)).unwrap();
            crate::library::rating::set_rating(&self.conn, "season", season, Some(80)).unwrap();
            set_listed(&self.conn, title, true).unwrap();
            crate::library::filler::set_by_hand(&self.conn, &[self.episode(3)], Some("filler")).unwrap();
            crate::library::filler::set_choice(&self.conn, title, Some("skip")).unwrap();
            self.conn
                .execute("INSERT INTO title_meta (title_id, provider, provider_id, locked, name, updated_at) VALUES (?1, 'anilist', '42', 1, 'Picked', 0)", [title])
                .unwrap();
            for setting in TITLE_SETTINGS {
                self.conn.execute("INSERT INTO settings (key, value) VALUES (?2 || ?1, 'japanese')", params![title, setting]).unwrap();
            }
            // The second time around, since long ago; episode 3 marked as not watched in it.
            self.conn.execute("INSERT INTO rounds (title_id, started_at) VALUES (?1, 1)", [title]).unwrap();
            self.conn.execute("INSERT INTO marks (file_id, watched, at) VALUES (?1, 0, 1)", [self.episode(3)]).unwrap();
        }

        /// Everything from `live_in` belongs to the show called `name` now, and nothing is left over.
        fn check(&self, name: &str) {
            let title = self.title(name);
            let detail = title_detail(&self.conn, title, Path::new("")).unwrap().unwrap();
            assert_eq!(detail.rating, Some(90));
            assert!(detail.listed_at.is_some());
            assert_eq!(detail.seasons[0].rating, Some(80));
            assert_eq!(detail.files[0].rating, Some(70));
            assert!(detail.files[0].progress.as_ref().unwrap().watched);
            assert_eq!(detail.files[1].progress.as_ref().unwrap().position, 600.0);
            assert!(detail.files[2].filler_by_hand);
            assert_eq!(detail.filler_choice.as_deref(), Some("skip"));
            assert_eq!(detail.up_next.unwrap(), watch::UpNext { file_id: self.episode(2), mode: watch::Why::Resume });
            let meta = detail.meta.unwrap();
            assert!(meta.base.locked && meta.base.name.as_deref() == Some("Picked"));
            for setting in TITLE_SETTINGS {
                assert_eq!(self.number(&format!("SELECT COUNT(*) FROM settings WHERE key LIKE '{setting}%'")), 1);
                assert_eq!(self.number(&format!("SELECT COUNT(*) FROM settings WHERE key = '{setting}{title}'")), 1);
            }
            assert_eq!(detail.round.unwrap().number, 2);
            assert_eq!(self.number("SELECT COUNT(*) FROM rounds"), 1);
            assert_eq!(self.number(&format!("SELECT COUNT(*) FROM marks WHERE file_id = {}", self.episode(3))), 1);
            assert_eq!(self.number("SELECT CAST(SUM(seconds) AS INTEGER) FROM watch_log"), 1010, "watch time is moved, not doubled");
            assert_eq!(self.number("SELECT COUNT(*) FROM viewings"), 2);
            assert_eq!(self.number("SELECT COUNT(*) FROM ratings"), 3);
            assert_eq!(self.number("SELECT COUNT(*) FROM titles"), 1, "the show is there once");
        }
    }

    impl Drop for Shelf {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.root);
        }
    }

    #[test]
    fn a_renamed_show_keeps_everything() {
        let mut s = Shelf::new("rename");
        s.show("anime", "Show", 3);
        let lib = s.add("anime");
        s.scan(lib);
        s.live_in("Show");
        s.mv("anime/Show", "anime/Better Name");
        let stats = s.scan(lib);
        assert_eq!(stats.moved.len(), 1);
        assert!(stats.moved[0].history);
        s.check("Better Name");
        assert!(!s.scan(lib).changed(), "and that's that");
    }

    #[test]
    fn a_show_moved_to_another_folder_keeps_everything_whichever_is_read_first() {
        for new_first in [true, false] {
            let mut s = Shelf::new(if new_first { "move-a" } else { "move-b" });
            s.show("one", "Show", 3);
            let (one, two) = (s.add("one"), s.add("two"));
            s.scan(one);
            s.scan(two);
            s.live_in("Show");
            s.mv("one/Show", "two/Show");
            for lib in if new_first { [two, one] } else { [one, two] } {
                s.scan(lib);
            }
            s.check("Show");
        }
    }

    #[test]
    fn copied_first_then_the_old_one_deleted() {
        let mut s = Shelf::new("copy");
        s.show("one", "Show", 3);
        let (one, two) = (s.add("one"), s.add("two"));
        s.scan(one);
        s.live_in("Show");
        s.show("two", "Show", 3);
        s.scan(two);
        // Both there: each its own, nothing taken away.
        assert_eq!(s.number("SELECT COUNT(*) FROM watch w JOIN files f ON f.id = w.file_id WHERE f.library_id = 1"), 2);
        fs::remove_dir_all(s.root.join("one/Show")).unwrap();
        s.scan(one);
        s.check("Show");
    }

    #[test]
    fn a_folder_set_aside_comes_back_whole() {
        let mut s = Shelf::new("aside");
        s.show("anime", "Show", 3);
        let lib = s.add("anime");
        s.scan(lib);
        s.live_in("Show");
        set_library_aside(&mut s.conn, lib).unwrap();
        assert!(libraries(&s.conn).unwrap().is_empty());
        assert!(titles(&s.conn, Path::new("")).unwrap().is_empty());
        assert!(watch::continue_watching(&s.conn, Path::new("")).unwrap().is_empty());
        let aside = folder_history(&s.conn, true).unwrap();
        assert_eq!((aside[0].titles, aside[0].watched, aside[0].ratings, aside[0].listed), (1, 1, 3, 1));

        assert_eq!(s.add("anime"), lib);
        s.scan(lib);
        s.check("Show");
        assert!(folder_history(&s.conn, true).unwrap().is_empty());

        // Forgotten for good only once it's set aside.
        forget_library(&mut s.conn, lib).unwrap();
        s.check("Show");
        set_library_aside(&mut s.conn, lib).unwrap();
        forget_library(&mut s.conn, lib).unwrap();
        for table in ["watch", "ratings", "titles", "files", "my_list"] {
            assert_eq!(s.number(&format!("SELECT COUNT(*) FROM {table}")), 0, "{table}");
        }
    }

    #[test]
    fn a_folder_set_aside_then_the_one_around_it_added() {
        let mut s = Shelf::new("around");
        s.show("drive/Anime", "Show", 3);
        let lib = s.add("drive/Anime");
        s.scan(lib);
        s.live_in("Show");
        set_library_aside(&mut s.conn, lib).unwrap();
        let drive = s.add("drive");
        s.scan(drive);
        s.check("Show");
    }

    #[test]
    fn a_better_version_of_an_episode_keeps_its_place() {
        let mut s = Shelf::new("replace");
        s.show("anime", "Show", 3);
        let lib = s.add("anime");
        s.scan(lib);
        s.live_in("Show");
        fs::remove_file(s.root.join("anime/Show/Show S01/Show - S01E01 - Part 1.mkv")).unwrap();
        s.video("anime/Show/Show S01/Show - S01E01 - Part 1 [1080p].mkv", 9_000_000);
        s.scan(lib);
        s.check("Show");
    }

    #[test]
    fn a_movie_taken_out_of_a_show_leaves_the_show_alone() {
        let mut s = Shelf::new("movie");
        s.show("anime", "Show", 3);
        s.video("anime/Show/Movies/Show The Movie (2010).mkv", 300_000_000);
        let lib = s.add("anime");
        s.scan(lib);
        let title = s.title("Show");
        set_listed(&s.conn, title, true).unwrap();
        fs::rename(s.root.join("anime/Show/Movies/Show The Movie (2010).mkv"), s.root.join("anime/Something Else (2010).mkv")).unwrap();
        s.scan(lib);
        assert_eq!(s.title("Show"), title);
        assert_eq!(s.number("SELECT title_id FROM my_list"), title);
    }

    #[test]
    fn a_drive_with_a_new_letter() {
        let mut s = Shelf::new("letter");
        s.show("f", "Show", 3);
        let lib = s.add("f");
        s.scan(lib);
        s.live_in("Show");
        s.mv("f", "g");
        let there = s.root.join("g").to_string_lossy().into_owned();
        assert!(move_library(&mut s.conn, lib, &there).unwrap());
        assert_eq!(s.scan(lib).moved, vec![], "nothing looks moved: it's all where it was");
        s.check("Show");

        // Another folder of the library is there already: left alone.
        let other = s.add("h");
        assert!(!move_library(&mut s.conn, other, &there).unwrap());
    }

    #[test]
    fn another_drive_with_the_same_letter_is_told_apart() {
        let mut s = Shelf::new("other");
        s.show("f", "Show", 3);
        let lib = s.add("f");
        assert!(knows_any(&s.conn, lib, &[]).unwrap(), "nothing known yet: anything goes");
        s.scan(lib);
        let ours = scan_library(&s.root.join("f"), LibraryKind::Anime).unwrap();
        s.show("elsewhere", "Holiday", 2);
        let theirs = scan_library(&s.root.join("elsewhere"), LibraryKind::Anime).unwrap();
        assert!(knows_any(&s.conn, lib, &ours).unwrap());
        assert!(!knows_any(&s.conn, lib, &theirs).unwrap());
    }

    #[test]
    fn asked_when_the_old_drive_is_away() {
        for yes in [true, false] {
            let mut s = Shelf::new(if yes { "ask-yes" } else { "ask-no" });
            s.show("usb", "Show", 3);
            let (usb, disk) = (s.add("usb"), s.add("disk"));
            s.scan(usb);
            s.live_in("Show");
            assert!(history_offers(&s.conn).unwrap().is_empty());
            set_online(&s.conn, usb, false).unwrap();
            s.show("disk", "Show", 3);
            s.scan(disk);
            let offers = history_offers(&s.conn).unwrap();
            assert_eq!(offers.len(), 1);
            let offer = &offers[0];
            assert!(offer.away);
            assert_eq!((offer.watched, offer.started), (1, 1));
            answer_offer(&mut s.conn, offer.old_title, offer.new_title, yes).unwrap();
            assert!(history_offers(&s.conn).unwrap().is_empty(), "asked once");
            let here = s.number(&format!("SELECT COUNT(*) FROM watch w JOIN files f ON f.id = w.file_id WHERE f.library_id = {disk}"));
            assert_eq!(here, if yes { 2 } else { 0 });
            assert_eq!(s.number("SELECT COUNT(*) FROM watch"), 2);
            assert_eq!(s.number("SELECT COUNT(*) FROM titles"), 2, "what's on the drive stays known");
            // The drive is back: no question the other way round.
            set_online(&s.conn, usb, true).unwrap();
            s.scan(usb);
            set_online(&s.conn, usb, false).unwrap();
            assert!(history_offers(&s.conn).unwrap().is_empty());
        }
    }

    #[test]
    fn still_asked_after_a_first_episode_here() {
        let mut s = Shelf::new("ask-late");
        s.show("usb", "Show", 3);
        let (usb, disk) = (s.add("usb"), s.add("disk"));
        s.scan(usb);
        let there: Vec<i64> = (1..=2).map(|e| s.episode(e)).collect();
        watch::set_watched(&mut s.conn, &there, true).unwrap();
        set_online(&s.conn, usb, false).unwrap();
        s.show("disk", "Show", 3);
        s.scan(disk);
        let here = |e: i64| s.number(&format!("SELECT id FROM files WHERE library_id = {disk} AND episode = {e}"));
        let (one, two) = (here(1), here(2));
        watch::set_watched(&mut s.conn, &[one], true).unwrap();
        assert_eq!(history_offers(&s.conn).unwrap().len(), 1);
        // Caught up with what was watched there: nothing left to bring over.
        watch::set_watched(&mut s.conn, &[two], true).unwrap();
        assert!(history_offers(&s.conn).unwrap().is_empty());
    }

    #[test]
    fn opened_here_before_the_history_came_along() {
        let mut s = Shelf::new("ask-opened");
        s.show("usb", "Show", 3);
        let (usb, disk) = (s.add("usb"), s.add("disk"));
        s.scan(usb);
        let there: Vec<i64> = (1..=2).map(|e| s.episode(e)).collect();
        watch::set_watched(&mut s.conn, &there, true).unwrap();
        set_online(&s.conn, usb, false).unwrap();
        s.show("disk", "Show", 3);
        s.scan(disk);
        let here: Vec<i64> = (1..=3)
            .map(|e| s.number(&format!("SELECT id FROM files WHERE library_id = {disk} AND episode = {e}")))
            .collect();
        s.conn
            .execute("INSERT INTO watch (file_id, position, duration, watched, updated_at) VALUES (?1, 200, 1400, 0, 9999999999)", [here[0]])
            .unwrap();
        let offer = history_offers(&s.conn).unwrap().remove(0);
        answer_offer(&mut s.conn, offer.old_title, offer.new_title, true).unwrap();
        let detail = title_detail(&s.conn, offer.new_title, Path::new("")).unwrap().unwrap();
        assert_eq!(detail.up_next.unwrap(), watch::UpNext { file_id: here[2], mode: watch::Why::Next });
    }

    /// Run with: MOVES_DB=<copy of library.db> cargo test moves_in_a_real_library -- --ignored --nocapture
    /// (Upgrades the copy and follows what moved in it; nothing that counts may change.)
    #[test]
    #[ignore]
    fn moves_in_a_real_library() {
        let path = std::env::var("MOVES_DB").unwrap();
        let totals = |conn: &Connection| -> Vec<(String, f64)> {
            [
                ("watched", "SELECT CAST(COUNT(*) AS REAL) FROM watch WHERE watched = 1"),
                ("seconds", "SELECT CAST(ROUND(SUM(seconds)) AS REAL) FROM watch_log"),
                ("viewings", "SELECT CAST(COUNT(*) AS REAL) FROM viewings"),
                ("ratings", "SELECT CAST(COUNT(*) AS REAL) FROM ratings"),
                ("listed", "SELECT CAST(COUNT(*) AS REAL) FROM my_list"),
                ("present files", "SELECT CAST(SUM(present) AS REAL) FROM files"),
                ("present titles", "SELECT CAST(SUM(present) AS REAL) FROM titles"),
                ("locked", "SELECT CAST((SELECT COUNT(*) FROM title_meta WHERE locked = 1) + (SELECT COUNT(*) FROM season_meta WHERE locked = 1) AS REAL)"),
            ]
            .iter()
            .map(|(name, sql)| (name.to_string(), conn.query_row(sql, [], |r| r.get::<_, Option<f64>>(0)).unwrap().unwrap_or(0.0)))
            .collect()
        };
        let mut conn = Connection::open(&path).unwrap();
        let before = totals(&conn);
        let start = std::time::Instant::now();
        upgrade(&conn).unwrap();
        println!("upgrade {:?}", start.elapsed());
        let start = std::time::Instant::now();
        let tx = conn.transaction().unwrap();
        let moved = carry_over(&tx, &HashMap::new()).unwrap();
        tx.commit().unwrap();
        println!("moves {:?}", start.elapsed());
        for m in &moved {
            println!("{} {} -> {} (history: {})", m.name, m.from, m.to, m.history);
        }
        let start = std::time::Instant::now();
        assert!(carry_over(&conn, &HashMap::new()).unwrap().is_empty());
        println!("again {:?}, offers {:?}", start.elapsed(), history_offers(&conn).unwrap());
        println!("{before:?}\n{:?}", totals(&conn));
        assert_eq!(before, totals(&conn));
    }
}
