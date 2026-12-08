# Winter Whispers 2026 — Infonix Solutions

This is the original single-file website separated into maintainable files without redesigning its HTML, CSS, JavaScript, calendar content, or front-end interactions.

## Folder structure

```text
Winter_Whispers_Static/
├── index.html
├── netlify.toml
├── vercel.json
├── README.md
└── assets/
    ├── css/
    │   └── styles.css
    ├── js/
    │   └── script.js
    └── images/
        ├── image-01.jpg
        └── ...
```

## Run locally

Open `index.html` in a browser, or use VS Code Live Server. For a local HTTP server with Python:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Deploy on Netlify

1. Push the contents of this folder to a GitHub repository, or drag this folder into Netlify's manual deploy area.
2. Set **Base directory** to `/` (or leave it blank).
3. Set **Build command** to blank.
4. Set **Publish directory** to `.`.
5. Deploy.

## Deploy on Vercel

1. Import the GitHub repository in Vercel.
2. Choose **Other** as the framework preset.
3. Leave the build command blank.
4. Set the output directory to `.`.
5. Deploy.

## Event buttons (View uploads / Add uploads) — works in all environments

The event buttons originally relied on the claude.ai-only `window.claude` API. `assets/js/storage-adapter.js` now provides a compatible API using standard browser features, so the buttons work on Netlify, Vercel, GitHub Pages, Live Server, a local file, or any other host.

- On claude.ai the adapter does nothing and the original shared database is used.
- Everywhere else, text, captions, quiz details and uploaded photos/videos are saved in the visitor's own browser (localStorage + IndexedDB). They persist on that browser, but are not shared between different visitors or devices.
- To share uploads between everyone, a hosted backend (for example Firebase, Supabase or Cloudinary) would need to be connected in place of the adapter's local storage.

## External resources

The page loads Google Fonts and GSAP libraries from their public CDNs, so an internet connection is needed for those resources.
