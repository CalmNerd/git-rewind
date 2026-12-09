The design system the story is built on: the Wrapped '26 study (tokens.css, bundle.css, bundle.js), copied from the
project's design-language folder. It uses Archivo and Figtree from Google Fonts.

One change from the original: `loop()` in bundle.js skips frames for pages that are off screen in the pager
(`.is-above`, `.is-below` or `[hidden]`), so a 14-page story runs one field animation at a time. Search for
`git-rewind` to find it.
