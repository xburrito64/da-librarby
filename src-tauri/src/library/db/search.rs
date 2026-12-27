//! Search: titles, and episodes or movies by name.

use super::*;
use crate::library::watch::SEEN;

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
    pub files: Vec<FoundFile>,
}

/// Shows by their name (or the name AniList/TMDB knows them by), episodes and movies by
/// their title. Every word typed must appear.
pub fn search(conn: &Connection, images: &Path, query: &str) -> rusqlite::Result<SearchResults> {
    let words: Vec<String> =
        query.split_whitespace().take(6).map(|w| format!("%{}%", w.replace(['%', '_'], ""))).collect();
    if words.is_empty() {
        return Ok(SearchResults { titles: Vec::new(), files: Vec::new() });
    }
    let all = |column: &str| -> String {
        (1..=words.len()).map(|i| format!("{column} LIKE ?{i}")).collect::<Vec<_>>().join(" AND ")
    };
    let prefix = format!("{}%", query.trim().replace(['%', '_'], ""));

    let sql = format!(
        "SELECT t.id FROM titles t LEFT JOIN title_meta m ON m.title_id = t.id
         WHERE t.present = 1 AND (({}) OR ({}))
         ORDER BY t.name LIKE ?{} DESC, t.name",
        all("t.name"),
        all("COALESCE(m.name, '')"),
        words.len() + 1,
    );
    let mut stmt = conn.prepare(&sql)?;
    let titles = stmt
        .query_map(rusqlite::params_from_iter(words.iter().chain(std::iter::once(&prefix))), |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;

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
        .collect::<rusqlite::Result<_>>()?;
    Ok(SearchResults { titles, files })
}
