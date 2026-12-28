# newuser@multivac

An interactive terminal website built with Hugo, published on GitHub Pages at
https://ntrezowan.github.io. No theme, no framework, no build tooling beyond Hugo.
The home page is a fake shell (`whois`, `work`, `skills`, `neofetch`, ...) written in plain
JavaScript. Everything it prints comes from one data file.

## What is in this repo

    .github/workflows/hugo.yaml   build and deploy to GitHub Pages
    hugo.toml                     site settings, prompt user/host, plain-text output formats
    data/site.yaml                all content: whois, social, work, education,
                                  skills, softskills, languages, projects
    layouts/baseof.html           page shell
    layouts/home.html             the terminal page
    layouts/home.*.txt            plain-text pages: whois, social, work, education,
                                  skills, softskills, languages
    layouts/home.resume.md        the Markdown file published at /resume.md
    layouts/404.html              not-found page
    layouts/blog/                 blog index and post templates
    content/blog/                 blog posts, published at /blog/ (see "Blog")
    static/js/term.js             the shell; all commands live here
    static/css/term.css           styles
    static/<tool>/                six standalone browser tools (see "Tool pages")
    .gitignore                    keeps public/, resources/ and .DS_Store out of git

You normally edit only `data/site.yaml`. Content changes need no code changes.

## 1. Install Hugo on macOS

Check Homebrew, then install and verify Hugo:

    brew --version
    brew install hugo
    hugo version

The last line should start with `hugo v0.` and end in `darwin/arm64` (Apple silicon) or
`darwin/amd64` (Intel). The GitHub workflow pins Hugo 0.173.0, the same version this site was
built and tested with locally. Keep your local version close to it.

Update or remove Hugo later:

    brew upgrade hugo
    brew uninstall hugo

## 2. Run the site locally

    cd ~/work/ntrezowan.github.io
    hugo server --renderToMemory --disableFastRender --panicOnWarning --openBrowser

- `--renderToMemory` builds in memory and writes no `public/` folder.
- `--disableFastRender` rebuilds the whole site on each change.
- `--panicOnWarning` stops on the first warning, so deprecations cannot slip by.
- `--openBrowser` opens http://localhost:1313.

Stop the server with Ctrl-C. If the page looks old after a change, hard-refresh with Cmd-Shift-R.

## 3. Test a change before you push

Keep `hugo server` running. It watches the folder and reloads on every save.

1. Edit a file, usually `data/site.yaml`, and save it.
2. Watch the Hugo window. A clean rebuild prints `Built in NN ms`. Any `WARN` or `ERROR`
   line means something is wrong; fix it before anything else.
3. Reload http://localhost:1313 and try the affected command in the site's terminal.
4. Run the CI-style build below.
5. Commit and push only when everything passes.

### Which command to try after a content change

- name, profession, location, homepage, quote: `whois`
- social links: `social`
- a job: `work`, then `resume`
- a degree: `education`, then `resume`
- a skill, soft skill or language: `skills`, `softskills`, `languages` (bars follow `level`)
- anything: `ls` lists every section you filled in; `resume` renders the full page

### After a code change

If you edit `term.js`, `term.css` or anything under `layouts/`:

1. Reload with Cmd-Shift-R.
2. Open the browser console (Cmd-Option-J in Chrome) and confirm there are no red errors on load.
3. Run `help`, `ls`, `whois`, `skills`, `neofetch`, `resume`, then `exit` and press Enter to reconnect.
4. Resize to phone width and run `neofetch` and `resume` again.

### Build exactly like CI does

    cd ~/work/ntrezowan.github.io
    hugo --gc --minify
    ls public
    rm -rf public

Pass means page counts, `Total in NN ms`, and no `WARN` or `ERROR` lines. `public/` is ignored by
git and is safe to delete.

## 4. Editing data/site.yaml

- Keep the same keys; change only values.
- Every list is optional. An empty list, such as `projects: []`, hides that section everywhere.
- A job accepts an optional `summary:` line, shown in `work` and `resume`.
- Skills, soft skills and languages use `level: 0-100`, drawn as ten blocks.
- Quote values that contain a colon or start with a symbol, as `location` does.
- Indent with spaces, never tabs. YAML errors print the line number in the Hugo window.

## 5. Publish to GitHub Pages

