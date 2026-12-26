//! Filler: episodes an anime made up between the story of its book. Which they are comes from a list kept
//! in the app (`filler.json`, made from SkipTheFiller's open data, CC BY 4.0, https://skipthefiller.com;
//! only the shows that have any, with the episodes' titles for checking), or is marked by hand.
//!
//! A season only gets marks when its episodes' names agree with the list's: numbering differs between
//! releases, and no mark is better than a wrong one.

use std::collections::HashMap;
use std::sync::LazyLock;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::metadata::{anime_match, onepace, store};

/// `kind` is the list's, `hand` the owner's ("filler", "mixed" or "story"). `filler_choice`: what to do
/// with a show's filler, once decided ("skip" or "watch"). `filler_skipped`: the files passed over.
pub const SCHEMA_V18: &str = "
CREATE TABLE IF NOT EXISTS filler (
    file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    kind    TEXT,
    hand    TEXT
);
CREATE TABLE IF NOT EXISTS filler_choice (
    title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    mode     TEXT NOT NULL
);
CREATE VIEW IF NOT EXISTS filler_skipped AS
    SELECT m.file_id FROM filler m JOIN files f ON f.id = m.file_id JOIN filler_choice c ON c.title_id = f.title_id
    WHERE c.mode = 'skip' AND COALESCE(m.hand, m.kind) = 'filler';
";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Filler {
    Filler,
    /// Partly story: counts as story.
    Mixed,
}

impl Filler {
    pub(crate) fn parse(s: &str) -> Option<Self> {
        match s {
            "filler" => Some(Filler::Filler),
            "mixed" => Some(Filler::Mixed),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Filler::Filler => "filler",
            Filler::Mixed => "mixed",
        }
    }
}

#[derive(Deserialize)]
struct ListedShow {
    name: String,
    /// First and last episode of each stretch.
    filler: Vec<(i32, i32)>,
    mixed: Vec<(i32, i32)>,
    /// In order from episode 1 ("" = not known).
    titles: Vec<String>,
}

impl ListedShow {
    fn kind(&self, episode: i32) -> Option<Filler> {
        let among = |ranges: &[(i32, i32)]| ranges.iter().any(|r| (r.0..=r.1).contains(&episode));
        if among(&self.filler) {
            Some(Filler::Filler)
        } else if among(&self.mixed) {
            Some(Filler::Mixed)
        } else {
            None
        }
    }

    fn title(&self, episode: i32) -> Option<&str> {
        self.titles.get(usize::try_from(episode - 1).ok()?).map(String::as_str).filter(|t| !t.is_empty())
    }
}

static LIST: LazyLock<Vec<ListedShow>> =
    LazyLock::new(|| serde_json::from_str(include_str!("filler.json")).expect("the filler list is part of the app"));

/// Two titles of the same episode are rarely worded exactly alike.
const SAME_TITLE: f64 = 0.72;

struct Episode {
    file: i64,
    number: i32,
    last: i32,
    names: Vec<String>,
}

/// How many episodes to add to a season's numbers to get the list's, and how many names agreed.
/// None when they don't agree enough to be sure.
fn line_up(show: &ListedShow, episodes: &[Episode], guess: Option<i32>) -> Option<(i32, usize)> {
    let mut offsets: Vec<i32> = guess.into_iter().chain([0]).collect();
    // Where the names themselves say it belongs.
    let places: HashMap<String, i32> =
        show.titles.iter().enumerate().filter(|(_, t)| !t.is_empty()).map(|(i, t)| (anime_match::normalize(t), i as i32 + 1)).collect();
    let mut votes: HashMap<i32, usize> = HashMap::new();
    for e in episodes {
        if let Some(n) = e.names.iter().find_map(|n| places.get(&anime_match::normalize(n))) {
            *votes.entry(n - e.number).or_default() += 1;
        }
    }
    offsets.extend(votes.into_iter().max_by_key(|&(offset, n)| (n, -offset)).map(|(offset, _)| offset));

    let mut best: Option<(i32, usize, usize)> = None;
    for (i, &offset) in offsets.iter().enumerate() {
        if offsets[..i].contains(&offset) {
            continue;
        }
        let (mut same, mut compared) = (0, 0);
        for e in episodes.iter().filter(|e| !e.names.is_empty()) {
            let Some(title) = show.title(e.number + offset) else { continue };
            compared += 1;
            same += e.names.iter().any(|n| anime_match::similarity(n, title) >= SAME_TITLE) as usize;
        }
        if best.is_none_or(|b| same > b.1) {
            best = Some((offset, same, compared));
        }
    }
    best.filter(|&(_, same, compared)| same >= 3 && same * 2 >= compared).map(|(offset, same, _)| (offset, same))
}

