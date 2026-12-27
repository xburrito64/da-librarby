//! What TMDB is asked for and what's saved from it: shows, movies, banners, anime episodes and
//! specials.

use super::*;

/// Shows and movies with something not yet looked up, and anime whose episodes have no
/// descriptions/thumbnails yet (once AniList has been asked about them).
pub fn titles_needing_tmdb(conn: &Connection) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare(
        "SELECT t.id FROM titles t JOIN libraries l ON l.id = t.library_id
         WHERE t.present = 1 AND (
           (COALESCE(t.kind, l.kind) IN ('shows', 'movies') AND (
               NOT EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id)
               -- Movies matched before everything for their page was kept.
               OR (t.is_movie = 1 AND EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id
                                              AND m.provider_id IS NOT NULL
                                              AND COALESCE(json_extract(m.extra, '$.v'), 0) < ?1))
               OR EXISTS (SELECT 1 FROM seasons s WHERE s.title_id = t.id AND s.present = 1
                          AND NOT EXISTS (SELECT 1 FROM season_meta sm WHERE sm.season_id = s.id))
               OR EXISTS (SELECT 1 FROM files f WHERE f.title_id = t.id AND f.present = 1
                          AND f.role IN ('episode', 'movie')
                          AND NOT EXISTS (SELECT 1 FROM file_meta fm WHERE fm.file_id = f.id))))
           -- Anime movies: their cast and facts come from TMDB.
           OR (COALESCE(t.kind, l.kind) = 'anime' AND t.is_movie = 1
               AND EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id
                           AND COALESCE(json_extract(m.extra, '$.v'), 0) < ?1))
           -- Anime movies AniList doesn't have: all of them from TMDB.
           OR (COALESCE(t.kind, l.kind) = 'anime' AND t.is_movie = 1
               AND EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id
                           AND m.provider = 'anilist' AND m.provider_id IS NULL AND m.locked = 0))
           OR (COALESCE(t.kind, l.kind) = 'anime'
               AND EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id AND m.fallback = 0)
               AND EXISTS (SELECT 1 FROM files f JOIN file_meta fm ON fm.file_id = f.id
                           WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'episode'
                             AND fm.details_at IS NULL))
           -- Extras added (or renamed) since its extras were last checked for specials.
           OR (NOT t.is_movie AND EXISTS (SELECT 1 FROM title_meta m WHERE m.title_id = t.id)
               AND EXISTS (SELECT 1 FROM files f WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'extra'
                             AND f.extra_movie = 0
                             AND f.added_at > COALESCE((SELECT m.extras_at FROM title_meta m WHERE m.title_id = t.id), 0))))
         ORDER BY t.name",
    )?;
    let ids = stmt.query_map([crate::library::db::MovieExtra::VERSION], |r| r.get(0))?.collect();
    ids
}

