//! Search: titles, people, and episodes or movies by name. Forgiving: accents and punctuation don't
//! matter, an anime is found by its other names too, and when nothing is spelled like that, what's
//! nearly spelled like that is.

use super::*;
use crate::library::watch::SEEN;
use crate::metadata::anime_match::normalize;

/// An episode or movie found by search.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FoundFile {
    pub file_id: i64,
    pub title_id: i64,
    pub title_name: String,
    pub role: String,
    pub season_number: Option<i32>,
    pub episode: Option<f64>,
    pub episode_end: Option<f64>,
    pub name: Option<String>,
    pub thumb: Option<String>,
    /// Watched before, ever; and how far in it was stopped.
    pub seen: bool,
    pub stopped_at: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    /// Matching shows and movies (ids of `titles`), names starting with the search first.
    pub titles: Vec<i64>,
    /// `titles` aren't spelled like that, only nearly.
    pub nearly: bool,
    pub people: Vec<people::Someone>,
    pub files: Vec<FoundFile>,
}

/// How many people a search shows at most.
const PEOPLE_SHOWN: usize = 8;

/// How well a name fits what was typed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Fit {
    /// Every word is nearly in it ("narutp").
    Nearly,
    /// Every word is in it somewhere.
    Inside,
    /// It starts like that.
    Start,
}

/// What was typed, taken apart once.
struct Wanted {
    whole: String,
    words: Vec<String>,
    /// Without spaces: "onepiece", "spiderman".
    joined: String,
}

impl Wanted {
    fn new(query: &str) -> Self {
        let whole = normalize(query);
        let words = whole.split(' ').filter(|w| !w.is_empty()).take(6).map(String::from).collect();
        Wanted { joined: whole.replace(' ', ""), whole, words }
    }

    fn fit(&self, name: &str, nearly: bool) -> Option<Fit> {
        let name = normalize(name);
        if self.words.is_empty() || name.is_empty() {
            return None;
        }
        let joined = name.replace(' ', "");
        if name.starts_with(&self.whole) || joined.starts_with(&self.joined) && self.joined.len() >= 4 {
            return Some(Fit::Start);
        }
        if self.words.iter().all(|w| name.contains(w.as_str())) || self.joined.len() >= 4 && joined.contains(&self.joined) {
            return Some(Fit::Inside);
        }
        let parts: Vec<&str> = name.split(' ').collect();
        let close = nearly
            && (self.words.iter().all(|w| parts.iter().any(|p| nearly_starts(p, w)))
                || self.joined.chars().count() >= 6 && nearly_starts(&joined, &self.joined));
        close.then_some(Fit::Nearly)
    }
}

/// Whether a word is, or starts, nearly like what was typed (which may still be half a word): one slip
/// in a short one, two in a longer one, and the first letter right in a short one.
fn nearly_starts(word: &str, typed: &str) -> bool {
    let len = typed.chars().count();
    let slips = match len {
        0..=3 => 0,
        4..=6 => 1,
        _ => 2,
    };
    if slips == 0 {
        return word.starts_with(typed);
    }
    if len < 6 && word.chars().next() != typed.chars().next() {
        return false;
    }
    let letters: Vec<char> = word.chars().collect();
    (len.saturating_sub(slips)..=len + slips)
        .filter(|n| *n <= letters.len())
        .any(|n| strsim::osa_distance(&letters[..n].iter().collect::<String>(), typed) <= slips)
}

/// Titles with every name they go by: the folder's, the matched one, and an anime's others.
fn names(conn: &Connection) -> rusqlite::Result<Vec<(i64, Vec<String>)>> {
    #[derive(Deserialize)]
    struct Other {
        title: crate::metadata::anilist::Title,
        #[serde(default)]
        synonyms: Vec<String>,
    }
    let mut stmt = conn.prepare(
        "SELECT t.id, t.name, m.name, c.json, json_extract(m.extra, '$.originalTitle') FROM titles t
         LEFT JOIN title_meta m ON m.title_id = t.id
         LEFT JOIN provider_cache c ON m.provider = 'anilist' AND c.provider = 'anilist' AND c.id = m.provider_id
         WHERE t.present = 1 ORDER BY t.name",
    )?;
    let rows = stmt.query_map([], |r| {
        let mut names: Vec<String> = vec![r.get(1)?];
        names.extend(r.get::<_, Option<String>>(2)?);
        names.extend(r.get::<_, Option<String>>(4)?);
        if let Some(other) = r.get::<_, Option<String>>(3)?.and_then(|j| serde_json::from_str::<Other>(&j).ok()) {
            names.extend([other.title.english, other.title.romaji].into_iter().flatten());
            names.extend(other.synonyms);
        }
        Ok((r.get(0)?, names))
    })?;
    rows.collect()
}

