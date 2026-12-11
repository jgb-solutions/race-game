# Race brand files

Everything here except `icon.svg`, `logo.svg` and this README is generated: replace the sources, then run `bun run brand:assets` in `apps/web` and commit what it writes. Never edit a generated file by hand.

## Sources

- `icon.svg`: the Race mark, square: a race-red tile with an ink outline, cream speed lines and a sun-yellow chevron. It is drawn simply enough to stay readable at 16 px, so the favicon, the header logo, the app icons and the profile pictures are all this one file. The site's theme picker never changes it.
- `logo.svg` (optional): the full logo. Without it, the logo is the mark beside the site name.
- Colours: `BRAND` in `apps/web/scripts/brand-assets.ts`, from the default Paddock theme in `apps/web/src/styles/globals.css`: cream `#fff9e9`, ink `#30234b`, race red `#cf3320`, sun yellow `#ffd94b`.
- Font: Fredoka (bold) for the wordmark and Nunito for body text, the site's own fonts. The logo SVGs name Fredoka but don't embed it: use the PNGs where Fredoka isn't installed.

## Which file goes where

| File                           | Use                                                                                |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `logo-on-dark.svg` / `.png`    | Dark backgrounds: the site, dark slides, press kits                                |
| `logo-on-light.svg` / `.png`   | Light backgrounds: documents, light slides                                         |
| `icon-1024.png`                | App stores, anywhere a large square mark is needed                                 |
| `profile-400.png`              | Profile pictures (X, Facebook, LinkedIn, Instagram, TikTok…)                       |
| `profile-1080.png`             | Profile pictures where a larger one is accepted (YouTube, Pinterest)               |
| `post-1080.png`                | A square launch post                                                               |
| `share-1200x630.png`           | Link previews; the same image is the site's default, `apps/web/public/og/home.png` |
| `linkedin-banner-1128x191.png` | LinkedIn page cover (rendered at 2×)                                               |
| `x-header-1500x500.png`        | X header                                                                           |
| `facebook-cover-1640x624.png`  | Facebook page cover                                                                |
| `youtube-banner-2560x1440.png` | YouTube channel banner (text inside the 1546×423 safe area)                        |

The website's own icons (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `site.webmanifest`) are written into `apps/web/public` by the same script.
