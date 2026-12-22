# My journal

A ruled notebook with three sections: Daily update, Little wins and Manifestation. It runs entirely in the browser.
Pages are saved on the device first, then copied to a "My journal" folder in the owner's own Google Drive.
There is no server, and no journal entries are stored in this repository.

- `index.html`, `app.js`: the notebook
- `sync.js`: storage on the device and Google Drive syncing
- `sw.js`: lets it open offline. After changing any file, raise the number in `VERSION`.
