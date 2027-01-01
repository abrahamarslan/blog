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
tags: [design, risk management] # optional; the same as typing #design in the text
number: 2                   # optional; shows as TB-002. Never reuse one
revisions:                  # optional; corrections, oldest first
  - date: 2027-01-05
    change: What changed, in a sentence.
heroImage: ./my-image.jpg   # optional; relative to the post
draft: true                 # optional; hides the post from builds
---
```

### Hashtags

Type `#design` anywhere in a post, a paper or a book's review, and it links to `/tags/design/`, which lists everything with that hashtag. Listing it under `tags` in the settings does the same without showing it in the text.

- Capitals don't matter, and `#risk_management`, `#risk-management` and `risk management` are the same one.
- Headings, code, links and formulas are left alone, and so are `#1` and colors such as `#fff`.
- `\#design` keeps that word plain in the whole file. In quoted settings, YAML needs `\\#design`.

### Diagrams

Write what's connected to what in [D2](https://d2lang.com/tour/intro/), and [astro-d2](https://astro-d2.vercel.app) draws it at build time. There's no D2 program to install.

````md
```d2 title="How a letter gets out"
direction: right
Reader -> Page: types an address
Page -> Worker {class: accent}
Worker.class: solid
```
````

Colors and fonts are the site's, in both themes. The classes are `solid`, `accent`, `quiet` and `later`. A diagram that goes sideways is drawn again going down, for phones and when it's too wide for the page. After the title you can add `note="…"`, `sketch`, `layout=dagre` or `src=./file.d2`. `DIAGRAMS` in `src/consts.ts` has the settings for all of them. The code is in `src/lib/diagrams.ts`.

### Charts

Write a small table, and [TanStack Charts](https://tanstack.com/charts/latest) draws it at build time:

````md
```chart title="How long a build takes" unit="s"
Month | Before | After
Jan 2026 | 41 | 41
Feb 2026 | 44 | 30
Mar 2026 | 47 | 18

= 30 | Our limit
@ Feb 2026 | Caching
```
````

Dates and numbers down the side make lines, and names make bars. `type=` can be `line`, `area`, `bars`, `columns`, `stack` or `dots`. `highlight="…"` picks out one, `note="…"` says where the numbers come from, `=` draws a line across and `@` marks a date. The browser only loads the chart code when a chart comes near. `CHARTS.live` in `src/consts.ts` turns that off and leaves the drawing. The code is in `src/lib/charts.ts`, `chart-read.ts` and `chart-define.ts`.

The number on a diagram, chart or recipe table copies a link to it. A chart's table has a Copy button that pastes into a spreadsheet.

### Recipe tables

For a process where things join in along the way. What goes in is on the left, and each step stands beside everything it uses. Name what goes into each step, and the rows and columns are worked out:

````md
```recipe title="Brownies"
! Heat the oven | 175 °C

melt | low heat
+ Butter | 115 g
+ Chocolate | 115 g
> Low, because chocolate burns before it looks burnt.

beat
+ melt
+ Sugar | 200 g
```
````

A step starts after an empty line. `+` is something that goes into it, or an earlier step by its name. `>` says why, `!` is for before you start, and ` | ` sets off a detail. A mistake shows on the page while you write and stops the build. `RECIPES` in `src/consts.ts` turns off ticking things off. The code is in `src/lib/recipes.ts`.

The site name, tagline and links are in `src/consts.ts`.

## Add a paper

Create a Markdown file in `src/content/papers/`. The filename becomes the URL, and a PDF goes in `public/papers/`:

```yaml
---
ref: RP-01
title: The full title
description: The main finding, in one sentence.
kind: conference # thesis, conference, journal, preprint, report or note
venue: Where it was published
pubDate: 2027-01-09
pdf: my-paper.pdf
draft: true
---
```

`src/content.config.ts` lists the rest: abstract, stages, claims, results, limits, publisher, DOI and so on. Any part you leave out is left off the page. Citations (BibTeX, RIS, IEEE, APA), the tags Google Scholar reads, and the share image are generated.

## Add a book

Create a Markdown file in `src/content/books/`. Only `ref`, `title` and `status` are needed, so a queued book takes four lines:

```yaml
---
ref: BK-08
title: The title
authors: [Its Author]
status: queued # essential, recommended, selective, read, reading, queued or dnf
---
```

Once you've read it, add `score`, `finished`, `take`, `notes` and a `pubDate`, and write what it changed under the settings. The book then gets its own page. `src/content.config.ts` lists the rest, and anything you leave out is left off the page. The cover is drawn from the title and page count, unless you give it a `cover` image. An ISBN with a mistake in it stops the build.

## Add a picture

```sh
npm run picture -- ~/Photos/IMG_2041.jpg --title "Canal at dusk"
```

This puts a smaller copy in `assets/images/` and writes `src/content/images/canal-at-dusk.md`, with the date and the camera filled in. Say what's in the picture under `alt`, take out `draft`, and it's in the gallery at `/images/` with a page of its own.

- Your camera stores the exact place inside the photo. The command takes that out and shows it in the terminal, rounded, to add as `at` if you want it on the globe. A photo that still has it stops the build.
- Show it in a post, a paper or a book's review with `![[canal-at-dusk]]` on its own line, or `![[canal-at-dusk|Another caption]]`. Several on one line become one figure (Fig 2a, 2b and so on), all at the same height, whatever their shapes. If they don't fit, they slide. In `.astro` and `.mdx` pages, use `<Figure name="canal-at-dusk" />`.
- A picture that's only for one post is ordinary Markdown: `![What's in it](./sketch.jpg "The caption")`.
- Hashtags work in captions. Put quotes around the caption, or YAML drops everything after the `#`.
- `src/content.config.ts` lists the rest: sets, credits, tags on people and things, before and after, a scale to measure with. While the site runs on your computer, an open picture has a **Copy a mark** button that writes a tag's position for you.
- `IMAGES` in `src/consts.ts` turns off the parts you don't want, such as the globe.

