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

## Shared live database (everyone sees everyone's uploads)

Uploads, captions, descriptions and quiz details are stored in one online **Supabase** project (free plan is enough), so a photo or video uploaded on any phone or laptop appears for every visitor within a few seconds. All buttons (View uploads, Add uploads, Edit, Delete, Save description, Save quiz) work for everyone.

### One-time setup (about 5 minutes)

1. Create a free project at https://supabase.com (New project; keep the default region closest to your team).
2. Open **SQL Editor > New query**, paste the whole of `supabase-setup.sql`, and press **Run**. This creates the data table and a public `ww-media` storage bucket.
3. Open **Project Settings > API** and copy the **Project URL** and the **anon / publishable key**.
4. Paste them into `assets/js/config.js`:
   ```js
   window.WW_CONFIG = {
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: 'your-anon-or-publishable-key'
   };
   ```
5. Deploy the folder as described above (Netlify / Vercel). Then open `https://YOUR-SITE/status.html`: it tests the database, the file storage and the public links and shows PASS or FAIL with the exact fix.
6. (Re-run `supabase-setup.sql` any time; it is safe to run again.)  Open the site on two different devices and upload from one: it appears on the other.

While `config.js` is empty, the site falls back to device-only storage and shows a red warning bar at the bottom, so a missing connection is never silent.

### Good to know

- The anon key is designed to be public. The setup lets anyone who opens the site add, edit and delete uploads, which matches the "everyone can upload, view, edit and delete" requirement. Share the site link only with your team.
- Maximum file size is 50 MB on the Supabase free plan (the page itself limits uploads to 32 MB). Free storage is 1 GB; for many videos, compress them first or upgrade the plan.
- The quiz "correct answer" field is saved in the same open database; it is hidden on the page until "Publish the answer" is ticked, but it is not cryptographically secret.
- Updates appear automatically about every 4 seconds while the page is open, and instantly when a tab is reopened.

## External resources

The page loads Google Fonts and GSAP libraries from their public CDNs, so an internet connection is needed for those resources.