pub fn title_kind(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<String>> {
    conn.query_row(
        "SELECT COALESCE(t.kind, l.kind) FROM titles t JOIN libraries l ON l.id = t.library_id WHERE t.id = ?1",
        [title_id],
        |r| r.get(0),
    )
    .optional()
}

/// The saved name, year and TMDB id of a title, and its folder's name.
type LookupRow = (Option<String>, Option<i32>, Option<String>, String);

/// What AniList calls an anime, its year, and the TMDB show already used for its episodes.
pub fn anime_lookup_hints(conn: &Connection, title_id: i64) -> rusqlite::Result<(Vec<String>, Option<i32>, Option<i64>)> {
    let row: Option<LookupRow> = conn
        .query_row(
            "SELECT m.name, m.year, m.tmdb_id, t.name FROM titles t LEFT JOIN title_meta m ON m.title_id = t.id
             WHERE t.id = ?1",
            [title_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()?;
    let Some((meta_name, year, tmdb_id, folder_name)) = row else { return Ok((Vec::new(), None, None)) };
    let mut names: Vec<String> = meta_name.into_iter().collect();
    if !names.contains(&folder_name) {
        names.push(folder_name);
    }
    Ok((names, year, tmdb_id.and_then(|i| i.parse().ok())))
}

/// Artwork saved for a TMDB match: covers by key ("tv-1", "season-2", "movie-3"),
/// the banner, and episode thumbnails by file id.
#[derive(Default)]
pub struct TmdbArt {
    pub covers: HashMap<String, SavedCover>,
    pub banner: Option<String>,
    pub stills: HashMap<i64, String>,
    /// Cast photos by TMDB person id.
    pub people: HashMap<i64, String>,
}

/// How many of a movie's cast are shown on its page.
pub const CAST_SHOWN: usize = 12;

/// Everything about a movie for its page, as kept in `title_meta.extra` ("{v}" alone when there's
/// no movie, so it isn't looked for again).
pub fn movie_extra(m: Option<&Movie>, parts: &[CollectionPart], art: &TmdbArt) -> String {
    use crate::library::db::MovieExtra;
    let Some(m) = m else {
        return serde_json::to_string(&MovieExtra { v: MovieExtra::VERSION, ..Default::default() }).unwrap_or_default();
    };
    let credits = m.credits.clone().unwrap_or_default();
    let crew = |jobs: &[&str], max: usize| -> Vec<String> {
        let mut names: Vec<String> = Vec::new();
        for c in credits.crew.iter().filter(|c| c.job.as_deref().is_some_and(|j| jobs.contains(&j))) {
            if !names.contains(&c.name) && names.len() < max {
                names.push(c.name.clone());
            }
        }
        names
    };
    let extra = MovieExtra {
        v: MovieExtra::VERSION,
        tmdb_id: Some(m.id),
        collection_parts: parts
            .iter()
            .map(|p| crate::library::db::CollectionPart {
                tmdb_id: p.id,
                name: p.title.clone(),
                year: crate::metadata::tmdb::year_of(p.release_date.as_deref()),
            })
            .collect(),
        writers: crew(&["Screenplay", "Writer", "Story", "Novel", "Original Story", "Author"], 4),
        composers: crew(&["Original Music Composer", "Music", "Composer"], 3),
        producers: crew(&["Producer"], 3),
        companies: m.production_companies.iter().take(4).map(|c| c.name.clone()).collect(),
        countries: m.production_countries.iter().map(|c| c.name.clone()).collect(),
        release_date: m.release_date.clone().filter(|d| !d.is_empty()),
        original_title: m.original_title.clone().filter(|t| *t != m.title),
        original_language: m.original_language.clone(),
        certification: m.certification(),
        budget: m.budget.filter(|b| *b > 0),
        revenue: m.revenue.filter(|r| *r > 0),
        vote_count: m.vote_count.filter(|v| *v > 0),
        tagline: m.tagline.clone().filter(|t| !t.trim().is_empty()),
        runtime: m.runtime.filter(|r| *r > 0),
        collection: m.belongs_to_collection.as_ref().map(|c| c.name.clone()),
        collection_id: m.belongs_to_collection.as_ref().map(|c| c.id),
        directors: credits.crew.iter().filter(|c| c.job.as_deref() == Some("Director")).map(|c| c.name.clone()).collect(),
        cast: credits
            .cast
            .iter()
            .take(CAST_SHOWN)
            .map(|c| crate::library::db::Person {
                name: c.name.clone(),
                character: c.character.clone().filter(|ch| !ch.trim().is_empty()),
                photo: art.people.get(&c.id).cloned(),
            })
            .collect(),
    };
    serde_json::to_string(&extra).unwrap_or_default()
}

fn join_names(episodes: &[Episode]) -> Option<String> {
    let names: Vec<&str> = episodes.iter().filter_map(|e| e.name.as_deref()).filter(|n| !n.is_empty()).collect();
    (!names.is_empty()).then(|| names.join(" & "))
}

fn join_overviews(episodes: &[Episode]) -> Option<String> {
    let parts: Vec<&str> =
        episodes.iter().filter_map(|e| e.overview.as_deref()).map(str::trim).filter(|o| !o.is_empty()).collect();
    (!parts.is_empty()).then(|| parts.join("\n\n"))
}

fn score(vote: Option<f64>) -> Option<i32> {
    vote.filter(|v| *v > 0.0).map(|v| (v * 10.0).round() as i32)
}

fn first_name(lists: &[&[Named]]) -> Option<String> {
    lists.iter().find_map(|l| l.first().map(|n| n.name.clone()))
}

fn genre_list(genres: &[Named]) -> String {
    serde_json::to_string(&genres.iter().map(|g| &g.name).collect::<Vec<_>>()).unwrap_or_default()
}

pub fn save_tv_match(conn: &mut Connection, title_id: i64, input: &ShowInput, m: &TvMatch, art: &TmdbArt) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let now = now();
    let show = m.show.as_ref();
    let cover = show.and_then(|s| art.covers.get(&format!("tv-{}", s.id)));
    tx.execute(
        "INSERT OR REPLACE INTO title_meta
           (title_id, provider, provider_id, locked, name, description, year, genres, score, status, studio,
            color, cover, thumb, banner, tmdb_id, updated_at)
         VALUES (?1, 'tmdb', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, NULL, ?11, ?12, ?13, ?2, ?14)",
        params![
            title_id,
            show.map(|s| s.id.to_string()),
            input.locked_root.is_some(),
            show.map(|s| s.name.clone()),
            show.and_then(|s| s.overview.clone()).filter(|o| !o.is_empty()),
            show.and_then(|s| s.year()),
            show.map(|s| genre_list(&s.genres)),
            show.and_then(|s| score(s.vote_average)),
            show.and_then(|s| s.status.clone()),
            show.and_then(|s| first_name(&[&s.networks, &s.production_companies])),
            cover.map(|c| c.cover.clone()),
            cover.map(|c| c.thumb.clone()),
            art.banner,
            now,
        ],
    )?;

    for (season_id, summary) in &m.seasons {
        let c = summary.as_ref().and_then(|s| art.covers.get(&format!("season-{}", s.season_number)));
        tx.execute(
            "INSERT OR REPLACE INTO season_meta
               (season_id, provider_ids, locked, name, description, year, score, cover, thumb, updated_at)
             VALUES (?1, ?2, 0, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                season_id,
                summary.as_ref().map_or("[]".to_string(), |s| format!("[{}]", s.season_number)),
                summary.as_ref().and_then(|s| s.name.clone()),
                summary.as_ref().and_then(|s| s.overview.clone()).filter(|o| !o.is_empty()),
                summary.as_ref().and_then(|s| year_of(s.air_date.as_deref())),
                summary.as_ref().and_then(|s| score(s.vote_average)),
                c.map(|c| c.cover.clone()),
                c.map(|c| c.thumb.clone()),
                now,
            ],
        )?;
    }

    for (file_id, episodes) in &m.episodes {
        tx.execute(
            "INSERT INTO file_meta (file_id, provider_id, provider_episode, name, description, air_date, thumb,
                                    details_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
             ON CONFLICT (file_id) DO UPDATE SET provider_id = ?2, provider_episode = ?3, name = ?4,
                 description = ?5, air_date = ?6, thumb = ?7, details_at = ?8, updated_at = ?8
             WHERE locked = 0",
            params![
                file_id,
                show.filter(|_| !episodes.is_empty()).map(|s| s.id.to_string()),
                episodes.first().map(|e| e.episode_number),
                join_names(episodes),
                join_overviews(episodes),
                episodes.first().and_then(|e| e.air_date.clone()),
                art.stills.get(file_id),
                now,
            ],
        )?;
    }

    for movie in &m.movies {
        save_movie_file(&tx, movie.file_id, movie.movie.as_ref(), movie.locked, art, now)?;
    }
    tx.commit()
}

fn save_movie_file(conn: &Connection, file_id: i64, movie: Option<&Movie>, locked: bool, art: &TmdbArt, now: i64) -> rusqlite::Result<()> {
    let c = movie.and_then(|m| art.covers.get(&format!("movie-{}", m.id)));
    conn.execute(
        "INSERT OR REPLACE INTO file_meta
           (file_id, provider_id, locked, name, description, year, cover, thumb, details_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
        params![
            file_id,
            movie.map(|m| m.id.to_string()),
            locked,
            movie.map(|m| m.title.clone()),
            movie.and_then(|m| m.overview.clone()).filter(|o| !o.is_empty()),
            movie.and_then(|m| m.year()),
            c.map(|c| c.cover.clone()),
            c.map(|c| c.thumb.clone()),
            now,
        ],
    )?;
    Ok(())
}

/// A title that is one movie: the movie's info is both the title's and the file's.
pub fn save_movie_title(
    conn: &mut Connection,
    title_id: i64,
    input: &ShowInput,
    movie: Option<&Movie>,
    parts: &[CollectionPart],
    art: &TmdbArt,
) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let now = now();
    let cover = movie.and_then(|m| art.covers.get(&format!("movie-{}", m.id)));
    tx.execute(
        "INSERT OR REPLACE INTO title_meta
           (title_id, provider, provider_id, locked, name, description, year, genres, score, status, studio,
            color, cover, thumb, banner, updated_at, extra)
         VALUES (?1, 'tmdb', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, NULL, ?11, ?12, ?13, ?14, ?15)",
        params![
            title_id,
            movie.map(|m| m.id.to_string()),
            input.locked_root.is_some(),
            movie.map(|m| m.title.clone()),
            movie.and_then(|m| m.overview.clone()).filter(|o| !o.is_empty()),
            movie.and_then(|m| m.year()),
            movie.map(|m| genre_list(&m.genres)),
            movie.and_then(|m| score(m.vote_average)),
            movie.and_then(|m| m.status.clone()),
            movie.and_then(|m| first_name(&[&m.production_companies])),
            cover.map(|c| c.cover.clone()),
            cover.map(|c| c.thumb.clone()),
            art.banner,
            now,
            movie.map(|m| movie_extra(Some(m), parts, art)),
        ],
    )?;
    for m in &input.movies {
        save_movie_file(&tx, m.file_id, movie, false, art, now)?;
    }
    tx.commit()
}

/// An anime movie matched on AniList gets its cast, facts and big artwork from TMDB (AniList's
/// description and cover stay).
pub fn save_anime_movie(conn: &Connection, title_id: i64, movie: Option<&Movie>, parts: &[CollectionPart], art: &TmdbArt) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE title_meta SET extra = ?2, tmdb_id = ?3, banner_tmdb = COALESCE(?4, banner_tmdb), banners_at = ?5 WHERE title_id = ?1",
        params![title_id, movie_extra(movie, parts, art), movie.map(|m| m.id.to_string()), art.banner, now()],
    )?;
    Ok(())
}