/// The best fitting first; the nearly fitting ones only when nothing fits.
fn best<T>(all: Vec<(Option<Fit>, T)>) -> (Vec<T>, bool) {
    let nearly = !all.iter().any(|(fit, _)| fit.is_some_and(|f| f > Fit::Nearly));
    let mut found: Vec<(Fit, T)> =
        all.into_iter().filter_map(|(fit, t)| Some((fit?, t))).filter(|(fit, _)| nearly || *fit > Fit::Nearly).collect();
    found.sort_by_key(|(fit, _)| std::cmp::Reverse(*fit));
    let nearly = nearly && !found.is_empty();
    (found.into_iter().map(|(_, t)| t).collect(), nearly)
}

/// Shows and films by name, people by theirs, episodes and movies by their title. Every word typed must
/// appear.
pub fn search(conn: &Connection, images: &Path, query: &str) -> rusqlite::Result<SearchResults> {
    let wanted = Wanted::new(query);
    if wanted.words.is_empty() {
        return Ok(SearchResults { titles: Vec::new(), nearly: false, people: Vec::new(), files: Vec::new() });
    }
    let (titles, nearly) = best(
        names(conn)?
            .into_iter()
            .map(|(id, names)| (names.iter().filter_map(|n| wanted.fit(n, true)).max(), id))
            .collect(),
    );
    let files = files(conn, images, query)?;
    // (Two letters would find half of Hollywood.)
    let people = if wanted.joined.chars().count() < 3 {
        Vec::new()
    } else {
        // Nearly the right name only when nothing else is spelled like that either.
        let guess = (nearly || titles.is_empty()) && files.is_empty();
        let mut all: Vec<_> = people::everyone(conn, images)?.into_iter().map(|p| (person_fit(&wanted, &p.name, guess), p)).collect();
        all.sort_by_key(|(_, p)| std::cmp::Reverse(p.roles.len()));
        let mut people = best(all).0;
        people.truncate(PEOPLE_SHOWN);
        people
    };
    // Someone's name spelled right beats titles that only look like it.
    let sure = people.iter().any(|p| person_fit(&wanted, &p.name, false).is_some());
    let titles = if nearly && (sure || !files.is_empty()) { Vec::new() } else { titles };
    Ok(SearchResults { nearly: nearly && !titles.is_empty(), titles, people, files })
}

/// People are found by how their names start ("miya", "hayao m"), not by letters inside them.
fn person_fit(wanted: &Wanted, name: &str, nearly: bool) -> Option<Fit> {
    let fit = wanted.fit(name, nearly)?;
    if fit != Fit::Inside {
        return Some(fit);
    }
    let name = normalize(name);
    let parts: Vec<&str> = name.split(' ').collect();
    wanted.words.iter().all(|w| parts.iter().any(|p| p.starts_with(w.as_str()))).then_some(fit)
}

