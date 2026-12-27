//! Reading for the interface: the cover grids, a title's page, banners, "new" badges.

use super::*;

/// Turns a stored image file name into a full path the interface can load.
pub(crate) fn image_path(dir: &Path, name: Option<String>) -> Option<String> {
    name.map(|n| dir.join(n).to_string_lossy().into_owned())
}

/// Width and height of a saved picture (remembered: a file's name stays with its picture).
fn image_size(dir: &Path, name: &str) -> Option<(u32, u32)> {
    static SIZES: std::sync::OnceLock<std::sync::Mutex<HashMap<String, (u32, u32)>>> = std::sync::OnceLock::new();
    let sizes = SIZES.get_or_init(Default::default);
    if let Some(size) = sizes.lock().unwrap().get(name) {
        return Some(*size);
    }
    let size = image::image_dimensions(dir.join(name)).ok()?;
    sizes.lock().unwrap().insert(name.to_string(), size);
    Some(size)
}

/// A thin strip (most of AniList's banners are 1900 x 400) goes blurry stretched over a big header.
fn is_strip(dir: &Path, name: &str) -> bool {
    image_size(dir, name).is_none_or(|(w, h)| w < 1280 || w as f64 / h.max(1) as f64 > 3.0)
}

/// The wide picture shown for a title: the one picked, or else AniList's unless it's a thin strip
/// and TMDB has one. `own` is the matched service's.
fn pick_banner(dir: &Path, own: Option<String>, tmdb: Option<String>, choice: Option<&str>) -> Option<String> {
    let name = match (own, tmdb) {
        (Some(own), Some(tmdb)) => match choice {
            Some("anilist") => own,
            Some("tmdb") => tmdb,
            _ if is_strip(dir, &own) => tmdb,
            _ => own,
        },
        (own, tmdb) => own.or(tmdb)?,
    };
    image_path(dir, Some(name))
}

/// The two wide pictures of an anime to pick from (only when there are two).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BannerChoice {
    pub anilist: BannerOption,
    pub tmdb: BannerOption,
    /// "anilist" or "tmdb" when picked by hand; None = the app decides.
    pub picked: Option<String>,
    /// The one the app would show by itself.
    pub automatic: String,
}

#[derive(Debug, Serialize)]
pub struct BannerOption {
    pub path: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
}