### One-time setup

1. The repository must be `ntrezowan/ntrezowan.github.io`, branch `main`.
2. Settings > Pages > Build and deployment > Source: choose **GitHub Actions**.
   If Source stays on "Deploy from a branch", GitHub also runs its own Jekyll build on every push.
   That build fails on the Hugo templates (a `Liquid error` in `layouts/home.resume.md`). It does
   not replace your site, but it shows a red run each time.
3. Pushing to `main` over HTTPS asks for a username and password the first time. Use `ntrezowan`
   and a fine-grained personal access token as the password; macOS Keychain remembers it.
   The token needs, for this one repository: Contents (read and write), and Workflows
   (read and write) whenever a push adds or changes a file under `.github/workflows/`.
   Without Workflows, GitHub rejects the push with `without workflow scope`.
   Never paste the token into chats, files or remote URLs.

### Everyday publishing

    cd ~/work/ntrezowan.github.io
    git status --short
    git add -A
    git commit -m "Describe the change"
    git push

The push starts the workflow named "Build and deploy". Watch it in the repo's Actions tab.
A green `build` and `deploy` means the change is live in about a minute. GitHub may cache pages
for a few minutes, so hard-refresh with Cmd-Shift-R.

### Run the workflow again without changing anything

In the repo: Actions > Build and deploy > Run workflow > branch `main`. The workflow has a manual
trigger for this. Or push an empty commit:

    git commit --allow-empty -m "Trigger deploy"
    git push

Do not use "Re-run jobs" on a run named "pages build and deployment". That is GitHub's Jekyll
build, not this workflow.

### Notes on the workflow

- It installs Hugo 0.173.0 from the official release and builds with `hugo --gc --minify`.
  The base URL comes from the Pages configuration, not from `hugo.toml`.
- The first runs succeeded with one warning: Node.js 20 is deprecated for an `upload-artifact`
  action. It is a warning only. If it turns into an error, bump the version of
  `actions/upload-pages-artifact` in `.github/workflows/hugo.yaml`.
- Never commit `public/`.

## 6. Check the live site with curl

Status code, content type and size for every published file. Expect 200 for all of these:

    for p in / /whois.txt /social.txt /work.txt /education.txt /skills.txt /softskills.txt /languages.txt /resume.md /robots.txt /css/term.css /js/term.js /404.html /notes/ /cli/ /incident/ /runbook/ /snippet/ /config/; do printf '%-18s' "$p"; curl -s -o /dev/null -w '%{http_code}  %{content_type}  %{size_download} bytes\n' "https://ntrezowan.github.io$p"; done

A missing path should return 404 with the custom 404 page:

    curl -s -o /dev/null -w '%{http_code}\n' https://ntrezowan.github.io/does-not-exist

Content of the plain-text pages:

    for f in whois social work education skills softskills languages; do echo "=== $f.txt"; curl -s "https://ntrezowan.github.io/$f.txt"; done

Leftover checks, all three should print 0:

    curl -s https://ntrezowan.github.io/ | grep -ci -E 'placeholder|gitlab'
    curl -s https://ntrezowan.github.io/whois.txt https://ntrezowan.github.io/social.txt | grep -ci resume
    curl -s https://ntrezowan.github.io/robots.txt | grep -ci placeholder

To bypass the Pages cache, add a query string, for example
`curl -s "https://ntrezowan.github.io/whois.txt?x=1"`.

## 7. Tool pages

`notes`, `cli`, `incident`, `runbook`, `snippet` and `config` are standalone single-file browser
tools. They live under `static/` and are published unchanged at `/notes/`, `/cli/`, and so on.
They are not generated from `data/site.yaml`, and the terminal does not link to them yet.

- Each tool stores its data in the browser's localStorage, which is tied to the site address
  (`ntrezowan.github.io`) and to one browser. A different browser or device starts empty.
- They load fonts and scripts from third-party hosts and call `api.github.com` for optional Gist
  sync. As far as I could tell, the tools keep the Gist token in browser storage, so any
  third-party script they load could read it. Treat that token as low-trust and limit it to the
  `gist` scope.
- Do not use them as a secret store.

## 8. Roll back to the old site

