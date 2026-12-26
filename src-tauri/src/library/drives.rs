//! What Windows says about drives: their own number (the same whatever letter they get), name, kind and
//! free space. None of this keeps a drive open, so it can still be safely removed.

use serde::Serialize;

/// "F:\Anime" -> b'F'
pub fn letter_of(path: &str) -> Option<u8> {
    let bytes = path.as_bytes();
    (bytes.len() >= 2 && bytes[1] == b':' && bytes[0].is_ascii_alphabetic()).then(|| bytes[0].to_ascii_uppercase())
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Drive {
    /// "D:"
    pub drive: String,
    pub label: String,
    #[serde(skip)]
    pub serial: String,
    /// Uploads what's put on it (Google Drive and the like).
    pub cloud: bool,
    pub network: bool,
    /// Bytes.
    pub free: u64,
}

/// Bit 0 = A:, bit 1 = B:, ... for every drive letter Windows currently has (no disk is woken for this).
#[cfg(windows)]
pub fn letters() -> u32 {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetLogicalDrives() -> u32;
    }
    unsafe { GetLogicalDrives() }
}

#[cfg(not(windows))]
pub fn letters() -> u32 {
    u32::MAX
}

/// The drive with this letter, if there's a disk in it.
#[cfg(windows)]
pub fn drive(letter: u8) -> Option<Drive> {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetVolumeInformationW(
            root: *const u16, name: *mut u16, name_len: u32, serial: *mut u32, max_component: *mut u32, flags: *mut u32,
            fs_name: *mut u16, fs_name_len: u32,
        ) -> i32;
        fn GetDriveTypeW(root: *const u16) -> u32;
        fn GetDiskFreeSpaceExW(root: *const u16, free: *mut u64, total: *mut u64, total_free: *mut u64) -> i32;
    }
    const DRIVE_CDROM: u32 = 5;
    const DRIVE_REMOTE: u32 = 4;
    use std::ptr::null_mut;
    let root: Vec<u16> = format!("{}:\\", letter as char).encode_utf16().chain(Some(0)).collect();
    let (mut name, mut serial, mut free) = ([0u16; 261], 0u32, 0u64);
    let (ok, kind) = unsafe {
        let kind = GetDriveTypeW(root.as_ptr());
        if kind == DRIVE_CDROM {
            return None;
        }
        let ok = GetVolumeInformationW(root.as_ptr(), name.as_mut_ptr(), name.len() as u32, &mut serial, null_mut(), null_mut(), null_mut(), 0);
        GetDiskFreeSpaceExW(root.as_ptr(), &mut free, null_mut(), null_mut());
        (ok, kind)
    };
    if ok == 0 {
        return None;
    }
    let len = name.iter().position(|&c| c == 0).unwrap_or(name.len());
    let label = String::from_utf16_lossy(&name[..len]).trim().to_string();
    Some(Drive {
        drive: format!("{}:", letter as char),
        cloud: is_cloud(&label),
        network: kind == DRIVE_REMOTE,
        label,
        serial: format!("{serial:08X}"),
        free,
    })
}

#[cfg(not(windows))]
pub fn drive(_letter: u8) -> Option<Drive> {
    None
}

/// The number of the drive a folder is on (None: a network path, or not connected).
pub fn serial_of(path: &str) -> Option<String> {
    drive(letter_of(path)?).filter(|d| d.serial != "00000000").map(|d| d.serial)
}

/// Every drive there is.
pub fn all() -> Vec<Drive> {
    let there = letters();
    (b'A'..=b'Z').filter(|l| there & (1 << (l - b'A')) != 0).filter_map(drive).collect()
}

/// Where a folder is now that its drive has another letter: "F:\Anime" on the drive that is G: today
/// is "G:\Anime" (None: that drive isn't connected).
pub fn find_again(path: &str, serial: &str) -> Option<String> {
    let old = letter_of(path)?;
    // (Copied drives share a number, so each one is tried.)
    all()
        .into_iter()
        .filter(|d| d.serial == serial && letter_of(&d.drive) != Some(old))
        .map(|d| format!("{}{}", d.drive, &path[2..]))
        .find(|moved| std::path::Path::new(moved).is_dir())
}

/// Names of folders and drives that are uploaded to someone's servers.
pub fn is_cloud(name: &str) -> bool {
    let name = name.to_lowercase();
    ["google drive", "googledrive", "onedrive", "dropbox", "icloud", "my drive", "nextcloud", "megasync", "pcloud"].iter().any(|c| name.contains(c))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn drive_letters_from_paths() {
        assert_eq!(letter_of("F:\\"), Some(b'F'));
        assert_eq!(letter_of("h:\\Cartoons"), Some(b'H'));
        assert_eq!(letter_of("\\\\server\\share"), None);
    }

    #[test]
    fn cloud_folders() {
        assert!(is_cloud("G:\\My Drive\\Copies"));
        assert!(is_cloud("C:\\Users\\me\\OneDrive\\Documents"));
        assert!(!is_cloud("D:\\Safety copies"));
    }
}
