# Overhead (working title): prototype

Climate outreach website for a Senior Honours public engagement project: a world map of flights with CO2 estimates, a daily guessing game, and a letter builder for writing to your MP.

**Everything in this prototype runs on sample data and placeholder emission figures.**

## Run it locally

Browsers block a page opened straight from disk from loading its data files, so serve the `site` folder:

```
cd site
python -m http.server 8000
```

Then open http://localhost:8000.

## What's where

| Path | What it is |
|---|---|
| `site/index.html` | The page: layout and styles for all four sections |
| `site/js/model.js` | The CO2 model, aircraft types and airports. **All placeholder numbers live here.** Shared by the map and the game. |
| `site/js/app.js` | Map, game, letter builder and page routing |
| `site/data/flights.json` | 389 made-up sample flights on every inhabited continent |
| `site/data/puzzles.json` | 12 hand-picked daily puzzles, each with a "lesson" |
| `site/vendor/` | d3 7.9.2, topojson-client and the world map (Natural Earth via world-atlas), kept locally so the site works offline |
| `scripts/make_sample_data.js` | Regenerates the sample data: `node scripts/make_sample_data.js` |
| `scripts/fetch_flights.py` | Starting point for fetching live data from OpenSky |
| `scripts/fetch_trains.py` | Trains by timetable: downloads open railway timetables and works out every train (daily, `trains.yml`) |
| `scripts/build_trainlines.py` | Railway lines and estimated trains per country, for everywhere else (`site/data/trainlines.json`) |
| `scripts/build_places.py` | Towns and cities for the journey planner (`site/data/places.json`) |
| `scripts/hand_timetables.py` | Trains for countries with no open timetable, read by hand from web pages; check now and then |
| `scripts/build_contours.py` | Contour lines for each country (`contours.yml` runs it; only needed if the script changes) |
| `.github/workflows/update.yml` | Ten-minute scheduled fetch and GitHub Pages deploy, for later |

## The CO2 model

```
CO2 (t) = 3.16 × (LTO fuel + fuel burn per km × great-circle distance) / 1000
```

Split per passenger with a load factor (airliners), a typical passenger count (private jets), or per tonne of cargo (freighters). Before launch, replace the `PLACEHOLDER` values in `model.js` with the ICAO Carbon Emissions Calculator method and cited UK figures, and decide whether to include non-CO2 effects.

## Open decisions

1. **Live data has no destinations.** OpenSky state vectors give position and heading, not where a plane is going or what type it is. Either show CO2 per hour of flight, or find a route source by callsign.
2. **Map crowding over Europe.** Planes overlap at world scale. Options: cluster at low zoom, or open the map zoomed on Europe.
3. **Game format.** The interim report describes guessing start country, end country and transport mode; this prototype shows the origin and asks for destination airport and aircraft.
4. **Evaluation.** Letter copies and game plays are only counted in the visitor's browser. A privacy-friendly counter is needed to measure the project targets.
