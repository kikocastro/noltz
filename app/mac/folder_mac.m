// What the standard library has no call for: whether a folder is on a disk of this Mac.
#include <stdbool.h>
#include <string.h>
#include <sys/mount.h>
#include <sys/param.h>

// macOS sends no events for changes that other computers make to a network volume.
bool noltz_folder_is_local(const unsigned char *path, size_t len) {
    char at[MAXPATHLEN];
    struct statfs fs;
    if (len >= sizeof at) return false;
    memcpy(at, path, len);
    at[len] = 0;
    return statfs(at, &fs) == 0 && (fs.f_flags & MNT_LOCAL);
}

#include <errno.h>
#include <stdio.h>

// The destination check must be part of the same operation as the move.
int noltz_move_new(const unsigned char *src, size_t src_len, const unsigned char *dst, size_t dst_len) {
    char from[MAXPATHLEN], to[MAXPATHLEN];
    if (src_len >= sizeof from || dst_len >= sizeof to) return ENAMETOOLONG;
    if (memchr(src, 0, src_len) || memchr(dst, 0, dst_len)) return EINVAL;
    memcpy(from, src, src_len);
    memcpy(to, dst, dst_len);
    from[src_len] = to[dst_len] = 0;
    return renamex_np(from, to, RENAME_EXCL) == 0 ? 0 : errno;
}
