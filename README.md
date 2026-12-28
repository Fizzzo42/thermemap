# ThermeMap — Swiss & Border Thermal Baths Map

An interactive, map-first web guide to **62 thermal, mineral, and brine baths** across **Switzerland (44)** plus popular nearby cross-border thermal baths in **Germany (11)**, **Austria (2)**, and **Italy (5)**.

Live at: **[thermemap.coolsolutions.ch](https://thermemap.coolsolutions.ch)**

## Features
- **Interactive Leaflet Map** with color-coded Google rating pill markers and instant hover verdicts.
- **Fast Filtering:** Search by name/town/canton, filter by country (`CH`, `DE`, `AT`, `IT`), minimum Google rating (`4.4+`, `4.6+`), max adult entry price in CHF (`≤ 30`, `≤ 45`, `≤ 60`), and features (*Mountain View*, *Outdoor Pool*, *Natural Spring*, *Sauna*, *Quiet / Serene*, *Family / Slides*, *Iconic Design*).
- **Easy-to-Digest Detail Cards:** Honest *"Why visit"* takeaway, adult entry price (with EUR → CHF conversion for border baths), water temperature, water type, vibe, highlights, distance & approximate drive time from Zurich (or your GPS location via *Near me*), plus direct links to the official German/English site and Google Maps.
- **Mobile-First:** Clean bottom sheet & collapsible filter bar tuned for iPhone (390×844) and desktop.

## Data Verification
All entries in `public/data/baths.json` were compiled from Swiss bath directories (`badi-info.ch`, official bath websites) and verified with OpenStreetMap Nominatim / Google Maps coordinates, real Google ratings & review counts where available (unverified ratings are left `null` rather than guessed), and live URL checks.

## Local Development & Deployment
No secrets are required to run or build locally.

```bash
# Serve locally
npx serve public

# Validate dataset & check URLs
node scripts/validate_data.mjs

# Deploy to Cloudflare Workers (requires Cloudflare Wrangler auth)
npx wrangler deploy
```