/// Works out which episodes of a show are filler and keeps it (what's marked by hand stays).
pub fn refresh(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    let found = match store::is_anime(conn, title_id)? {
        true => marks(conn, title_id)?,
        false => HashMap::new(),
    };
    conn.execute("UPDATE filler SET kind = NULL WHERE file_id IN (SELECT id FROM files WHERE title_id = ?1)", [title_id])?;
    let mut stmt = conn.prepare_cached(
        "INSERT INTO filler (file_id, kind) VALUES (?1, ?2) ON CONFLICT (file_id) DO UPDATE SET kind = excluded.kind",
    )?;
    for (file, kind) in found {
        stmt.execute(params![file, kind.as_str()])?;
    }
    conn.execute("DELETE FROM filler WHERE kind IS NULL AND hand IS NULL", [])?;
    Ok(())
}

/// The same for the whole library (after a scan, and when the app has a newer list).
pub fn refresh_all(conn: &mut Connection) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let ids: Vec<i64> = {
        let mut stmt = tx.prepare("SELECT id FROM titles WHERE present = 1 AND is_movie = 0 AND kind = 'anime'")?;
        let ids = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids
    };
    for id in ids {
        refresh(&tx, id)?;
    }
    tx.commit()
}

fn marks(conn: &Connection, title_id: i64) -> rusqlite::Result<HashMap<i64, Filler>> {
    let mut out = HashMap::new();
    let Some(input) = store::load_show_input(conn, title_id)? else { return Ok(out) };
    if input.is_movie || onepace::is_one_pace(&input.name) {
        return Ok(out);
    }
    let matched: Option<String> =
        conn.query_row("SELECT name FROM title_meta WHERE title_id = ?1", [title_id], |r| r.get(0)).optional()?.flatten();
    let shows: Vec<&ListedShow> = LIST
        .iter()
        .filter(|s| {
            let plain = s.name.split(" (").next().unwrap_or(&s.name);
            [Some(&input.name), matched.as_ref()].into_iter().flatten().any(|n| anime_match::similarity(n, plain) >= 0.85)
        })
        .collect();
    if shows.is_empty() {
        return Ok(out);
    }

    let mut online: HashMap<i64, String> = HashMap::new();
    let mut stmt = conn.prepare("SELECT fm.file_id, fm.name FROM file_meta fm JOIN files f ON f.id = fm.file_id WHERE f.title_id = ?1 AND fm.name IS NOT NULL")?;
    let mut rows = stmt.query([title_id])?;
    while let Some(r) = rows.next()? {
        online.insert(r.get(0)?, r.get(1)?);
    }
    let across = anime_match::global_numbers(&input.seasons);
    let seasons: Vec<Vec<Episode>> = input
        .seasons
        .iter()
        .filter(|s| s.number != Some(0))
        .map(|s| {
            s.episodes
                .iter()
                .filter_map(|e| {
                    let number = anime_match::whole(e.episode)?;
                    let names = e.name.iter().chain(online.get(&e.file_id)).cloned().collect();
                    Some(Episode { file: e.file_id, number, last: anime_match::whole(e.episode_end).unwrap_or(number), names })
                })
                .collect()
        })
        .collect();

    // The show whose episodes' names agree most ("Dragon Ball" is also how "Dragon Ball Z" starts).
    let lined_up = |show: &ListedShow| -> Vec<Option<(i32, usize)>> {
        seasons.iter().map(|eps| line_up(show, eps, eps.iter().find_map(|e| across.get(&e.file).map(|n| n - e.number)))).collect()
    };
    let best = shows
        .into_iter()
        .map(|s| (s, lined_up(s)))
        .max_by_key(|(_, l)| l.iter().flatten().map(|(_, same)| same).sum::<usize>());
    let Some((show, offsets)) = best else { return Ok(out) };
    for (episodes, offset) in seasons.iter().zip(offsets) {
        let Some((offset, _)) = offset else { continue };
        for e in episodes {
            let kinds: Vec<Option<Filler>> = (e.number..=e.last).map(|n| show.kind(n + offset)).collect();
            if kinds.iter().all(|k| *k == Some(Filler::Filler)) {
                out.insert(e.file, Filler::Filler);
            } else if kinds.iter().any(Option::is_some) {
                out.insert(e.file, Filler::Mixed);
            }
        }
    }
    Ok(out)
}

/// The filler (and half filler) of a show, with whether it was marked by hand.
pub fn of_title(conn: &Connection, title_id: i64) -> rusqlite::Result<HashMap<i64, (Option<Filler>, bool)>> {
    let mut stmt = conn.prepare(
        "SELECT m.file_id, COALESCE(m.hand, m.kind), m.hand IS NOT NULL FROM filler m JOIN files f ON f.id = m.file_id WHERE f.title_id = ?1",
    )?;
    let rows = stmt.query_map([title_id], |r| {
        Ok((r.get(0)?, (r.get::<_, Option<String>>(1)?.as_deref().and_then(Filler::parse), r.get(2)?)))
    })?;
    rows.collect()
}