/// Titles whose big TMDB picture hasn't been fetched (full size) yet: shows and movies matched on
/// TMDB, and anime found there too.
pub fn titles_needing_banners(conn: &Connection) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare(
        "SELECT m.title_id FROM title_meta m JOIN titles t ON t.id = m.title_id
         WHERE t.present = 1 AND m.banners_at IS NULL
           AND (m.tmdb_id IS NOT NULL OR (m.provider = 'tmdb' AND m.provider_id IS NOT NULL))",
    )?;
    let ids = stmt.query_map([], |r| r.get(0))?.collect();
    ids
}

/// Shows found on TMDB whose cast hasn't been asked for (or was, for another show).
pub fn shows_needing_people(conn: &Connection) -> rusqlite::Result<Vec<i64>> {
    let mut stmt = conn.prepare(
        "SELECT m.title_id FROM title_meta m JOIN titles t ON t.id = m.title_id
         WHERE t.present = 1 AND t.is_movie = 0
           AND CASE WHEN m.provider = 'tmdb' THEN m.provider_id ELSE m.tmdb_id END IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM title_people p WHERE p.title_id = m.title_id
                           AND p.tmdb_id = CASE WHEN m.provider = 'tmdb' THEN m.provider_id ELSE m.tmdb_id END)
         ORDER BY t.name",
    )?;
    let ids = stmt.query_map([], |r| r.get(0))?.collect();
    ids
}

