// Da Librarby TV's pages, for Vite: made when the app is built, and while developing whenever one is asked for
// (made again once something in tv/ has changed).
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { THEMES, tvPage } from "./build.mjs";

const newest = (dir) => Math.max(...readdirSync(dir, { withFileTypes: true }).map((f) => (f.isDirectory() ? newest(join(dir, f.name)) : statSync(join(dir, f.name)).mtimeMs)));

export default function tvPages() {
  const made = {};
  return {
    name: "tv-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const theme = /^\/tv\/(\w+)\.html/.exec(req.url ?? "")?.[1];
        if (!theme || !THEMES[theme]) return next();
        try {
          const at = newest("tv");
          if (made[theme]?.at !== at) made[theme] = { at, page: tvPage(theme) };
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(made[theme].page);
        } catch (e) {
          next(e);
        }
      });
    },
    generateBundle() {
      for (const theme of Object.keys(THEMES)) this.emitFile({ type: "asset", fileName: `tv/${theme}.html`, source: tvPage(theme) });
    },
  };
}
