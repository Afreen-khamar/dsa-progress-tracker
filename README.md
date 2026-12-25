# DSA Progress Tracker

A personal dashboard for logging solved data-structures and algorithms problems. It runs entirely in the browser. There is no account, server, or database.

Subtitle: **My coding journey, one problem at a time.**

## Features

- Dashboard with total solved, Easy / Medium / Hard counts, favorites, and active days
- Recent problems, a 14-day activity chart, difficulty bars, and a month calendar
- Add, edit, and delete problems, with a confirmation step before delete
- Day-wise history grouped by the real date you saved, newest day first
- Expand and collapse each day, then open a problem for its full details
- Solution viewer with a Copy Solution button
- Favorites, marked with a star and kept after refresh
- Search by name, plus filters for difficulty, DSA pattern, and favorites
- JSON export and import so you can back up or restore the list
- Empty state, form validation, and success / error messages

## Technologies used

- HTML5
- CSS3
- Vanilla JavaScript
- `localStorage` in the browser

No frameworks, build step, or external APIs.

## How to run locally

Open the project folder and use any one of these:

1. **Double-click `index.html`.** It opens in your default browser.
2. **Live Server in VS Code or Cursor.** Right-click `index.html` and choose **Open with Live Server**.
3. **A tiny local server.** From this folder run:

```bash
python -m http.server 5500
```

Then visit `http://localhost:5500`.

Copy Solution is most reliable with Live Server or `localhost`. Some browsers block clipboard access on `file://` pages. The app still tries a fallback copy.

## How localStorage works

Every problem is one object in an array. The array is stored under this key:

```text
dsaProgressTracker.problems
```

Each problem has a unique `id`, name, optional LeetCode URL, difficulty, DSA pattern, date solved (`YYYY-MM-DD`), solution text, favorite flag, optional note, and timestamps.

On startup the script **only reads** that key. It does not write during load, so opening or refreshing the page does not replace your list. A write happens only when you add, edit, delete, star, or import.

You can inspect the raw JSON in browser developer tools under **Application → Local Storage**.

Export downloads a file like `dsa-progress-tracker-2026-12-25.json`:

```json
{
  "app": "DSA Progress Tracker",
  "version": 1,
  "exportedAt": "2026-12-25T00:00:00.000Z",
  "problems": []
}
```

Import accepts that file or a plain array. **Merge** keeps current problems and updates ones that share an id. **Replace** deletes the current list in this browser and uses the file. Both choices are buttons, so a file selection alone does not change data.

Storage is private to this browser and this site origin. Clearing site data, or using another browser, will not show the same list unless you import a backup. There is a practical size limit (usually about 5 MB). The importer rejects files larger than 5 MB.

Day numbers start at Day 1 on your earliest saved date. The history list still shows the newest date first.

## Project structure

```text
dsa-progress-tracker/
  index.html   Page structure: sidebar, dashboard, history, dialogs
  style.css    Dark theme, layout, cards, and responsive rules
  script.js    Data, rendering, and events
  README.md    This file
```

Useful functions in `script.js`:

| Function | What it does |
| --- | --- |
| `init` | Reads storage, fills dropdowns, and draws the first screen |
| `loadProblems` / `saveProblems` | Read and write the problem array |
| `renderAll` | Refreshes every count, list, chart, and calendar |
| `renderHistory` | Groups problems by date |
| `openForm` | Opens a blank form or an existing problem for editing |
| `applyImport` | Merges or replaces data from a JSON file |

The pattern list lives in the `PATTERNS` array near the top of `script.js`. That array fills the dropdowns.

## Future improvements

- A daily streak and a weekly goal
- Review reminders for older problems
- Syntax highlighting in the solution viewer
- More than one pattern tag per problem
- Optional sync across devices, still with a JSON backup as the source of truth
