# Clean Green Guam, version 2 (Scalority)

Open `site/index.html` in a browser. No install, no server.

## Files
- `site/` the finished website. Upload its contents to any host.
- `OWNER-CONFIRM.md` facts and files still needed from Clean Green Guam.
- `gen/build.mjs` optional page generator (needs only Node). Edit copy and data there, run `node gen/build.mjs`, and `site/` is rewritten.
- `gen/site.src.css` the stylesheet source. The build inlines the fonts into `site/assets/css/site.css`.
- `data/` spec tables, NSF results, photo captions, site details (`site.json`).

## Notes for Sedo
The quote form sends one JSON POST to `formEndpoint` in `data/site.json`. The contract is documented at the top of `site/assets/js/form.js`. Until the endpoint is set, opening the site from disk or localhost shows a demo success message, and a live site shows a failure message with phone and email.