/// The TMDB show or movie a title's big picture comes from: (is a movie, TMDB id).
pub fn banner_source(conn: &Connection, title_id: i64) -> rusqlite::Result<Option<(bool, i64)>> {
    let row: Option<(bool, Option<String>)> = conn
        .query_row(
            "SELECT t.is_movie, CASE WHEN m.provider = 'tmdb' THEN m.provider_id ELSE m.tmdb_id END
             FROM title_meta m JOIN titles t ON t.id = m.title_id WHERE m.title_id = ?1",
            [title_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    Ok(row.and_then(|(movie, id)| Some((movie, id?.parse().ok()?))))
}

/// Keeps a title's big TMDB picture (None: nothing new, it's just been asked): its banner when
/// it's matched on TMDB, beside AniList's otherwise.
pub fn save_banner(conn: &Connection, title_id: i64, name: Option<&str>) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE title_meta SET
           banner = CASE WHEN provider = 'tmdb' THEN COALESCE(?2, banner) ELSE banner END,
           banner_tmdb = CASE WHEN provider = 'tmdb' THEN banner_tmdb ELSE COALESCE(?2, banner_tmdb) END,
           banners_at = ?3
         WHERE title_id = ?1",
        params![title_id, name, now()],
    )?;
    Ok(())
}