The previous site, a Hugo site built with the terminalcv theme and committed as built HTML, is
saved as a mirror of the old repository at `~/work/ntrezowan.github.io-backup.git` (last commit
`29e36dc`). Restoring it replaces everything on `main`, so it is a force push. Only do this if
you mean to.

    git -C ~/work/ntrezowan.github.io-backup.git push --force origin main

Then set Settings > Pages > Source back to "Deploy from a branch" so the old files are served.
The backup is local to your Mac; keep it until you are sure you do not need it.

## 9. Troubleshooting

**`hugo: command not found` in Terminal.** Hugo is not installed, or the shell has not picked up
Homebrew. Run `brew install hugo`, then open a new Terminal window.

**`ERROR deprecated: ... was deprecated in Hugo v0.xxx`.** A template uses something removed in
newer Hugo. Fix the one template the message names. Earlier examples on this site:
`languageCode` became `locale`, and `.Site.Data` became `hugo.Data`.

**The browser shows an old version.** Hard-refresh with Cmd-Shift-R. For the live site, GitHub
Pages can take a few minutes to refresh its cache.

**`Address already in use`.** Another Hugo is running. Stop it, then start again:

    pkill -x hugo

**The page loads but is blank with no prompt.** A JavaScript error. Open the browser console and
read the first red error.

**`error calling ...` or `can't evaluate field ...`.** `data/site.yaml` is missing a key a
template expects. Compare your entry with a neighbouring one.

**A command prints nothing.** That list in `data/site.yaml` is empty. This is expected.

**Push rejected: `refusing to allow a Personal Access Token to create or update workflow`.** The
token lacks the Workflows permission. Add it to the token (Contents and Workflows, read and
write, on this repository) and push again.

**Push rejected: `stale info` with `--force-with-lease`.** The remote changed since you last
looked. Do not override it; find out what changed first.

**Push rejected: `protected branch hook declined`.** A branch protection rule blocks the push.
Change it in Settings > Branches, push, then restore it.

**A red run named "pages build and deployment" with `jekyll` in the log.** Pages Source is still
"Deploy from a branch". Set it to GitHub Actions (section 5).

**A tool page returns 404.** Its folder is missing from `static/`. Each tool needs
`static/<name>/index.html`.

## 10. Quick reference

Start the preview:

    cd ~/work/ntrezowan.github.io
    hugo server --renderToMemory --disableFastRender --panicOnWarning --openBrowser

CI-style build check:

    hugo --gc --minify

Publish a change:

    git add -A
    git commit -m "Describe the change"
    git push

Stop a running preview:

    pkill -x hugo

## 11. Font

The whole site uses IBM Plex Mono, linked from Google Fonts (weights 400, 700 and 400 italic on the
terminal page; the tool pages request their own weights). If Google Fonts is unreachable, the font
stack falls back to the system monospace font (SF Mono, Menlo, Consolas).

- Terminal page and 404: the link tags are in layouts/baseof.html and the font stack is the first
  `font:` rule in static/css/term.css.
- Tool pages: each static/<tool>/index.html has its own Google Fonts link and font-family rules.
  Notes keeps Inter for its "Normal" mode and uses IBM Plex Mono for "Mono" mode.
- Box-drawing and block characters (used by tree, skills bars and neofetch) may not be included in
  Google's IBM Plex Mono files. If they are not, the browser draws them with the fallback
  monospace font; check that columns still line up after any font change.

Text size: 14px everywhere. The terminal page sets it once, in the first `font:` rule of
static/css/term.css. Each tool page has its own font-size rules, all set to 14px, plus a `body` rule so anything without
its own size also gets 14px. Notes also has a
font-size menu (14px to 18px) that remembers your choice in the browser; its default is 14px.
Markdown headings in the Notes preview stay relative to that size (h1 is 2x).

## 12. Blog

Posts live in `content/blog/` and are published at `/blog/<file name>/`. A post with images is a
folder holding `index.md` and its images. In the terminal it is the folder
`blog/`: `ls blog` lists the posts, and `cd blog` or `blog` opens the index.

- Each post has a `draft:` line. `draft: false` publishes it, `draft: true` keeps it and its
  images off the site. Drafts are still visible to anyone who can read this repository.
- `description:` is the short brief shown under the post title. It is hidden when it is the same as
  the title.
- Preview with drafts included: `hugo server --renderToMemory --buildDrafts`
- List drafts: `hugo list drafts`