/// Marks files as "filler" or "story" by hand; None goes back to the list.
pub fn set_by_hand(conn: &Connection, files: &[i64], kind: Option<&str>) -> rusqlite::Result<()> {
    for id in files {
        conn.execute(
            "INSERT INTO filler (file_id, hand) VALUES (?1, ?2) ON CONFLICT (file_id) DO UPDATE SET hand = excluded.hand",
            params![id, kind],
        )?;
    }
    conn.execute("DELETE FROM filler WHERE kind IS NULL AND hand IS NULL", [])?;
    Ok(())
}

/// What was decided about a show's filler: "skip", "watch", or None (asked when it comes up).
pub fn choice(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT mode FROM filler_choice WHERE title_id = ?1", [title_id], |r| r.get(0)).optional()
}

pub fn set_choice(conn: &Connection, title_id: i64, mode: Option<&str>) -> rusqlite::Result<()> {
    match mode {
        Some(mode) => conn.execute("INSERT OR REPLACE INTO filler_choice (title_id, mode) VALUES (?1, ?2)", params![title_id, mode])?,
        None => conn.execute("DELETE FROM filler_choice WHERE title_id = ?1", [title_id])?,
    };
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn listed(name: &str) -> &'static ListedShow {
        LIST.iter().find(|s| s.name == name).unwrap()
    }

    #[test]
    fn the_list_reads() {
        let naruto = listed("Naruto");
        assert_eq!(naruto.titles.len(), 220);
        assert_eq!(naruto.kind(26), Some(Filler::Filler));
        assert_eq!(naruto.kind(142), Some(Filler::Mixed));
        assert_eq!(naruto.kind(1), None);
        assert_eq!((143..=219).filter(|n| naruto.kind(*n) == Some(Filler::Filler)).count(), 77);
    }

    fn episodes(show: &ListedShow, first: i32, count: i32, skip: i32) -> Vec<Episode> {
        (0..count)
            .map(|i| Episode { file: i as i64, number: i + 1, last: i + 1, names: show.title(first + i + skip).map(str::to_string).into_iter().collect() })
            .collect()
    }

    #[test]
    fn seasons_are_placed_by_their_episode_names() {
        let show = listed("Naruto: Shippuden");
        // Season 2 numbered from 1 again, with season 1 missing: the names say where it belongs.
        assert_eq!(line_up(show, &episodes(show, 33, 21, 0), Some(0)).map(|l| l.0), Some(32));
        // Names of another show: no marks.
        assert_eq!(line_up(show, &episodes(listed("Bleach"), 1, 20, 0), Some(0)), None);
        // No names at all: no marks.
        let nameless: Vec<Episode> = (1..=20).map(|n| Episode { file: n as i64, number: n, last: n, names: vec![] }).collect();
        assert_eq!(line_up(show, &nameless, Some(0)), None);
    }

    /// Run with: FILLER_DB=<copy of library.db> cargo test filler_in_a_real_library -- --ignored --nocapture
    #[test]
    #[ignore]
    fn filler_in_a_real_library() {
        let mut conn = crate::library::db::open(std::path::Path::new(&std::env::var("FILLER_DB").unwrap())).unwrap();
        let start = std::time::Instant::now();
        refresh_all(&mut conn).unwrap();
        println!("took {:?}", start.elapsed());
        let mut stmt = conn
            .prepare(
                "SELECT t.name, s.label, COUNT(*), SUM(m.kind = 'filler'), SUM(m.kind = 'mixed'), GROUP_CONCAT(CASE WHEN m.kind = 'filler' THEN CAST(f.episode AS INTEGER) END)
                 FROM titles t JOIN files f ON f.title_id = t.id AND f.present = 1 AND f.role = 'episode' JOIN seasons s ON s.id = f.season_id
                 LEFT JOIN filler m ON m.file_id = f.id
                 WHERE t.id IN (SELECT f.title_id FROM filler m JOIN files f ON f.id = m.file_id) GROUP BY t.id, s.id ORDER BY t.name, s.sort",
            )
            .unwrap();
        let mut rows = stmt.query([]).unwrap();
        while let Some(r) = rows.next().unwrap() {
            println!(
                "{} | {} | {} episodes, {} filler, {} mixed | {}",
                r.get::<_, String>(0).unwrap(), r.get::<_, String>(1).unwrap(), r.get::<_, i64>(2).unwrap(),
                r.get::<_, Option<i64>>(3).unwrap().unwrap_or(0), r.get::<_, Option<i64>>(4).unwrap().unwrap_or(0),
                r.get::<_, Option<String>>(5).unwrap().unwrap_or_default()
            );
        }
    }
}
