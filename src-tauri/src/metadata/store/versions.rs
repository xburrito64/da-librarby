//! Version markers: when matching improves, a marker is bumped so existing automatic matches are
//! redone once at the next start (hand-made choices are kept; images already on disk are reused).

use super::*;

/// Bumped when TMDB matching improves, so existing matches are redone once (hand-made choices
/// are kept; images already on disk are reused).
/// (Version 10: extras TMDB lists among a show's specials become specials; 11: only when one special
/// fits, keeping the name they were found by; 12: bonus material too, and by their heading where
/// their name alone fits several; 13: a title exactly theirs before one only ending like it, a named
/// heading tried first; 14: the special that fits clearly best, and a title's end only when it says
/// enough.) Which extras became specials is decided again too.
const TMDB_MATCH_VERSION: &str = "14";

pub fn refresh_tmdb_matches_if_outdated(conn: &mut Connection) -> rusqlite::Result<()> {
    if setting(conn, "tmdb_match_version")?.as_deref() == Some(TMDB_MATCH_VERSION) {
        return Ok(());
    }
    let tx = conn.transaction()?;
    let ids: Vec<i64> = {
        let mut stmt = tx.prepare("SELECT title_id FROM title_meta WHERE provider = 'tmdb'")?;
        let ids = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids
    };
    for id in ids {
        clear_unlocked_children(&tx, id)?;
        tx.execute("DELETE FROM title_meta WHERE title_id = ?1 AND locked = 0", [id])?;
    }
    tx.execute(
        "UPDATE file_meta SET details_at = NULL
         WHERE file_id IN (SELECT f.id FROM files f JOIN titles t ON t.id = f.title_id
                           JOIN libraries l ON l.id = t.library_id
                           WHERE COALESCE(t.kind, l.kind) = 'anime' AND f.role = 'episode')",
        [],
    )?;
    // (The folders are read again before anything is looked up: the extras go back to being extras
    // there, then those that are specials move again.)
    tx.execute("DELETE FROM promoted_specials", [])?;
    set_setting(&tx, "tmdb_match_version", Some(TMDB_MATCH_VERSION))?;
    tx.commit()
}

/// Bumped when automatic AniList matching improves, so earlier automatic matches are made again
/// (version 2: "Naruto Shippuden" had been matched to the series before it, "Naruto"; version 3:
/// episodes whose numbers were read wrongly before, "290 - Power - Episode 1"; version 4: shows
/// matched by hand get their episodes lined up again too; version 5: a special kept without a
/// number in a Specials tab gets the show's one-episode special left over, and an episode matched to
/// a one-episode special is looked up on TMDB by that special's names too; version 6: a file without
/// a number in a season matched by hand gets the special picked for it that no numbered file
/// reached; version 7: a file in a Specials tab numbered on from the show's last episode, Kill la
/// Kill's "25", is matched like one without a number; version 8: so is one whose number none of the
/// entries picked by hand for its season has; version 9: a special found by the number it goes by,
/// "Episode 5.5", and a tab of a spin-off series, "Parallel Works", by its name; version 10: TMDB's
/// special titles also without what's in front, "Gurren Lagann Parallel Works 1-1: ..."; version 11: a
/// special whose name ends like the file's, "... - Viral no Amai Yume"; version 12: a tab matched by
/// hand gives its specials by name before handing out the rest in order). Hand-made choices stay; the
/// episodes' TMDB details are looked up again too, for the new match.
const ANILIST_MATCH_VERSION: &str = "12";

pub fn refresh_anilist_matches_if_outdated(conn: &mut Connection) -> rusqlite::Result<()> {
    if setting(conn, "anilist_match_version")?.as_deref() == Some(ANILIST_MATCH_VERSION) {
        return Ok(());
    }
    let tx = conn.transaction()?;
    let ids: Vec<i64> = {
        // (Shows matched by hand too: the show stays, its seasons and episodes are lined up again.)
        let mut stmt = tx.prepare("SELECT title_id FROM title_meta WHERE provider = 'anilist'")?;
        let ids = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids
    };
    for id in ids {
        clear_unlocked_children(&tx, id)?;
        tx.execute("DELETE FROM title_meta WHERE title_id = ?1 AND locked = 0", [id])?;
    }
    set_setting(&tx, "anilist_match_version", Some(ANILIST_MATCH_VERSION))?;
    tx.commit()
}

/// Bumped when finding matches improves, so what found nothing before is looked for again
/// (version 1: names compared without accents, "Naruto Shippūden" on TMDB). Hand-made choices stay.
const RETRY_VERSION: &str = "1";

pub fn retry_unmatched_if_outdated(conn: &mut Connection) -> rusqlite::Result<()> {
    if setting(conn, "match_retry_version")?.as_deref() == Some(RETRY_VERSION) {
        return Ok(());
    }
    let tx = conn.transaction()?;
    // Shows, movies and anime nothing was found for.
    let ids: Vec<i64> = {
        let mut stmt = tx.prepare("SELECT title_id FROM title_meta WHERE provider_id IS NULL AND locked = 0")?;
        let ids = stmt.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        ids
    };
    for id in ids {
        clear_unlocked_children(&tx, id)?;
        tx.execute("DELETE FROM title_meta WHERE title_id = ?1 AND locked = 0", [id])?;
    }
    // Anime whose episodes found no TMDB show: their descriptions and pictures are looked for again.
    tx.execute(
        "UPDATE file_meta SET details_at = NULL
         WHERE locked = 0 AND file_id IN (
             SELECT f.id FROM files f JOIN titles t ON t.id = f.title_id JOIN libraries l ON l.id = t.library_id
             JOIN title_meta m ON m.title_id = t.id
             WHERE COALESCE(t.kind, l.kind) = 'anime' AND f.role = 'episode' AND m.provider = 'anilist'
               AND m.provider_id IS NOT NULL AND m.tmdb_id IS NULL)",
        [],
    )?;
    set_setting(&tx, "match_retry_version", Some(RETRY_VERSION))?;
    tx.commit()
}
