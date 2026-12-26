# techblueprint

Source for the techblueprint blog, built with [Astro](https://astro.build).

## Develop

Needs Node 22.23.4 or newer.

```sh
npm install
npm run dev      # http://localhost:4321, drafts included
npm run check    # type-check
npm run build    # static site in dist/, drafts excluded
```

## Write a post

Add a `.md` or `.mdx` file to `src/content/blog/`. The filename becomes the URL: `my-post.md` is served at `/blog/my-post/`.

```yaml
---
title: My post
description: One sentence, shown in lists and link previews.
pubDate: 2026-12-26
tags: [architecture, web]   # optional; lowercase, hyphenated
updatedDate: 2027-01-05     # optional
heroImage: ./my-image.jpg   # optional; relative to the post
draft: true                 # optional; hides the post from builds
---
```

The site name, tagline and links are in `src/consts.ts`. The book list is in `src/books.ts`.

## Design

- Colors and fonts are theme tokens in `src/styles/global.css`. Use them through Tailwind (`text-muted`, `bg-surface`, `font-body`): each color already handles light and dark.
- Fonts: Source Serif 4 inside posts, Bricolage Grotesque everywhere else, JetBrains Mono for code. Text styles are the `type-*` utilities in `global.css`. The fonts are configured in `astro.config.mjs`, downloaded at build time and served from the site, so an uncached build needs internet access.
- Interaction ideas (arrow cards, posts by year, the theme toggle) are inspired by [Astro Nano](https://github.com/markhorn-dev/astro-nano) by Mark Horn.

## Deploy

`dist/` is plain static files, so any static host works. Set the public address when building, because canonical links, RSS and the sitemap depend on it:

```sh
SITE_URL=https://your-domain.example npm run build
```

The site expects to be served from the root of its domain.
