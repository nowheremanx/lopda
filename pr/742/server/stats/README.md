# Page counts / 网页计数

中文在下面。

## What is counted

The Lo-PDA **website** (the landing page, the gallery, events and the special projects) counts how often its pages are
opened. **The handheld (`runtime/`) counts and sends nothing.**

Opening a page sends one short message (`site/count.js`), and this is all of it:

| Field | What it holds |
|---|---|
| `v` | 1, the version of this list |
| `what` | `view`: the page was opened. `open`: a link to the handheld was pressed; then only the page's name goes with it |
| `page` | which of our six pages |
| `from` | the site you came from, its host only (`v2ex.com`), never the page there; nothing when you came from our own |
| `tag` | the word after `?from=` in a link we posted ourselves, to tell our posts apart |
| `zone` | China, the rest of Asia, Europe, the Americas or elsewhere, worked out on your device from its time zone; the zone's name is not sent |

On arrival it is split into separate "+1"s in a table of day, name and number, and is gone. Nothing says which numbers
came together, so nobody can look up a visit. There are no cookies and no ID. The server is run by Cloudflare, which sees
your IP address while your browser is connected, as every web server does (so does GitHub, which hosts the site); our code
does not read it, use it or store it.

**Not being counted:** press "Don't count me" at the foot of any page (that is kept in your browser, and only then), or
switch on Global Privacy Control or Do Not Track. A number below 5 in a week is not shown by name, on the owner's board either.

## 数了什么

数的只是 Lo-PDA 的**网站**（首页、精选、活动、特别企划）：每个页面被打开了多少次。**掌机（`runtime/`）里什么都不数，也什么都不发。**

打开一页时发一条短消息，全部内容就是上面表里那几项：哪一页；从哪个网站点过来（只有域名，没有具体哪一页）；我们自己发的帖子链接里
`?from=` 后面那个词；中国大陆、亚洲其他、欧洲、美洲、其他这五档里的哪一档（在你的机器上按时区算好，不发时区名）。点「打开掌机」时
再发一条，只说在哪一页点的。

收到以后马上拆成一个个「加一」，存的只有日期、名字、数字，看不出哪几个数是一起来的，也就查不到某一次访问。不用 cookie，没有编号。
服务器在 Cloudflare 上，和任何网页一样，连接时它看得到你的 IP（放网页的 GitHub 也是），我们的代码不读、不用、不存。

**不想被数：** 按每页最下面的「别数我」（只有按了才会在浏览器里记一笔），或者打开浏览器的 Global Privacy Control / Do Not Track。
一周不到 5 次的数字不写名字，看板上也不写。

## For the owner: turning it on

`TO` in `site/count.js` is the one address (now `https://lopda.pages.dev/count`); empty, nothing is sent. Menu names are from Cloudflare's docs of December 2026.

1. Make a free Cloudflare account. Then make a **D1** database named `lopda-stats`. The table makes itself.
2. A **Pages** project, not a Worker (a page that asks for a deploy command is the Worker one: go back). **Workers & Pages →
   Create application**, then the small link at the very bottom, **Looking to deploy Pages? Get started** (or "Continue to
   Pages"), **Import an existing Git repository**, this repository, **Begin setup**, and:

   | Field | Value |
   |---|---|
   | Production branch | `main`; before this folder is on `main`, the pull request's branch, and `main` after the merge |
   | Framework preset | None |
   | Build command | `exit 0` |
   | Build output directory | `public` |
   | Root directory (advanced) | `server/stats` |

3. In the project's **Settings → Bindings → Add → D1 database**: name `DB`, database `lopda-stats`, for production.
4. **Settings → Variables and Secrets → Add**: name `VIEW_KEY`, a long random password, press **Encrypt**. It opens the board.
5. **Settings → Build → Branch control**: set preview branches to **None**, so pull requests are not deployed there.
6. Deploy again (bindings count from the next deployment). `https://<project>.pages.dev/` asks for the password.
7. Put `https://<project>.pages.dev/count` into `TO` in `site/count.js`.

Do not use a `workers.dev` address: it is blocked in mainland China. To move, change `TO`; the table can be exported from D1.
`PUBLIC` = `1` as a variable opens the board to everyone. Free limits (100,000 requests and 100,000 rows written a day) end in
errors, not in a bill; a visit writes at most four rows.

- `src/rules.js` what is accepted, how it is split, what the board may show (pure). `src/store.js` the table.
  `functions/count.js`, `functions/api/weeks.js` the two addresses. `public/index.html` the board; `?demo` has made-up numbers.
- Tests: `node --test tests/stats.test.mjs`. Anyone can send false counts to a public counter; do not rank or reward by it.
