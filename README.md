# newuser@multivac

An interactive terminal website built with Hugo. No theme, no framework, no outside scripts.
The home page is a fake shell (`whois`, `work`, `skills`, `neofetch`, ...) written in plain JavaScript.
Everything it prints comes from one data file.

## What is in this folder

    hugo.toml                  site settings: prompt user/host, plain-text output formats
    data/site.yaml             all content: whois, social, work, education,
                               skills, softskills, languages, projects
    layouts/baseof.html        page shell
    layouts/home.html          the terminal page
    layouts/home.*.txt         plain-text versions: whois, social, work, education,
                               skills, softskills, languages
    layouts/home.resume.md     the full resume as a Markdown file
    layouts/404.html           not-found page
    static/js/term.js          the shell (all commands live here)
    static/css/term.css        styles
    .gitlab-ci.yml             GitLab Pages build
    .gitignore                 keeps public/ and resources/ out of git

You normally edit only `data/site.yaml`. The code does not need to change when content changes.

## 1. Install Hugo on macOS

You need Homebrew. If `brew` is not installed, install it first from brew.sh and then come back.

Check Homebrew:

    brew --version

Install Hugo:

    brew install hugo

Check the install:

    hugo version

You should see a line starting with `hugo v0.` and ending in `darwin/arm64` (Apple silicon) or
`darwin/amd64` (Intel). This site was last run successfully on Hugo v0.173.0 (Homebrew).

Update Hugo later:

    brew upgrade hugo

Uninstall:

    brew uninstall hugo

## 2. Run the site locally

From this folder:

    cd ~/Downloads/textsite
    hugo server --renderToMemory --disableFastRender --panicOnWarning --openBrowser

What the flags do:

- `--renderToMemory`: builds in memory, writes no `public/` folder
- `--disableFastRender`: rebuilds the whole site on each change, so you never see a half-updated page
- `--panicOnWarning`: stops on the first warning, so deprecations show up as errors you cannot miss
- `--openBrowser`: opens http://localhost:1313 for you

Stop the server with Ctrl-C.

If the page looks old after a change, hard-refresh the browser with Cmd-Shift-R.

## 3. Test a change (the routine)

Keep `hugo server` running in one Terminal window. It watches the folder and reloads the browser on
every save.

1. Edit a file (usually `data/site.yaml`) and save it.
2. Watch the Terminal window running Hugo. A clean rebuild prints a line like `Built in NN ms`.
   Any `WARN` or `ERROR` line means something is wrong. Fix that before anything else.
3. Reload http://localhost:1313 (Cmd-Shift-R) and try the affected command.
4. Run the checks below.
5. Only when everything passes, commit and push.

### Checks after a content change

Type these into the site's terminal:

| You changed | Check |
|---|---|
| name, profession, location, homepage, quote | `whois` |
| social links | `social` (links should be clickable) |
| a job | `work` and `resume` |
| a degree | `education` and `resume` |
| a skill, soft skill or language | `skills`, `softskills`, `languages` (bars should match the `level` numbers) |
| anything | `ls` (every section you filled in should be listed), `resume` (full page renders, no blank sections) |

Then check the plain-text copies from a second Terminal window while `hugo server` is still running:

    curl -s http://localhost:1313/whois.txt
    curl -s http://localhost:1313/work.txt
    curl -s http://localhost:1313/skills.txt

Each should print plain text matching the terminal output. These text files are built by templates
that have not been checked against every Hugo version, so if one returns a 404 or an empty body,
note which one and look at the Hugo window for the matching error.

The same applies to the Markdown resume file that Hugo publishes at the site root. Check it the same
way with `curl -s http://localhost:1313/resume.md`. Your browser may download it instead of showing
it, which is normal for Markdown.

### Checks after a code change

If you edit `term.js`, `term.css` or anything in `layouts/`:

1. Reload with Cmd-Shift-R.
2. Open the browser's developer console (Cmd-Option-J in Chrome, Cmd-Option-C in Safari) and confirm
   there are no red errors on page load.
3. Run `help`, then `ls`, `whois`, `skills`, `neofetch`, `resume` and `exit` (press Enter to reconnect).
4. Resize the window to phone width and run `neofetch` and `resume` again.

### Build exactly like CI does

Before pushing, run the same build GitLab will run. This writes a `public/` folder, which is ignored by git.

    cd ~/Downloads/textsite
    hugo --gc --minify

Pass means the output shows page counts and `Total in NN ms` with no `WARN` or `ERROR` lines above it.
CI uses this same command, so a warning here is what you would see in the pipeline log.
Then confirm the output exists:

    ls public

You should see `index.html`, `css`, `js`, and the text files. Delete the folder afterwards if you
like; it is safe to remove and Hugo recreates it:

    rm -rf public

## 4. Editing `data/site.yaml`

Keep the same keys. Only the values change.

- Every list is optional. An empty list (`projects: []`) hides that section everywhere.
- A job can have an optional `summary:` line. It appears under the job in `work` and `resume`.
- Skills, soft skills and languages use `level: 0-100`, drawn as a bar of ten blocks.
- Wrap values in quotes if they contain a colon or start with a symbol, for example
  `location: "23°28'N 91°10'E"`.
- Indentation uses spaces, never tabs. YAML errors print the line number in the Hugo window.

Adding a new section (for example `certifications`) needs a new list in `site.yaml`. The terminal
picks up unknown sections automatically and lists them in `ls`; for a custom look, edit the section
renderers in `static/js/term.js`.

## 5. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `hugo: command not found` in Terminal | Hugo is not installed, or the shell has not picked up Homebrew | Run `brew install hugo`, then open a new Terminal window |
| `ERROR deprecated: ... was deprecated in Hugo v0.xxx` | A template uses something the newer Hugo removed | Copy the single `ERROR` line and fix that template. Past examples: `languageCode` became `locale`, and `.Site.Data` became `hugo.Data` |
| Browser shows an old version | Browser cache | Cmd-Shift-R |
| `Address already in use` | Another Hugo is running on port 1313 | Stop it with `pkill -x hugo` and start again |
| The page loads but is blank with no prompt | A JavaScript error | Open the browser console and read the first red error |
| `error calling ...` or `can't evaluate field ...` | The YAML is missing a key a template expects | Compare your entry with a neighbouring one in `site.yaml` |
| A command shows nothing | That list in `site.yaml` is empty | Add entries, or this is expected |

Stop a stuck server:

    pkill -x hugo

## 6. Publishing

This folder is built by `.gitlab-ci.yml` on GitLab Pages: pushes to the default branch run
`hugo --gc --minify --baseURL "${CI_PAGES_URL}/"` and publish `public/`. Other branches run the same
build as a test without publishing.

Before the first push:

- `baseURL` in `hugo.toml` still holds a placeholder. CI overrides it, so this only matters for
  local builds you intend to deploy by hand.
- The CI image is `registry.gitlab.com/pages/hugo:latest`. That version moves on its own and can
  break the build the same way a Homebrew upgrade can. Once your first pipeline passes, pin the image
  to a fixed tag and keep it close to your local `hugo version`. The tag name is not recorded here;
  look it up in that registry.
- Run the "Build exactly like CI does" step locally first.

## 7. Quick reference

Start the preview:

    cd ~/Downloads/textsite
    hugo server --renderToMemory --disableFastRender --panicOnWarning --openBrowser

CI-style build check:

    hugo --gc --minify

Which Hugo is installed:

    hugo version

Stop the server:

    pkill -x hugo