fn banner_choice(dir: &Path, own: Option<String>, tmdb: Option<String>, picked: Option<String>) -> Option<BannerChoice> {
    let (own, tmdb) = (own?, tmdb?);
    let option = |name: &str| {
        let size = image_size(dir, name);
        BannerOption { path: dir.join(name).to_string_lossy().into_owned(), width: size.map(|s| s.0), height: size.map(|s| s.1) }
    };
    Some(BannerChoice {
        automatic: if is_strip(dir, &own) { "tmdb" } else { "anilist" }.into(),
        anilist: option(&own),
        tmdb: option(&tmdb),
        picked,
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TitleSummary {
    pub id: i64,
    pub library_id: i64,
    pub kind: LibraryKind,
    pub parent_id: Option<i64>,
    pub is_movie: bool,
    pub name: String,
    pub year: Option<i32>,
    pub online: bool,
    pub seasons: i64,
    pub episodes: i64,
    pub movies: i64,
    pub extras: i64,
    pub thumb: Option<String>,
    pub color: Option<String>,
    /// None = not looked up yet, Some(false) = looked up, nothing found.
    pub matched: Option<bool>,
    pub genres: Vec<String>,
    /// Full path of the wide artwork, if downloaded.
    pub banner: Option<String>,
    pub score: Option<i32>,
    /// Episodes and movies watched.
    /// (In the round being watched, for a show that's being watched again.)
    pub watched: i64,
    /// Being watched again: 2 = the second time around.
    pub round: Option<i64>,
    /// When a movie came out ("1988-04-16"), if known.
    pub released: Option<String>,
    /// Filler that's skipped, and not watched: not counted as something left to watch.
    pub skipped: i64,
    /// Episodes and movies that are new (see `new_files`).
    pub new_count: i64,
    /// The title itself showed up recently.
    pub is_new: bool,
    /// When its newest file was added, and when something of it was last watched.
    pub added_at: i64,
    pub last_watched: Option<i64>,
    /// When it was put on My List (None = it isn't).
    pub listed_at: Option<i64>,
    /// Episodes and movies stopped part-way (far enough in to resume, not finished).
    pub started: i64,
    /// Studio (or production company) and, for movies, the collection it belongs to: for "more like this".
    pub studio: Option<String>,
    pub collection_id: Option<i64>,
    /// The show a movie (or spin-off) is part of.
    pub parent_name: Option<String>,
    /// For movies: the TMDB movie, to tell which of a collection's movies are here.
    pub tmdb_movie_id: Option<i64>,
    /// Your rating (10..=100), if you gave one.
    pub rating: Option<i64>,
    /// For movies: how far in it was stopped (0..1), when it can be picked up again there
    /// (a movie only watched before has none: it isn't part-way through).
    pub partway: Option<f64>,
    /// For movies: how long it is, if known.
    pub minutes: Option<i64>,
}

/// Things count as new for two weeks after they show up...
const NEW_FOR_SECONDS: i64 = 14 * 24 * 60 * 60;
/// ...unless they came with the library's first scan (a freshly added drive isn't all "new").
const FIRST_SCAN_SECONDS: i64 = 60 * 60;

/// Episodes and movies that are new and not started yet: (file id, title id).
pub fn new_files(conn: &Connection) -> rusqlite::Result<Vec<(i64, i64)>> {
    let mut stmt = conn.prepare(
        "SELECT f.id, f.title_id FROM files f JOIN libraries s ON s.id = f.library_id
         WHERE f.present = 1 AND f.role IN ('episode', 'movie')
           AND f.added_at > s.first_scan + ?1 AND f.added_at > ?2
           AND NOT EXISTS (SELECT 1 FROM watch w WHERE w.file_id = f.id AND (w.watched = 1 OR w.position > 0))",
    )?;
    let rows = stmt.query_map(params![FIRST_SCAN_SECONDS, now() - NEW_FOR_SECONDS], |r| Ok((r.get(0)?, r.get(1)?)))?;
    rows.collect()
}

pub fn titles(conn: &Connection, images: &Path) -> rusqlite::Result<Vec<TitleSummary>> {
    let mut stmt = conn.prepare(
        "SELECT t.id, t.library_id, COALESCE(t.kind, l.kind), t.parent_id, t.is_movie, t.name, COALESCE(t.year, m.year), l.online,
                (SELECT COUNT(DISTINCT f.season_id) FROM files f
                  WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'episode'),
                (SELECT COUNT(*) FROM files f WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'episode'),
                (SELECT COUNT(*) FROM files f WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'movie'),
                (SELECT COUNT(*) FROM files f WHERE f.title_id = t.id AND f.present = 1 AND f.role = 'extra'),
                m.thumb, m.color, m.title_id IS NOT NULL, m.provider_id IS NOT NULL,
                m.genres, m.banner, m.score,
                (SELECT MAX(f.added_at) FROM files f WHERE f.title_id = t.id AND f.present = 1),
                (SELECT MAX(w.updated_at) FROM watch w JOIN files f ON f.id = w.file_id WHERE f.title_id = t.id),
                t.added_at > COALESCE(l.first_scan, 0) + ?1
                  AND t.added_at > ?2,
                (SELECT added_at FROM my_list WHERE title_id = t.id),
                (SELECT COUNT(*) FROM now_watch w JOIN files f ON f.id = w.file_id
                  WHERE f.title_id = t.id AND f.present = 1 AND f.role IN ('episode', 'movie')
                    AND w.watched = 0 AND w.position >= ?3),
                m.studio, m.extra, (SELECT p.name FROM titles p WHERE p.id = t.parent_id),
                CASE WHEN m.provider = 'tmdb' AND t.is_movie = 1 THEN m.provider_id END,
                (SELECT w.position / w.duration FROM watch w JOIN files f ON f.id = w.file_id
                  WHERE t.is_movie = 1 AND f.title_id = t.id AND f.present = 1 AND f.role = 'movie'
                    AND w.duration > 0 AND w.position >= ?3 AND w.position < w.duration * ?4
                  ORDER BY w.updated_at DESC LIMIT 1),
                (SELECT score FROM ratings WHERE kind = 'title' AND item_id = t.id),
                m.banner_tmdb, (SELECT source FROM banner_choice WHERE title_id = t.id),
                (SELECT COUNT(*) FROM filler_skipped k JOIN files f ON f.id = k.file_id LEFT JOIN now_watch w ON w.file_id = f.id
                  WHERE f.title_id = t.id AND f.present = 1 AND COALESCE(w.watched, 0) = 0),
                (SELECT COUNT(*) + 1 FROM rounds WHERE title_id = t.id),
                (SELECT MAX(w.duration) / 60 FROM watch w JOIN files f ON f.id = w.file_id
                  WHERE t.is_movie = 1 AND f.title_id = t.id AND f.role = 'movie' AND w.duration > 0)
         FROM titles t JOIN libraries l ON l.id = t.library_id
         LEFT JOIN title_meta m ON m.title_id = t.id
         WHERE t.present = 1",
    )?;
    let watched = crate::library::watch::watched_counts(conn)?;
    let mut new_counts: HashMap<i64, i64> = HashMap::new();
    for (_, title_id) in new_files(conn)? {
        *new_counts.entry(title_id).or_default() += 1;
    }
    let rows = stmt.query_map(
        params![FIRST_SCAN_SECONDS, now() - NEW_FOR_SECONDS, crate::library::watch::MIN_RESUME_SECONDS, crate::library::watch::WATCHED_AT],
        |r| {
        let looked_up: bool = r.get(14)?;
        let id: i64 = r.get(0)?;
        let extra = r.get::<_, Option<String>>(25)?.and_then(|e| serde_json::from_str::<MovieExtra>(&e).ok());
        Ok(TitleSummary {
            id: r.get(0)?,
            library_id: r.get(1)?,
            kind: LibraryKind::parse(&r.get::<_, String>(2)?).unwrap_or(LibraryKind::Shows),
            parent_id: r.get(3)?,
            is_movie: r.get(4)?,
            name: r.get(5)?,
            year: r.get(6)?,
            online: r.get(7)?,
            seasons: r.get(8)?,
            episodes: r.get(9)?,
            movies: r.get(10)?,
            extras: r.get(11)?,
            thumb: image_path(images, r.get(12)?),
            color: r.get(13)?,
            matched: if looked_up { Some(r.get(15)?) } else { None },
            genres: r.get::<_, Option<String>>(16)?.and_then(|g| serde_json::from_str(&g).ok()).unwrap_or_default(),
            banner: pick_banner(images, r.get(17)?, r.get(30)?, r.get::<_, Option<String>>(31)?.as_deref()),
            score: r.get(18)?,
            watched: watched.get(&id).copied().unwrap_or(0),
            skipped: r.get(32)?,
            round: Some(r.get::<_, i64>(33)?).filter(|n| *n > 1),
            released: extra.as_ref().and_then(|e| e.release_date.clone()),
            new_count: new_counts.get(&id).copied().unwrap_or(0),
            added_at: r.get::<_, Option<i64>>(19)?.unwrap_or(0),
            last_watched: r.get(20)?,
            is_new: r.get::<_, Option<bool>>(21)?.unwrap_or(false),
            listed_at: r.get(22)?,
            started: r.get(23)?,
            studio: r.get(24)?,
            collection_id: extra.as_ref().and_then(|e| e.collection_id),
            parent_name: r.get(26)?,
            tmdb_movie_id: r
                .get::<_, Option<String>>(27)?
                .and_then(|i| i.parse().ok())
                .or(extra.as_ref().and_then(|e| e.tmdb_id)),
            partway: r.get(28)?,
            rating: r.get(29)?,
            minutes: extra
                .as_ref()
                .and_then(|e| e.runtime.map(i64::from))
                .or(r.get::<_, Option<f64>>(34)?.map(|m| m.round() as i64)),
        })
    },
    )?;
    rows.collect()
}

/// Information from AniList/TMDB about a title, season or file.
#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Meta {
    pub provider: Option<String>,
    /// AniList/TMDB ids; empty = nothing found.
    pub provider_ids: Vec<String>,
    /// Chosen by hand.
    pub locked: bool,
    pub name: Option<String>,
    pub description: Option<String>,
    pub year: Option<i32>,
    pub score: Option<i32>,
    pub cover: Option<String>,
    pub thumb: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TitleMeta {
    #[serde(flatten)]
    pub base: Meta,
    pub genres: Vec<String>,
    pub status: Option<String>,
    pub studio: Option<String>,
    pub color: Option<String>,
    pub banner: Option<String>,
    /// An anime's wide pictures from AniList and TMDB, to pick from.
    pub banners: Option<BannerChoice>,
    /// For movies: cast, director, tagline, collection (photos as full paths).
    pub extra: Option<MovieExtra>,
    /// An anime matched on TMDB while AniList was down (matched on AniList again once it's back).
    pub fallback: bool,
}

/// More about a movie, kept as JSON in `title_meta.extra`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MovieExtra {
    /// `MovieExtra::VERSION` when made; older ones are looked up again.
    #[serde(default)]
    pub v: u32,
    /// The TMDB movie (anime movies are matched on AniList first, then here).
    pub tmdb_id: Option<i64>,
    pub tagline: Option<String>,
    /// Minutes.
    pub runtime: Option<i32>,
    pub collection: Option<String>,
    pub collection_id: Option<i64>,
    /// The collection's movies, in order.
    #[serde(default)]
    pub collection_parts: Vec<CollectionPart>,
    #[serde(default)]
    pub directors: Vec<String>,
    #[serde(default)]
    pub writers: Vec<String>,
    #[serde(default)]
    pub composers: Vec<String>,
    #[serde(default)]
    pub producers: Vec<String>,
    #[serde(default)]
    pub companies: Vec<String>,
    #[serde(default)]
    pub countries: Vec<String>,
    /// "1988-04-16"
    pub release_date: Option<String>,
    pub original_title: Option<String>,
    /// Two letters ("ja").
    pub original_language: Option<String>,
    pub certification: Option<String>,
    /// US dollars.
    pub budget: Option<i64>,
    pub revenue: Option<i64>,
    pub vote_count: Option<i64>,
    #[serde(default)]
    pub cast: Vec<Person>,
}

impl MovieExtra {
    pub const VERSION: u32 = 2;
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionPart {
    pub tmdb_id: i64,
    pub name: String,
    pub year: Option<i32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Person {
    pub name: String,
    pub character: Option<String>,
    /// Image file name when saved; a full path when sent to the interface.
    pub photo: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileRow {
    pub id: i64,
    pub path: String,
    pub role: String,
    pub season_id: Option<i64>,
    pub episode: Option<f64>,
    pub episode_end: Option<f64>,
    pub name: Option<String>,
    pub year: Option<i32>,
    pub size: i64,
    pub meta: Option<Meta>,
    /// Episode number within the AniList entry in `meta.provider_ids[0]`.
    pub provider_episode: Option<i32>,
    /// (In the round being watched.)
    pub progress: Option<crate::library::watch::Progress>,
    /// Watched before, ever.
    pub seen: bool,
    pub is_new: bool,
    /// For extras: the heading it's listed under ("Season 15", "TV Shorts"), if any.
    pub extra_group: Option<String>,
    /// For extras: belongs to a movie (shown on the movies tab).
    pub extra_movie: bool,
    /// When it showed up in the library (seconds).
    pub added_at: i64,
    /// When it first aired ("2011-10-30"), as far as known.
    pub aired: Option<String>,
    /// Your rating (10..=100), if you gave one.
    pub rating: Option<i64>,
    /// Filler, or partly; and whether that was marked by hand.
    pub filler: Option<crate::library::filler::Filler>,
    pub filler_by_hand: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeasonRow {
    pub id: i64,
    pub number: Option<i32>,
    pub label: String,
    pub meta: Option<Meta>,
    /// Your rating (10..=100), if you gave one.
    pub rating: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TitleDetail {
    pub id: i64,
    pub kind: LibraryKind,
    pub name: String,
    pub year: Option<i32>,
    pub is_movie: bool,
    pub folder: String,
    pub meta: Option<TitleMeta>,
    pub seasons: Vec<SeasonRow>,
    pub files: Vec<FileRow>,
    /// When it was put on My List (None = it isn't).
    pub listed_at: Option<i64>,
    /// The show a movie (or spin-off) is part of.
    pub parent_id: Option<i64>,
    pub parent_name: Option<String>,
    /// Your rating (10..=100), if you gave one.
    pub rating: Option<i64>,
    /// What its Play button starts.
    pub up_next: Option<crate::library::watch::UpNext>,
    /// Being watched again: which time around, and since when.
    pub round: Option<crate::library::rounds::Round>,
    /// For shows: who's in it, and who made it up (a film's are in `meta.extra`).
    pub people: Option<People>,
    /// What was decided about its filler: "skip", "watch", or None.
    pub filler_choice: Option<String>,
    /// Filler just ahead, not decided about yet.
    pub filler_ahead: Option<crate::library::watch::FillerAhead>,
    /// It may be a show watched before, somewhere else.
    pub history_offer: Option<HistoryOffer>,
}

pub fn title_detail(conn: &Connection, id: i64, images: &Path) -> rusqlite::Result<Option<TitleDetail>> {
    let head = conn
        .query_row(
            "SELECT t.name, t.year, t.is_movie, t.folder, COALESCE(t.kind, l.kind), p.id, p.name FROM titles t
             JOIN libraries l ON l.id = t.library_id
             LEFT JOIN titles p ON p.id = t.parent_id AND p.present = 1
             WHERE t.id = ?1",
            [id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get::<_, String>(4)?, r.get(5)?, r.get(6)?)),
        )
        .optional()?;
    let Some((name, year, is_movie, folder, kind, parent_id, parent_name)) = head else { return Ok(None) };
    let kind = LibraryKind::parse(&kind).unwrap_or(LibraryKind::Shows);

    let meta = conn
        .query_row(
            "SELECT provider, provider_id, locked, name, description, year, score, cover, thumb,
                    genres, status, studio, color, banner, extra, fallback, banner_tmdb,
                    (SELECT source FROM banner_choice WHERE title_id = ?1)
             FROM title_meta WHERE title_id = ?1",
            [id],
            |r| {
                let (own, tmdb, picked): (Option<String>, Option<String>, Option<String>) = (r.get(13)?, r.get(16)?, r.get(17)?);
                Ok(TitleMeta {
                    base: Meta {
                        provider: r.get(0)?,
                        provider_ids: r.get::<_, Option<String>>(1)?.into_iter().collect(),
                        locked: r.get(2)?,
                        name: r.get(3)?,
                        description: r.get(4)?,
                        year: r.get(5)?,
                        score: r.get(6)?,
                        cover: image_path(images, r.get(7)?),
                        thumb: image_path(images, r.get(8)?),
                    },
                    genres: r
                        .get::<_, Option<String>>(9)?
                        .and_then(|g| serde_json::from_str(&g).ok())
                        .unwrap_or_default(),
                    status: r.get(10)?,
                    studio: r.get(11)?,
                    color: r.get(12)?,
                    banner: pick_banner(images, own.clone(), tmdb.clone(), picked.as_deref()),
                    banners: banner_choice(images, own, tmdb, picked),
                    extra: r.get::<_, Option<String>>(14)?.and_then(|e| serde_json::from_str::<MovieExtra>(&e).ok()).map(
                        |mut e| {
                            for p in &mut e.cast {
                                p.photo = image_path(images, p.photo.take());
                            }
                            e
                        },
                    ),
                    fallback: r.get(15)?,
                })
            },
        )
        .optional()?;
    let provider = meta.as_ref().and_then(|m| m.base.provider.clone());
    let season_ratings = crate::library::rating::ratings(conn, "season")?;
    let file_ratings = crate::library::rating::ratings(conn, "file")?;

    // Specials go last, like on streaming services (tabs without a season number, like a spin-off's,
    // go by their place).
    let mut stmt = conn.prepare(
        "SELECT s.id, s.number, s.label,
                sm.season_id IS NOT NULL, sm.provider_ids, sm.locked, sm.name, sm.description, sm.year, sm.score,
                sm.cover, sm.thumb
         FROM seasons s LEFT JOIN season_meta sm ON sm.season_id = s.id
         WHERE s.title_id = ?1 AND s.present = 1
           AND EXISTS (SELECT 1 FROM files f WHERE f.season_id = s.id AND f.present = 1)
         ORDER BY COALESCE(s.number, -1) = 0, s.sort",
    )?;
    let seasons = stmt
        .query_map([id], |r| {
            let has_meta: bool = r.get(3)?;
            let meta = if has_meta {
                let ids: Vec<i64> =
                    r.get::<_, Option<String>>(4)?.and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default();
                Some(Meta {
                    provider: provider.clone(),
                    provider_ids: ids.iter().map(i64::to_string).collect(),
                    locked: r.get(5)?,
                    name: r.get(6)?,
                    description: r.get(7)?,
                    year: r.get(8)?,
                    score: r.get(9)?,
                    cover: image_path(images, r.get(10)?),
                    thumb: image_path(images, r.get(11)?),
                })
            } else {
                None
            };
            let id: i64 = r.get(0)?;
            Ok(SeasonRow { id, number: r.get(1)?, label: r.get(2)?, meta, rating: season_ratings.get(&id).copied() })
        })?
        .collect::<rusqlite::Result<_>>()?;

    let progress = crate::library::watch::progress_for_title(conn, id)?;
    let filler = crate::library::filler::of_title(conn, id)?;
    let new: HashSet<i64> = new_files(conn)?.into_iter().filter(|(_, t)| *t == id).map(|(f, _)| f).collect();
    let mut stmt = conn.prepare(&format!(
        "SELECT f.id, f.path, f.role, f.season_id, f.episode, f.episode_end, f.name, f.year, f.size,
                fm.file_id IS NOT NULL, fm.provider_id, fm.locked, fm.name, fm.description, fm.year,
                fm.cover, fm.thumb, fm.provider_episode, f.extra_group, f.extra_movie, f.added_at, fm.air_date, {}
         FROM files f LEFT JOIN file_meta fm ON fm.file_id = f.id
         WHERE f.title_id = ?1 AND f.present = 1 ORDER BY f.sort",
        crate::library::watch::SEEN,
    ))?;
    let files = stmt
        .query_map([id], |r| {
            let has_meta: bool = r.get(9)?;
            let meta = if has_meta {
                Some(Meta {
                    provider: provider.clone(),
                    provider_ids: r.get::<_, Option<String>>(10)?.into_iter().collect(),
                    locked: r.get(11)?,
                    name: r.get(12)?,
                    description: r.get(13)?,
                    year: r.get(14)?,
                    score: None,
                    cover: image_path(images, r.get(15)?),
                    thumb: image_path(images, r.get(16)?),
                })
            } else {
                None
            };
            Ok(FileRow {
                id: r.get(0)?,
                path: r.get(1)?,
                role: r.get(2)?,
                season_id: r.get(3)?,
                episode: r.get(4)?,
                episode_end: r.get(5)?,
                name: r.get(6)?,
                year: r.get(7)?,
                size: r.get(8)?,
                meta,
                provider_episode: r.get(17)?,
                progress: progress.get(&r.get::<_, i64>(0)?).cloned(),
                seen: r.get(22)?,
                is_new: new.contains(&r.get::<_, i64>(0)?),
                extra_group: r.get(18)?,
                extra_movie: r.get(19)?,
                added_at: r.get(20)?,
                aired: r.get(21)?,
                rating: file_ratings.get(&r.get::<_, i64>(0)?).copied(),
                filler: filler.get(&r.get::<_, i64>(0)?).and_then(|f| f.0),
                filler_by_hand: filler.get(&r.get::<_, i64>(0)?).is_some_and(|f| f.1),
            })
        })?
        .collect::<rusqlite::Result<_>>()?;

    let listed_at = conn.query_row("SELECT added_at FROM my_list WHERE title_id = ?1", [id], |r| r.get(0)).optional()?;
    let rating = crate::library::rating::ratings(conn, "title")?.get(&id).copied();
    let up_next = crate::library::watch::up_next(conn, id)?;
    let filler_ahead = match up_next {
        Some(next) => crate::library::watch::filler_ahead(conn, images, next.file_id)?,
        None => None,
    };
    Ok(Some(TitleDetail {
        id, kind, name, year, is_movie, folder, meta, seasons, files, listed_at, parent_id, parent_name, rating, up_next,
        people: people_of(conn, id, images)?,
        filler_choice: crate::library::filler::choice(conn, id)?,
        filler_ahead,
        round: crate::library::rounds::current(conn, id)?,
        history_offer: history_offers(conn)?.into_iter().find(|o| o.new_title == id),
    }))
}

/// Which wide picture an anime shows: "anilist", "tmdb", or None to let the app decide.
pub fn set_banner_choice(conn: &Connection, title_id: i64, source: Option<&str>) -> rusqlite::Result<()> {
    match source {
        Some(s) => conn.execute("INSERT OR REPLACE INTO banner_choice (title_id, source) VALUES (?1, ?2)", params![title_id, s])?,
        None => conn.execute("DELETE FROM banner_choice WHERE title_id = ?1", [title_id])?,
    };
    Ok(())
}

/// Puts a title on My List or takes it off.
pub fn set_listed(conn: &Connection, title_id: i64, on: bool) -> rusqlite::Result<()> {
    if on {
        conn.execute("INSERT OR IGNORE INTO my_list (title_id, added_at) VALUES (?1, ?2)", params![title_id, now()])?;
    } else {
        conn.execute("DELETE FROM my_list WHERE title_id = ?1", [title_id])?;
    }
    Ok(())
}
