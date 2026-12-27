//! Who plays in what: the cast and makers of films (kept with the film) and of shows (`title_people`),
//! and everything of one person that's in the library.

use super::*;

/// Added in version 20: a show's cast from TMDB ("tmdb_id" is the show it was asked for, so a show
/// matched to something else is asked for again).
pub(super) const SCHEMA_V20: &str = "
CREATE TABLE IF NOT EXISTS title_people (
    title_id INTEGER PRIMARY KEY REFERENCES titles(id) ON DELETE CASCADE,
    tmdb_id  TEXT NOT NULL,
    people   TEXT NOT NULL
);
";

/// The people of a show, as kept in `title_people`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct People {
    #[serde(default)]
    pub cast: Vec<Person>,
    #[serde(default)]
    pub creators: Vec<String>,
}

/// Someone found in the library.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Someone {
    pub name: String,
    pub photo: Option<String>,
    pub roles: Vec<Role>,
}

/// What someone did in one title: played somebody (`character`, if known), or made it (`job`).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Role {
    pub title_id: i64,
    pub character: Option<String>,
    /// "Director" or "Creator"; None: in the cast.
    pub job: Option<String>,
}

pub fn save_people(conn: &Connection, title_id: i64, tmdb_id: i64, people: &People) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR REPLACE INTO title_people (title_id, tmdb_id, people) VALUES (?1, ?2, ?3)",
        params![title_id, tmdb_id.to_string(), serde_json::to_string(people).unwrap_or_default()],
    )?;
    Ok(())
}

/// A show's cast, photos as full paths.
pub fn people_of(conn: &Connection, title_id: i64, images: &Path) -> rusqlite::Result<Option<People>> {
    let json: Option<String> =
        conn.query_row("SELECT people FROM title_people WHERE title_id = ?1", [title_id], |r| r.get(0)).optional()?;
    Ok(json.and_then(|j| serde_json::from_str::<People>(&j).ok()).map(|mut p| {
        for person in &mut p.cast {
            person.photo = image_path(images, person.photo.take());
        }
        p
    }))
}

/// Everyone in the library's films and shows, by name. (A couple of hundred short lists: quick enough
/// to put together each time.)
pub fn everyone(conn: &Connection, images: &Path) -> rusqlite::Result<Vec<Someone>> {
    let mut stmt = conn.prepare(
        "SELECT t.id, m.extra, p.people FROM titles t
         LEFT JOIN title_meta m ON m.title_id = t.id LEFT JOIN title_people p ON p.title_id = t.id
         WHERE t.present = 1 AND (m.extra IS NOT NULL OR p.people IS NOT NULL) ORDER BY t.name",
    )?;
    let mut found: Vec<Someone> = Vec::new();
    let mut at: HashMap<String, usize> = HashMap::new();
    let mut add = |name: &str, photo: Option<&String>, role: Role| {
        let i = *at.entry(name.to_string()).or_insert_with(|| {
            found.push(Someone { name: name.to_string(), photo: None, roles: Vec::new() });
            found.len() - 1
        });
        let someone = &mut found[i];
        if someone.photo.is_none() {
            someone.photo = photo.cloned();
        }
        // (Someone who made a film and plays in it is listed once, as who they play.)
        match someone.roles.iter_mut().find(|r| r.title_id == role.title_id) {
            Some(known) if known.job.is_some() && role.job.is_none() => *known = role,
            Some(_) => {}
            None => someone.roles.push(role),
        }
    };
    let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, Option<String>>(2)?)))?;
    for row in rows {
        let (title_id, extra, people): (i64, _, _) = row?;
        let extra = extra.and_then(|e| serde_json::from_str::<MovieExtra>(&e).ok()).unwrap_or_default();
        let people = people.and_then(|p| serde_json::from_str::<People>(&p).ok()).unwrap_or_default();
        for p in extra.cast.iter().chain(&people.cast) {
            add(&p.name, p.photo.as_ref(), Role { title_id, character: p.character.clone(), job: None });
        }
        for (names, job) in [(&extra.directors, "Director"), (&people.creators, "Creator")] {
            for name in names {
                add(name, None, Role { title_id, character: None, job: Some(job.into()) });
            }
        }
    }
    for someone in &mut found {
        someone.photo = image_path(images, someone.photo.take());
    }
    Ok(found)
}

pub fn person(conn: &Connection, images: &Path, name: &str) -> rusqlite::Result<Option<Someone>> {
    Ok(everyone(conn, images)?.into_iter().find(|s| s.name == name))
}
