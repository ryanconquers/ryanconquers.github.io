# Aryan Yadav's portfolio

A plain static website: no frameworks and no build step.

- `index.html` is the home page, and `about.html` is the about page.
- `work/` has one page for each project.
- `regime/` is the Regime Engine. Its source is the `frontend` folder in the Quantified-Beta repository, so change it there and copy it here.
- `images/` has the app screens and charts.
- `style.css` holds the look of every page. The colours are at the top.
- `motion.js` makes things slide and fade in as you scroll.
- `dancer.js` has the dancer and the five beats on the home page. Change the x marks at the top to make your own beat.
- `servers.js` runs the moving blocks on the Cloud Optimus page.
- `climate.js` draws the interactive chart on the climate page.

To see it on your computer, open `index.html` in a browser.

After changing `style.css` or a `.js` file, raise the number after `?v=` in every page. Browsers keep old copies of files, and a new number makes them fetch the new ones.