The globe is drawn in the browser from [Natural Earth](https://www.naturalearthdata.com/)'s public domain maps, in `src/data/globe.json`. No map service is involved.

## Links

Rest a mouse on a link in a post, a paper or a review, and a small card says where it goes. There's nothing to do for links inside the site.

For other sites, the title, a sentence and a picture are collected while the dev server runs, or around a build, and kept in `src/data/links.json` and `assets/links/`. Commit them with the post. A reader's browser never asks the other site for anything, and the cards load after everything else on the page.

- To change what a card says, edit it in `src/data/links.json`. It stays as you wrote it. `false` in place of an entry means no card.
- Links in posts are read from the files. The rest, such as a profile in `src/consts.ts`, are read from the finished page, so open that page in the dev server once, or build twice.
- The words for the site's own pages (Posts, Books, About and so on) are in `src/lib/pages.ts`, for the page and its card.
- Some sites refuse. The dev server says which, and you can write that card yourself.
- `npm run links`, after a build, tries the failed ones again and forgets links you no longer use.
- `LINK_CARDS` in `src/consts.ts` turns the cards off, leaves out pictures, or changes how long the mouse has to rest.

## Quotes from a source

For a book, a paper, a talk or a page. One quote is a single sheet, and several are a stack to go through, with a ruler that's drawn to the length of the book:

````md
```quotes title="Walden" by="Henry David Thoreau" edition="First edition, 1854" pages=357
p. 35 | Economy
> The cost of a thing is ==the amount of what I will call life== which is required to be exchanged for it.
+ Swap *life* for *attention* and this is about adding a feature.

p. 110 | Reading
> Books must be read as deliberately and reservedly as they were written.
```
````

- The line above a quote says where it's from, in any order, with ` | ` between: a page (`p. 35`, `pp. 154–155`, `p. 6 of 14`), a time (`34:18`), `*the work*`, `by somebody`, a link, and anything else is the chapter.
- `>` is what they said, `+` is your note, and `==these words==` are what the note is about. An empty line starts the next quote.
- `book=mottled-dawn` takes the title, author, edition and pages from that file in `src/content/books`, and links to the review.
- Swipe the stack, drag it with a mouse, press the arrows, or drag along the ruler. With a mouse, words are still for selecting, and a quick flick across them turns the sheet.
- `look=list` and `notes=open` change one block. `QUOTES` in `src/consts.ts` changes all of them.
- A mistake shows on the page while you write, and stops the build.

## Posts from X

Paste a post's address on a line of its own, and it becomes a card. A word in place of the address picks another look:

```md
https://x.com/CIA/status/474971393852182528

[quiet](https://x.com/MarsCuriosity/status/232348380431544320)
```

The looks are `card`, `quiet`, `big`, `tape`, `margin`, `thread` and `row`. A `thread` is one person's posts down a line, and a `row` is several people's side by side, to slide through. For both, write one line for each post, with no empty line between them. `[answering](…)` on the line above a post shows what it was a reply to, and `![What's in it](./photo.jpg)` on the line below adds a picture. In a sentence, a post stays an ordinary link. In `.astro` pages, use `<XPost url="…" look="quiet" />`.

- Under a post, a line that starts with `Translation:` gives its words in English, and one that starts with `Note:` is what you make of it. Notes are folded, unless `X_POSTS` says otherwise.
- The dev server asks X once for the words, name and date, and keeps them in `src/data/x.json`. Commit it with the post. A reader's browser never asks X for anything.
- X doesn't give out faces or pictures. Save a face as `assets/x/theirname.jpg`, named after their @name, or it's a letter.
- `npm run links` asks if the posts are still there. A deleted one of yours stays with a note, and someone else's is taken off the page. `X_POSTS` in `src/consts.ts` changes that.
- The looks are in `src/lib/x.ts` and `src/styles/x.css`. The ruler and the notes are shared with quotes, in `src/lib/sheets.ts`, `src/styles/sheets.css` and `src/scripts/along.ts`.

## Talks and slides

Create a Markdown file in `src/content/talks/`. The filename becomes the URL:

```md
---
title: Software that works when the network doesn't
description: What eight hours without signal teaches you about design.
pubDate: 2026-10-20        # when the page went up
ref: TK-01                 # never reuse one
kind: talk                 # or paper, keynote, workshop, panel, podcast
minutes: 45
given:                     # each time you gave it, or will
  - { event: GDG Systems Meetup, place: Ahmedabad, date: 2026-10-18 }
slides: offline            # src/content/slides/offline.yaml, or a PDF such as /talks/offline.pdf
paper: /papers/offline.pdf
recording:
  url: https://www.youtube.com/watch?v=...
  parts:
    - { at: "4:20", name: Who is right first, slide: 2 }
questions:
  - { q: What if the server is down for a day?, a: The phone keeps the orders. }
---

What it's about, in Markdown.
```

- `title`, `description`, `pubDate`, `ref` and one `given` are needed. What's left out is left off the page.
- A date in the future puts the talk at the top of `/talks/`, with a calendar file. After that day it joins the list without a new build.
- A deck is a `.yaml` or `.json` file in `src/content/slides/`. `src/lib/slides.ts` says what each layout holds. A PDF goes in `public/talks/` or `public/papers/`.
- `[slides](offline "Offline first")` on a line of its own puts a deck in any post, paper or review, and `[slides](/talks/offline.pdf)` a PDF. In `.astro` pages, use `<Deck source="offline" />`.
- PDFs are read while the site is built, for the shape of each page and a picture of the first one. The reader, [PDF.js](https://mozilla.github.io/pdf.js/), only loads when someone uses a PDF.
- `SLIDES` and `TALKS` in `src/consts.ts` have the settings. The code is in `src/lib/deck.ts`, `src/styles/deck.css`, `src/scripts/deck.ts` and `src/scripts/rehearse.ts`.

## Videos

Paste a YouTube address on a line of its own, and it becomes a player. A file of your own needs a word in place of the address, and the title after it:

```md
https://www.youtube.com/watch?v=aqz-KE-bpKQ
0:00 The meadow
0:48 Butterflies
Note 1:05: Watch the eyes here.

[video](/videos/page-split.mp4 "How a page splits")

You can [watch the split](#0:45) again.
```

- The words are `video`, `loop` (a few seconds, silent, over and over), `sound` and `series` (several, on lines right under each other). In a sentence, an address stays an ordinary link. In `.astro` pages, use `<Video url="…" />`.
- A line under it that starts with a time is a chapter. `Note 1:05:` is what you make of that moment, and `Note:` of all of it. `Title:` replaces its own title. A link to `#0:45` plays that moment in the video above it.
- `npm run video -- recording.mov --title "How a page splits"` makes a smaller copy in `public/videos/`, a first picture, and small pictures for the ruler. Add `--loop` for a loop. It needs ffmpeg. Files over about 25 MB are better on YouTube, or at an address of their own.
- Captions go beside it as `page-split.vtt`, or `page-split.ur.vtt` for another language. What's said then shows under the video. For one on YouTube, `public/videos/ITS-ID.vtt` does the same.
- The dev server asks YouTube once for the title, length and picture, and keeps them in `src/data/videos.json` and `assets/videos/`. Commit both with the post. A reader's browser asks YouTube for nothing until they press play.
- `npm run links` asks if the videos are still there. `VIDEOS` in `src/consts.ts` has the settings.
- The player is [Video.js](https://videojs.org) 10, which is only loaded when someone reaches for a video. The code is in `src/lib/videos.ts`, `src/styles/video.css`, `src/scripts/video.ts` and `src/scripts/video-player.ts`.

## Design

- Colors and fonts are theme tokens in `src/styles/tokens.css`. Use them through Tailwind (`text-muted`, `bg-surface`, `font-body`): each color already handles light and dark.
- Fonts: Source Serif 4 inside posts, Bricolage Grotesque everywhere else, JetBrains Mono for code. Bricolage is also for anything you press, and JetBrains for facts such as dates, numbers and hashtags. There are six text sizes, `--t-fact` to `--t-title`, and three weights: 400, 600 and 700. Text styles are the `type-*` utilities in `global.css`. Icons are Lucide, 16px beside a word and 20px alone. An arrow goes to a page, and a chevron slides or opens something on this one. The fonts are configured in `astro.config.mjs`, downloaded at build time and served from the site, so an uncached build needs internet access.
- Highlights, quotes, margin notes, diagrams, decision tables and the title block are the `bp-*` classes in `src/styles/blueprint.css`. `src/scripts/blueprint.js` adds their interactive parts; without it they still read as finished. Code fences accept `title="file.ts"` and `{2,5-7}` to mark lines.
- The theme switch works like a lamp: light spreads from it, and draws back in when it goes dark. `src/scripts/theme.ts` moves it.
- Cursors are in `src/styles/cursors.css`. Always give a fallback: `cursor: var(--cur-sight, pointer)`. Touch screens and high-contrast settings use the system's own.
- Footnotes are plain Markdown: `[^name]` in the text, `[^name]: The footnote.` at the end. The design is in `src/styles/blueprint.css`.
- The section navigator is made from a post's `##` headings, when there are at least three sections. For an essay with no visible headings, put `<h2 class="bp-stop">Name</h2>` on its own line where each section starts. It doesn't show in the text.
- Formulas are LaTeX: `$x^2$` in a sentence, or `$$` on the lines above and below to set one apart. Add `\label{eq:name}` to number it and `$\eqref{eq:name}$` to link to it. KaTeX draws them during the build, and a formula that doesn't work stops the build. Prices like $10 to $50 are left alone, but write `\$10` when there's a formula in the same paragraph. In a book's settings, `$x^2$` works too. The code is in `src/lib/math.ts`.
- Choose the navigator's look with `SECTION_NAV` in `src/consts.ts`: `scale`, `elevation` or `off`. One post can differ with `sectionNav: elevation` at the top of its file.
- The top menu says where you are on the left and where you can go on the right, and Index opens all of it. Sections are listed in `src/lib/menu.ts`, each with an icon in `src/components/Header.astro`. `MENU` in `src/consts.ts` picks the words that stay in sight. Three fit a phone.
- Choose the footer with `FOOTER` in `src/consts.ts`: `open`, `row`, `sheet`, `drawn`, `dot` or `index`.
- The squared paper in the margins is in `src/styles/sheet.css`. Turn it off with `SHEET_GRID` in `src/consts.ts`. One square is 1/24 of the text column, so keep the two in step.
- Sound is off until a reader presses the speaker in the footer. `SOUND` in `src/consts.ts` sets the volume or removes it, and `SOUNDS` chooses what each action plays, or `false` for silence. The sounds are made in `src/scripts/sounds.ts`, with no audio files.
- `HOTKEYS` in `src/consts.ts` holds every keyboard shortcut. Change a key or set it to `false`, and `npm run check` finds typing mistakes. [TanStack Hotkeys](https://tanstack.com/hotkeys/latest) listens for them, in `src/scripts/hotkeys-engine.ts`. Press `?` on the site for the list.
- `Z` shows a page at half size and `Shift + Z` fits all of it on the screen, with a button for each section. Click a spot to land on it, or a section's name for its start. `SCALE` turns that off, or only its button in the footer.
- There are three easter eggs: `src/scripts/blue-sheet.ts`, `src/scripts/plotter.ts` and the page `/wall/`. `PLOTTER` in `src/consts.ts` turns the second one off or changes how long each drawing stays. `WALL` has the third one's settings.
- Interaction ideas (arrow cards, posts by year, the theme toggle) are inspired by [Astro Nano](https://github.com/markhorn-dev/astro-nano) by Mark Horn.

## Speed

- `global.css` is on every page, so it only holds what most pages use. The styles for papers, books and pictures are imported by the pages that need them.
- Parts most readers never open, such as the picture viewer, the plotter and the list of shortcuts, bring their own styles when they load: `import css from '….css?inline'` and `wear(css)`.
- While the mouse is on a link, the browser gets that page ready, so it opens at once. `NEXT_PAGE_READY` in `src/consts.ts` turns that off.

## Sharing and feeds

- Every post gets its own 1200×630 card for shared links, drawn when the site is built by `src/lib/card.ts`. A post with a `heroImage` uses that instead, and all other pages share one card.
- The title block's last row shares a post, and selecting words in a post offers a link that opens at those words. Both are in `src/scripts/share.ts`. They're plain links, with no scripts from other sites.
- `/rss.xml` is the feed. `/rss/` explains it to people, and `public/rss.css` tidies the feed itself for anyone who opens it in a browser. It isn't an XSL stylesheet because browsers are dropping XSLT.

## Pages that aren't there

The 404 page is the missing page as a draft: its outline in pencil, with a heading made from the address, and parts that can be inked in. `src/scripts/closest.ts` finds the nearest real addresses, which are above the drawing.

For a page that isn't ready, there's a street with an empty lot and a building going up on it. Every section is a building, everything in it lights a window, and the sun is a theme switch. The buildings are in `src/lib/street.ts`.

```astro
<Base title="Projects" index={false}>
	<UnderConstruction name="projects" stage="frame">Things I've made, with the drawings.</UnderConstruction>
</Base>
```

`stage` is `survey`, `frame`, `walls` or `open`. `name` is on the sign, and up to 17 letters fit. `/under-construction/` is a sample. `index={false}` keeps it out of search results and the sitemap.

## License and AI

- `/license/` says in short what people can copy, and `/terms/` (`src/pages/terms.mdx`) is the full version. When the terms change, change the `date` at its top too, and keep `LICENSE` in step. Both pages use `src/layouts/Policy.astro`, which adds the section navigator.
- Every post and book review ends with a line about reposting and a button that copies the credit.
- `NO_AI` in `src/consts.ts` asks AI companies to stay away: in `robots.txt`, `/.well-known/tdmrep.json`, `llms.txt` and every page's head. These are requests. They don't block anyone who ignores them.

## Search and visitors

- Every page needs its own title and description. A post's come from its front matter, so write the `description` as the line you'd want under it in search results.
- `src/lib/schema.ts` tells search engines what each page is: the site, a post, a review, a paper or the author.
- Pages with nothing to find ask search engines to skip them, with `index={false}` on `Base`: an empty Papers, Talks or Images page, a hashtag with one entry, and the 404 page. They leave the sitemap too, and come back by themselves.
- To count visits, paste a Cloudflare Web Analytics token into `ANALYTICS_TOKEN` in `src/consts.ts`. It uses no cookies. If Cloudflare is already set to add its script by itself, leave this empty, or visits count twice.

## Newsletter

The box in the footer sends an address to `newsletter/worker.ts`, a small Cloudflare Worker at `newsletter.techblueprint.org`. It adds the reader to a segment in [Resend](https://resend.com), which sends the emails and handles unsubscribes and bounces. The Resend key is a secret on the Worker, never in this repo.

After changing the Worker, run `npm run newsletter`. To replace the key:

```sh
npx wrangler@4 secret put RESEND_API_KEY --config newsletter/wrangler.jsonc
```

To send an issue, make a Broadcast to that segment in Resend.

## The wall

At `/wall/`, readers draw something and pin it up. Only the other easter eggs lead there, and search engines are asked to skip it. `wall/worker.ts` is a Cloudflare Worker at `wall.techblueprint.org` that keeps the drawings in a D1 database.

- A drawing is kept as its strokes, not as a picture. `src/lib/doodle.ts` says what fits, and both the page and the Worker use it.
- Nobody else sees a drawing until you put it up. Open `/wall/#desk` and type the owner's key. To skip that step, set `LOOK_FIRST` to `false` in `wall/wrangler.jsonc`.
- Senders can take their own drawing down from the browser they sent it with.
- `WALL.open: false` in `src/consts.ts` takes the paper away and leaves the wall.

To work on it, run `npm run wall:dev` beside the site. It keeps its own drawings in `wall/.wrangler/`, and its key is in `wall/.dev.vars`, as `OWNER_KEY=…`. The first time, make the tables:

```sh
npx wrangler@4 d1 migrations apply DB --local --config wall/wrangler.jsonc
```

After changing the Worker, run `npm run wall`. After adding a file to `wall/migrations/`, run the line above with `--remote`. To change the key:

```sh
npx wrangler@4 secret put OWNER_KEY --config wall/wrangler.jsonc
```

## Deploy

`dist/` is plain static files, so any static host works. Set the public address when building, because canonical links, RSS and the sitemap depend on it:

```sh
SITE_URL=https://your-domain.example npm run build
```

The site expects to be served from the root of its domain.

## License

You can read this code, but please don't copy it: it's all rights reserved. The writing is [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), so you can share and adapt it with credit, but not commercially. Pictures and logos are all rights reserved. None of it is for training AI or building datasets without permission. [LICENSE](LICENSE) has the details, and the site has its own [terms](https://techblueprint.org/terms/).
