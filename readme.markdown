Source code for [sergio.moura.ca](https://sergio.moura.ca)

- Posts live in `content/blog/`. The file name becomes the address: `my-post.md` is `/blog/my-post/`.
- Pages live in `content/`. The home page text and menu are in `profile.json`.
- Every post needs a `title`, `description` and `date`. Add `draft: true` to hide one, or `image: /my-image.png` for its own preview image.

```bash
npm install
npm run build     # writes public/
npm run drafts    # same, with drafts included
npm run publish   # builds, checks that no live file would be lost, then runs surge
```

Surge replaces the whole site on every publish. The NFL page and `public/calendars/` must be in `public/` first, and `npm run publish` stops if they aren't.