fn files(conn: &Connection, images: &Path, query: &str) -> rusqlite::Result<Vec<FoundFile>> {
    let words: Vec<String> =
        query.split_whitespace().take(6).map(|w| format!("%{}%", w.replace(['%', '_'], ""))).collect();
    if words.is_empty() {
        return Ok(Vec::new());
    }
    let all = |column: &str| -> String {
        (1..=words.len()).map(|i| format!("{column} LIKE ?{i}")).collect::<Vec<_>>().join(" AND ")
    };
    let sql = format!(
        "SELECT f.id, f.title_id, t.name, f.role, s.number, f.episode, f.episode_end, COALESCE(f.name, fm.name), fm.thumb,
                {SEEN}, COALESCE((SELECT w.position FROM watch w WHERE w.file_id = f.id), 0)
         FROM files f JOIN titles t ON t.id = f.title_id
         LEFT JOIN seasons s ON s.id = f.season_id LEFT JOIN file_meta fm ON fm.file_id = f.id
         WHERE f.present = 1 AND t.present = 1 AND f.role IN ('episode', 'movie') AND ({})
         ORDER BY t.name, f.sort LIMIT 60",
        all("(COALESCE(fm.name, '') || ' ' || COALESCE(f.name, ''))"),
    );
    let mut stmt = conn.prepare(&sql)?;
    let files = stmt
        .query_map(rusqlite::params_from_iter(words.iter()), |r| {
            Ok(FoundFile {
                file_id: r.get(0)?,
                title_id: r.get(1)?,
                title_name: r.get(2)?,
                role: r.get(3)?,
                season_number: r.get(4)?,
                episode: r.get(5)?,
                episode_end: r.get(6)?,
                name: r.get(7)?,
                thumb: image_path(images, r.get(8)?),
                seen: r.get(9)?,
                stopped_at: r.get(10)?,
            })
        })?
        .collect();
    files
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fit(query: &str, name: &str) -> Option<Fit> {
        Wanted::new(query).fit(name, true)
    }

    #[test]
    fn accents_and_punctuation_dont_matter() {
        assert_eq!(fit("pokemon", "Pokémon"), Some(Fit::Start));
        assert_eq!(fit("spiderman", "Spider-Man: Homecoming"), Some(Fit::Start));
        assert_eq!(fit("onepiece", "One Piece"), Some(Fit::Start));
        assert_eq!(fit("moving castle", "Howl's Moving Castle"), Some(Fit::Inside));
    }

    #[test]
    fn slips_are_forgiven() {
        for (typed, name) in [
            ("narutp", "Naruto"),
            ("atack on titen", "Attack on Titan"),
            ("hunter x huntre", "HUNTER×HUNTER"),
            ("ponyoo", "Ponyo"),
            ("fulmetal", "Fullmetal Alchemist"),
            ("totorro", "My Neighbor Totoro"),
        ] {
            assert_eq!(fit(typed, name), Some(Fit::Nearly), "{typed} should find {name}");
        }
    }

    #[test]
    fn but_not_everything_is_nearly_everything() {
        for (typed, name) in [("cars", "Mars Attacks"), ("one", "Ono"), ("naruto", "Bakuman"), ("up", "Us"), ("frozen", "Fringe")] {
            assert_eq!(fit(typed, name), None, "{typed} shouldn't find {name}");
        }
    }

    #[test]
    fn people_by_how_their_names_start() {
        let miya = Wanted::new("miya");
        assert_eq!(person_fit(&miya, "Hayao Miyazaki", false), Some(Fit::Inside));
        assert_eq!(person_fit(&Wanted::new("aki"), "Hayao Miyazaki", false), None);
        assert_eq!(person_fit(&Wanted::new("miyasaki"), "Hayao Miyazaki", true), Some(Fit::Nearly));
    }

    #[test]
    fn what_fits_comes_before_what_nearly_fits() {
        assert_eq!(best(vec![(Some(Fit::Nearly), 1), (Some(Fit::Inside), 2), (None, 3), (Some(Fit::Start), 4)]), (vec![4, 2], false));
        assert_eq!(best(vec![(Some(Fit::Nearly), 1), (None, 3)]), (vec![1], true));
        assert_eq!(best::<i32>(vec![(None, 3)]), (vec![], false));
    }

    /// With `SEARCH_DB` set to a copy of a real library: how long a search takes, and what a few find
    /// (`SEARCH_FOR`, separated by commas). With `TITLES_TO`, the titles are written there as the
    /// interface gets them.
    #[test]
    #[ignore]
    fn search_in_a_real_library() {
        let conn = crate::library::db::open(Path::new(&std::env::var("SEARCH_DB").unwrap())).unwrap();
        let images = Path::new("");
        let name = |id: i64| conn.query_row("SELECT name FROM titles WHERE id = ?1", [id], |r| r.get::<_, String>(0)).unwrap();
        for query in std::env::var("SEARCH_FOR").unwrap_or_default().split(',') {
            let start = std::time::Instant::now();
            let found = search(&conn, images, query).unwrap();
            println!(
                "{query} ({:?}): {}{:?}, people {:?}, {} episodes",
                start.elapsed(),
                if found.nearly { "nearly " } else { "" },
                found.titles.iter().take(6).map(|t| name(*t)).collect::<Vec<_>>(),
                found.people.iter().map(|p| format!("{} {}", p.name, p.roles.len())).collect::<Vec<_>>(),
                found.files.len(),
            );
        }
        if let Ok(to) = std::env::var("TITLES_TO") {
            std::fs::write(to, serde_json::to_string(&crate::library::db::titles(&conn, images).unwrap()).unwrap()).unwrap();
        }
    }
}
