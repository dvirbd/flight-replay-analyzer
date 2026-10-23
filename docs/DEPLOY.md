# Publish to GitHub / פרסום ב־GitHub

## 1. Create a repository

1. Visit https://github.com/new
2. Name it `flight-replay-analyzer` (or your preferred name).
3. Choose **Private** initially if you want to review code and data before publishing.
4. Leave the `Initialize with README`, `.gitignore` and license checkboxes **unchecked**; the project includes its own files.

## 2. Push local Git history

```bash
git remote add origin https://github.com/YOUR_USERNAME/flight-replay-analyzer.git
git push -u origin main
git push origin v1.0.0
```

Use GitHub Desktop instead if you prefer not to work in a terminal.

## 3. Optional hosted website (GitHub Pages)

A public repository can be published as a static site through Settings → Pages → Build and deployment → Deploy from a branch → `main` → `/(root)` → Save.

The URL is generally:

`https://YOUR_USERNAME.github.io/flight-replay-analyzer/`

GitHub Pages eligibility for private repositories depends on your GitHub plan; check the current GitHub Pages settings if you want a private site. **The site URL is not live until publishing succeeds.**

## 4. Typical update workflow

```bash
git checkout -b feature/my-change
# edit, test and commit
git push -u origin feature/my-change
# Open a pull request on GitHub and merge into main
```

Do not upload real flight recordings unless you explicitly intend to share them.