/// Adds TMDB episode descriptions and thumbnails to an anime already matched on AniList.
pub fn save_anime_episodes(
    conn: &mut Connection,
    title_id: i64,
    tmdb_id: Option<i64>,
    episodes: &[(i64, Vec<Episode>)],
    art: &TmdbArt,
) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let now = now();
    tx.execute(
        "UPDATE title_meta SET tmdb_id = ?2, banner_tmdb = COALESCE(?3, banner_tmdb),
           banners_at = CASE WHEN ?3 IS NOT NULL THEN ?4 WHEN tmdb_id IS ?2 THEN banners_at END
         WHERE title_id = ?1",
        params![title_id, tmdb_id.map(|i| i.to_string()), art.banner, now],
    )?;
    for (file_id, eps) in episodes {
        tx.execute(
            "UPDATE file_meta SET name = ?2, description = ?3, air_date = ?4, thumb = ?5, details_at = ?6
             WHERE file_id = ?1",
            params![
                file_id,
                join_names(eps),
                join_overviews(eps),
                eps.first().and_then(|e| e.air_date.clone()),
                art.stills.get(file_id),
                now
            ],
        )?;
    }
    // Episodes TMDB had nothing for still count as looked up.
    tx.execute(
        "UPDATE file_meta SET details_at = ?2
         WHERE details_at IS NULL AND file_id IN (SELECT id FROM files WHERE title_id = ?1 AND role = 'episode')",
        params![title_id, now],
    )?;
    tx.commit()
}

/// Notes that a title's extras were checked for specials just now.
pub fn extras_checked(conn: &Connection, title_id: i64) -> rusqlite::Result<()> {
    conn.execute("UPDATE title_meta SET extras_at = ?2 WHERE title_id = ?1", params![title_id, now()])?;
    Ok(())
}

/// A title's extras that could be specials (not a movie's), with their names and headings.
pub fn extras_of(conn: &Connection, title_id: i64) -> rusqlite::Result<Vec<(i64, String, Option<String>)>> {
    let mut stmt = conn.prepare(
        "SELECT id, name, extra_group FROM files WHERE title_id = ?1 AND present = 1 AND role = 'extra' AND extra_movie = 0 AND name IS NOT NULL",
    )?;
    let rows = stmt.query_map([title_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?.collect();
    rows
}

/// Moves extras into the title's Specials tab (made if it has none), and remembers them, so the next
/// reading of the folders keeps them there (scan::promote_specials does the same to them).
pub fn make_specials(conn: &mut Connection, title_id: i64, found: &[(i64, String)]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    let now = now();
    tx.execute(
        "INSERT INTO seasons (title_id, key, number, label, sort) VALUES (?1, 's0', 0, 'Specials', 0)
         ON CONFLICT (title_id, key) DO UPDATE SET present = 1",
        [title_id],
    )?;
    let season: i64 = tx.query_row("SELECT id FROM seasons WHERE title_id = ?1 AND key = 's0'", [title_id], |r| r.get(0))?;
    for (id, found_as) in found {
        let path: String = tx.query_row("SELECT path FROM files WHERE id = ?1", [id], |r| r.get(0))?;
        let stem = std::path::Path::new(&path).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
        let (episode, end, name) = crate::library::parse::special_from_extra(&stem, Some(found_as));
        tx.execute(
            "UPDATE files SET role = 'episode', season_id = ?2, episode = ?3, episode_end = ?4, name = ?5, extra_group = NULL, extra_movie = 0
             WHERE id = ?1",
            params![id, season, episode, end, name],
        )?;
        // (An empty entry for what's looked up about it, to be filled in.)
        tx.execute("DELETE FROM file_meta WHERE file_id = ?1 AND locked = 0", [id])?;
        tx.execute("INSERT OR IGNORE INTO file_meta (file_id, updated_at) VALUES (?1, ?2)", params![id, now])?;
        tx.execute("INSERT OR REPLACE INTO promoted_specials (path, added_at, name) VALUES (?1, ?2, ?3)", params![path, now, found_as])?;
    }
    tx.commit()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extras_made_specials_stay_specials() {
        let path = std::env::temp_dir().join(format!("dalibrarby-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let mut conn = crate::library::db::open(&path).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'D:/Anime', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'Show', 0, 'Show', 'D:/Anime/Show', 0);
             INSERT INTO files (id, library_id, title_id, path, size, mtime, role, name, sort, added_at)
                 VALUES (1, 1, 1, 'D:/Anime/Show/Extras/Kirameki Youko Box- Pieces of Sweet Stars (CBB).mkv', 1, 0, 'extra', 'Kirameki Youko Box- Pieces of Sweet Stars (CBB)', 0, 0);",
        )
        .unwrap();
        assert_eq!(extras_of(&conn, 1).unwrap().len(), 1);
        // A looked-up title with an extra not checked yet needs looking at again; once checked, not.
        conn.execute("INSERT INTO title_meta (title_id, provider, provider_id, updated_at) VALUES (1, 'anilist', '1', 0)", []).unwrap();
        conn.execute("UPDATE files SET added_at = 5", []).unwrap();
        assert_eq!(titles_needing_tmdb(&conn).unwrap(), [1]);
        extras_checked(&conn, 1).unwrap();
        assert!(titles_needing_tmdb(&conn).unwrap().is_empty());
        make_specials(&mut conn, 1, &[(1, "Kirameki Youko Box- Pieces of Sweet Stars (CBB)".into())]).unwrap();
        let (role, label): (String, String) = conn
            .query_row("SELECT f.role, s.label FROM files f JOIN seasons s ON s.id = f.season_id WHERE f.id = 1", [], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap();
        assert_eq!((role.as_str(), label.as_str()), ("episode", "Specials"));
        assert!(crate::library::db::promoted_specials(&conn).unwrap().contains_key("D:/Anime/Show/Extras/Kirameki Youko Box- Pieces of Sweet Stars (CBB).mkv"));
        assert!(extras_of(&conn, 1).unwrap().is_empty());
        drop(conn);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn matched_on_tmdb_while_anilist_is_down() {
        let path = std::env::temp_dir().join(format!("dalibrarby-fallback-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let conn = crate::library::db::open(&path).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'D:/Anime', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'Show', 0, 'Made in Abyss', 'D:/Anime/Show', 0);
             INSERT INTO seasons (id, title_id, key, number, label, sort) VALUES (10, 1, 's1', 1, 'Season 1', 1);
             INSERT INTO files (id, library_id, title_id, season_id, path, size, mtime, role, episode, sort, added_at)
                 VALUES (100, 1, 1, 10, 'e1', 0, 0, 'episode', 1, 1, 0);
             INSERT INTO title_meta (title_id, provider, provider_id, updated_at) VALUES (1, 'tmdb', '72636', 0);
             INSERT INTO season_meta (season_id, provider_ids, updated_at) VALUES (10, '[1]', 0);
             INSERT INTO file_meta (file_id, provider_id, name, details_at, updated_at) VALUES (100, '72636', 'The City of the Great Pit', 0, 0);",
        )
        .unwrap();
        // Fully matched: nothing to do...
        assert!(anime_titles_needing_work(&conn).unwrap().is_empty());
        // ...unless it was matched on TMDB because AniList was down: then it's on AniList's list again.
        mark_fallback(&conn, 1).unwrap();
        assert!(is_fallback(&conn, 1).unwrap());
        assert_eq!(anime_titles_needing_work(&conn).unwrap(), [1]);
        // AniList is back: the TMDB match goes, so it's matched like a new one.
        forget_fallback(&conn, 1).unwrap();
        assert!(!is_fallback(&conn, 1).unwrap());
        let left: (i64, i64, i64) = conn
            .query_row(
                "SELECT (SELECT COUNT(*) FROM title_meta), (SELECT COUNT(*) FROM season_meta), (SELECT COUNT(*) FROM file_meta)",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(left, (0, 0, 0));
        assert_eq!(anime_titles_needing_work(&conn).unwrap(), [1]);
        drop(conn);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn big_pictures_from_tmdb() {
        let path = std::env::temp_dir().join(format!("dalibrarby-banner-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let conn = crate::library::db::open(&path).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'D:/Anime', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'A', 0, 'Naruto', 'D:/Anime/A', 0);
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (2, 1, 'B', 1, 'Some Movie', 'D:/Anime/B', 0);
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (3, 1, 'C', 0, 'Not on TMDB', 'D:/Anime/C', 0);
             INSERT INTO title_meta (title_id, provider, provider_id, banner, tmdb_id, updated_at) VALUES (1, 'anilist', '20', 'anilist-20-banner.jpg', '46260', 0);
             INSERT INTO title_meta (title_id, provider, provider_id, banner, updated_at) VALUES (2, 'tmdb', '18861', 'tmdb-movie-18861-banner.jpg', 0);
             INSERT INTO title_meta (title_id, provider, provider_id, updated_at) VALUES (3, 'anilist', '7', 0);",
        )
        .unwrap();
        assert_eq!(titles_needing_banners(&conn).unwrap(), [1, 2]);
        assert_eq!(banner_source(&conn, 1).unwrap(), Some((false, 46260)));
        assert_eq!(banner_source(&conn, 2).unwrap(), Some((true, 18861)));
        // An anime keeps AniList's beside TMDB's; a title matched on TMDB gets the new one.
        save_banner(&conn, 1, Some("tmdb-tv-46260-full-banner.jpg")).unwrap();
        save_banner(&conn, 2, Some("tmdb-movie-18861-full-banner.jpg")).unwrap();
        let banners = |id: i64| -> (Option<String>, Option<String>) {
            conn.query_row("SELECT banner, banner_tmdb FROM title_meta WHERE title_id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?))).unwrap()
        };
        assert_eq!(banners(1), (Some("anilist-20-banner.jpg".into()), Some("tmdb-tv-46260-full-banner.jpg".into())));
        assert_eq!(banners(2), (Some("tmdb-movie-18861-full-banner.jpg".into()), None));
        assert!(titles_needing_banners(&conn).unwrap().is_empty());
        // Nothing found: the old one stays, and it isn't asked again.
        conn.execute("UPDATE title_meta SET banners_at = NULL WHERE title_id = 2", []).unwrap();
        save_banner(&conn, 2, None).unwrap();
        assert_eq!(banners(2).0.as_deref(), Some("tmdb-movie-18861-full-banner.jpg"));
        assert!(titles_needing_banners(&conn).unwrap().is_empty());
        drop(conn);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn anime_movies_anilist_lacks_come_from_tmdb() {
        let path = std::env::temp_dir().join(format!("dalibrarby-movie-test-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let conn = crate::library::db::open(&path).unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id, path, kind) VALUES (1, 'D:/Anime', 'anime');
             INSERT INTO titles (id, library_id, key, is_movie, name, folder, added_at) VALUES (1, 1, 'Movie', 1, 'Attack on Titan The Last Attack', 'D:/Anime/Movie', 0);",
        )
        .unwrap();
        let source = || anime_movie_source(&conn, 1).unwrap();
        assert_eq!(source(), MovieSource::AniList);
        // Matched on AniList: TMDB only adds to it.
        conn.execute("INSERT INTO title_meta (title_id, provider, provider_id, updated_at) VALUES (1, 'anilist', '5', 0)", []).unwrap();
        assert_eq!(source(), MovieSource::AniList);
        // AniList doesn't have it: TMDB, and it's looked up there.
        conn.execute("UPDATE title_meta SET provider_id = NULL", []).unwrap();
        assert_eq!(source(), MovieSource::Tmdb);
        assert_eq!(titles_needing_tmdb(&conn).unwrap(), [1]);
        // "No match" chosen: still nothing.
        set_title_choice(&conn, 1, "none", None).unwrap();
        assert_eq!(source(), MovieSource::AniList);
        // Picked on TMDB by hand.
        set_title_choice(&conn, 1, "pick-tmdb", Some(1333100)).unwrap();
        assert_eq!(source(), MovieSource::TmdbPicked);
        let locked = load_show_input(&conn, 1).unwrap().unwrap().locked_root;
        assert_eq!(locked, Some(Some(1333100)));
        drop(conn);
        let _ = std::fs::remove_file(&path);
    }
}
