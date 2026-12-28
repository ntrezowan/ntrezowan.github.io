(function () {
  'use strict';
  const root = document.getElementById('term');
  if (!root || root.dataset.init) return;
  root.dataset.init = '1';

  const out = root.querySelector('.out');
  const form = root.querySelector('.line');
  const inp = root.querySelector('.cmd');
  const psEl = root.querySelector('.ps');
  let D = {};
  try { D = JSON.parse(root.querySelector('script.fs').textContent) || {}; } catch (e) { D = {}; }

  const USER = root.dataset.user || 'newuser';
  const HOST = root.dataset.host || 'multivac';
  const WHO = USER + '@' + HOST;
  const BASE = String(D.base || '/').replace(/\/?$/, '/');
  const me = D.me || {};
  const ORDER = ['whois', 'social', 'work', 'education', 'skills', 'softskills', 'languages', 'projects', 'misc'];
  const TXT = ['whois', 'social', 'work', 'education', 'skills', 'softskills', 'languages'];
  const MAX_LINES = 1500;
  const ASKS = 6;
  const KERNEL = '2061.05.21-ac';
  const LINEAGE = 'Multivac \u2192 Microvac \u2192 Galactic AC \u2192 Universal AC \u2192 Cosmic AC \u2192 AC';
  const REDUCE = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const t0 = Date.now();

  let hist = [];
  let hi = 0;
  let asked = 0;
  let answered = false;
  let closed = false;
  let busy = false;
  let skip = false;

  // ---------- output helpers ----------
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const pad = (s, n) => (s + ' '.repeat(n)).slice(0, Math.max(n, s.length + 1));
  const rpad = (s, n) => (String(s) + ' '.repeat(n)).slice(0, Math.max(n, String(s).length));
  const lpad = (s, n) => String(s).padStart(n);
  const safeHref = (h) => (/^(https?:\/\/|\/)/i.test(h || '') ? h : null);
  const stamp = () => new Date().toString().replace(/ \(.*\)$/, '');
  const hhmmss = () => new Date().toTimeString().slice(0, 8);
  const elapsed = () => {
    const s = Math.floor((Date.now() - t0) / 1000);
    return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
  };

  function node(p) {
    if (p == null) return null;
    if (typeof p === 'string') return document.createTextNode(p);
    let n;
    const href = safeHref(p.href);
    if (href) {
      n = el('a', p.c, p.t);
      n.href = href;
      if (/^https?:/i.test(href)) { n.target = '_blank'; n.rel = 'noopener'; }
    } else if (p.cmd) {
      n = el('a', ((p.c || '') + ' run').trim(), p.t);
      n.href = '#';
      n.dataset.cmd = p.cmd;
    } else {
      n = el('span', p.c, p.t);
    }
    if (p.color) n.style.color = p.color;
    return n;
  }
  function line(parts, cls) {
    const d = el('div', cls ? 'ln ' + cls : 'ln');
    (Array.isArray(parts) ? parts : [parts]).forEach((p) => { const n = node(p); if (n) d.appendChild(n); });
    out.appendChild(d);
    while (out.childElementCount > MAX_LINES) out.removeChild(out.firstElementChild);
    return d;
  }
  const plain = (parts) => (Array.isArray(parts) ? parts : [parts]).map((p) => (p == null ? '' : typeof p === 'string' ? p : p.t)).join('');
  const show = (lines) => lines.forEach((l) => line(l));
  const err = (msg) => line({ t: msg, c: 'err' });
  const scroll = () => {
    try { inp.scrollIntoView({ block: 'nearest' }); } catch (e) { window.scrollTo(0, document.documentElement.scrollHeight); }
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fast = () => skip || REDUCE;
  const pause = (ms) => (fast() ? Promise.resolve() : sleep(ms));
  async function typeLine(text, cls, ms) {
    const d = line('', cls);
    if (fast()) { d.textContent = text; return d; }
    for (let i = 0; i < text.length; i++) {
      if (fast()) { d.textContent = text; return d; }
      d.textContent += text[i];
      await sleep(ms);
    }
    return d;
  }
  async function dots(d, n, ms) {
    for (let i = 0; i < n; i++) {
      if (fast()) { d.append('.'.repeat(n - i)); return; }
      d.append('.');
      scroll();
      await sleep(ms);
    }
  }
  let charW = 0;
  const cols = () => {
    if (!charW) {
      const m = el('span', null, 'x'.repeat(50));
      m.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
      out.appendChild(m);
      charW = m.getBoundingClientRect().width / 50 || 9;
      m.remove();
    }
    return Math.max(30, Math.floor((out.clientWidth || 600) / charW));
  };

  // ---------- sections (data/site.yaml) ----------
  const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0) ||
    (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);

  const R = {
    whois(v) {
      const L = [''];
      [['name', 'Name'], ['profession', 'Profession'], ['location', 'Location'], ['homepage', 'Homepage']].forEach(([k, label]) => {
        if (v[k]) L.push([{ t: pad(label + ':', 14), c: 'dm' }, k === 'homepage' ? { t: v[k], href: v[k] } : v[k]]);
      });
      L.push([{ t: pad('Resume:', 14), c: 'dm' }, { t: 'cat resume', cmd: 'cat resume' }]);
      if (v.quote) L.push('', v.quote);
      L.push('');
      return L;
    },
    social(v) { return [''].concat(v.map((s) => [{ t: pad(s.name + ':', 14), c: 'dm' }, { t: s.url, href: s.url }]), [[{ t: pad('Resume:', 14), c: 'dm' }, { t: 'cat resume', cmd: 'cat resume' }], '']); },
    work(v) {
      const L = [''];
      v.forEach((w, i) => {
        L.push({ t: w.title, c: i === 0 ? 'h' : 'mv' });
        L.push([w.org || '', w.place ? ', ' + w.place : '']);
        L.push({ t: (w.from || '') + ' - ' + (w.to || ''), c: 'dm' });
        if (w.summary) L.push(w.summary);
        L.push('');
      });
      return L;
    },
    education(v) {
      const L = [''];
      v.forEach((e, i) => { L.push({ t: e.degree, c: i === 0 ? 'h' : 'mv' }); L.push({ t: String(e.year || ''), c: 'dm' }); L.push(''); });
      return L;
    },
  };
  const isBars = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => x && x.name != null && x.level != null);
  function bars(v) {
    return [''].concat(v.map((x) => {
      const lv = Math.max(0, Math.min(100, Number(x.level) || 0));
      const n = Math.round(lv / 10);
      return [{ t: pad(String(x.name), 18), c: 'dm' }, { t: '\u258b'.repeat(n), c: 'u' }, { t: '\u2591'.repeat(10 - n), c: 'dm' }, ' ' + lv + '%'];
    }), ['']);
  }
  function renderSection(key) {
    const v = me[key];
    if (R[key]) return R[key](v);
    if (isBars(v)) return bars(v);
    if (Array.isArray(v)) {
      return [''].concat(v.map((x) => {
        if (typeof x === 'string') return x;
        if (x && x.name && safeHref(x.url)) return [{ t: pad(x.name, 22), href: x.url }, x.desc ? { t: x.desc, c: 'dm' } : ''];
        return Object.values(x || {}).join('  ');
      }), ['']);
    }
    if (typeof v === 'string') return [''].concat(v.split('\n'), ['']);
    return [''].concat(Object.entries(v || {}).map(([k, x]) => [{ t: pad(k + ':', 14), c: 'dm' }, String(x)]), ['']);
  }
  const files = ORDER.filter((k) => !isEmpty(me[k]))
    .concat(Object.keys(me).filter((k) => ORDER.indexOf(k) < 0 && !isEmpty(me[k])));
  const size = (k) => renderSection(k).map(plain).join('\n').length;
  // ---------- resume (same format as layouts/home.resume.md) ----------
  const RESUME = 'resume';
  function resumeMd() {
    const w = me.whois || {};
    const L = ['# ' + (w.name || USER)];
    const meta = [w.profession, w.location, w.homepage ? '[' + String(w.homepage).replace(/^https:\/\//, '') + '](' + w.homepage + ')' : null].filter(Boolean);
    if (meta.length) L.push('', meta.join(' \u00b7 '));
    const soc = (me.social || []).map((x) => '[' + x.name + '](' + x.url + ')');
    if (soc.length) L.push('', soc.join(' \u00b7 '));
    if (w.quote) L.push('', '> ' + w.quote);
    if (!isEmpty(me.work)) {
      L.push('', '## Experience');
      me.work.forEach((x) => { L.push('', '### ' + x.title, '', '**' + x.org + '**, ' + x.place + '  ', '*' + x.from + ' \u2013 ' + x.to + '*'); if (x.summary) L.push('', x.summary); });
    }
    if (!isEmpty(me.education)) {
      L.push('', '## Education');
      me.education.forEach((x) => L.push('', '### ' + x.degree, '', '*' + x.year + '*'));
    }
    const grp = [['Skills', me.skills], ['Soft skills', me.softskills], ['Languages', me.languages]].filter((g) => !isEmpty(g[1]));
    if (grp.length) {
      L.push('', '## Skills', '');
      grp.forEach((g) => L.push('**' + g[0] + ':** ' + g[1].map((x) => (x && x.name) || x).join(', ') + '  '));
    }
    return L.join('\n') + '\n';
  }
  function mdInline(t) {
    const parts = [];
    const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
    let last = 0;
    let m;
    while ((m = re.exec(t))) {
      if (m.index > last) parts.push(t.slice(last, m.index));
      if (m[1] != null) parts.push({ t: m[1], c: 'b' });
      else if (m[2] != null) parts.push({ t: m[2], c: 'i' });
      else parts.push({ t: m[3], href: m[4] });
      last = re.lastIndex;
    }
    if (last < t.length) parts.push(t.slice(last));
    return parts;
  }
  function renderMd(md) {
    const L = [''];
    let prev = '';
    md.replace(/\n+$/, '').split('\n').forEach((raw) => {
      const ln = raw.replace(/ {2}$/, '');
      let m;
      if (ln === '') {
        if (prev !== 'blank' && prev !== 'h3' && prev !== 'h2') L.push('');
        prev = prev === 'h3' || prev === 'h2' ? prev : 'blank';
        return;
      }
      if ((m = ln.match(/^(#{1,3}) (.*)$/))) {
        const n = m[1].length;
        L.push([{ t: m[1] + ' ', c: 'dm' }, { t: n === 1 ? m[2].toUpperCase() : m[2], c: 'md' + n }]);
        if (n === 2) L.push({ t: '\u2500'.repeat(Math.min(48, cols() - 2)), c: 'dm' });
        prev = 'h' + n;
        return;
      }
      prev = 'text';
      if ((m = ln.match(/^> (.*)$/))) {
        L.push([{ t: '\u2502 ', c: 'dm' }, { t: m[1], c: 'q' }]);
      } else {
        L.push(mdInline(ln));
      }
    });
    L.push('');
    return L;
  }

  const DEV = ['entropy', 'null'];
  const BLOG = 'blog';
  const posts = Array.isArray(D.posts) ? D.posts : [];
  const blogLink = { t: BLOG + '/', c: 'dir', href: BASE + 'blog/' };
  const openBlog = () => { line({ t: 'opening ~/blog ...', c: 'dm' }); window.location.assign(BASE + 'blog/'); };

  function find(p) {
    const s = String(p || '').trim()
      .replace(/^\/home\/[^/]+\/?/, '').replace(/^~\/?/, '').replace(/^(\.\/)+/, '').replace(/\/+$/, '');
    if (s === '' || s === '.' || s === '..' || s === '~' || s === '/') return '~';
    if (s === '/dev') return '/dev';
    if (/^\/dev\//.test(s) && DEV.indexOf(s.slice(5)) >= 0) return s;
    if (s === RESUME) return RESUME;
    if (s === BLOG) return BLOG;
    return files.indexOf(s) >= 0 ? s : null;
  }

  const socials = (me.social || []).filter((s) => s && s.name && safeHref(s.url))
    .map((s) => ({ key: String(s.name).toLowerCase(), url: s.url, host: (String(s.url).match(/^https?:\/\/([^/]+)/i) || [])[1] || s.name }));

  // ---------- prompt ----------
  function setPS() {
    psEl.replaceChildren(el('span', 'u', WHO), document.createTextNode(':'), el('span', 'pa', '~'), document.createTextNode('$'));
  }
  const echoCmd = (raw) => line([{ t: WHO, c: 'u' }, ':', { t: '~', c: 'pa' }, '$ ', raw]);

  // ---------- commands ----------
  const C = {};
  const def = (name, group, desc, fn, hidden) => { C[name] = { g: group, d: desc, f: fn, h: !!hidden }; };
  const GROUPS = ['about', 'files', 'system', 'network', 'shell', 'multivac'];

  def('help', 'shell', 'list commands, or help <command>', (a) => {
    if (a[0]) {
      const c = C[a[0]];
      if (!c || !c.d) return err('help: no help topics match `' + a[0] + "'");
      return line([{ t: a[0], c: 'h' }, '  ', c.d]);
    }
    GROUPS.forEach((g) => {
      const names = Object.keys(C).filter((k) => !C[k].h && C[k].g === g);
      if (!names.length) return;
      line({ t: g, c: 'h' });
      names.forEach((k) => line([{ t: '  ' + pad(k, 12), cmd: k }, { t: C[k].d, c: 'dm' }]));
      line('');
    });
    line({ t: 'tab completes \u00b7 up/down history \u00b7 ctrl+l clears \u00b7 ctrl+c cancels \u00b7 click any command', c: 'dm' });
  });

  // about
  def('whois', 'about', 'who is behind this terminal', (a) => {
    const q = (a[0] || '').toLowerCase();
    if (q === 'multivac' || q === 'ac') return C.multivac.f([]);
    const name = String((me.whois && me.whois.name) || '').toLowerCase();
    if (q && q !== USER && q !== 'me' && name.split(/\s+/).indexOf(q) < 0 && name.replace(/\s+/g, '') !== q) {
      return err('whois: no match for "' + a[0] + '"');
    }
    if (isEmpty(me.whois)) return err('whois: no data');
    show(renderSection('whois'));
  });
  files.filter((k) => k !== 'whois').forEach((k) => def(k, 'about', 'cat ' + k, () => show(renderSection(k))));
  def('resume', 'about', 'full resume', () => show(renderMd(resumeMd())));
  def('blog', 'about', 'old posts, 2007 to 2019 (same as cd blog)', openBlog);
  def('less', 'files', '', (a) => C.cat.f(a.length ? a : [RESUME]), true);
  def('more', 'files', '', (a) => C.cat.f(a.length ? a : [RESUME]), true);
  def('glow', 'files', '', (a) => C.cat.f(a.length ? a : [RESUME]), true);

  // files
  function lsRow(n, dir) {
    const d = dir || n === '.' || n === '..' || n === BLOG;
    const sz = d ? 4096 : n.indexOf('/dev/') === 0 ? 0 : n === RESUME ? resumeMd().length : size(n);
    const name = n.indexOf('/dev/') === 0 ? n.slice(5) : n;
    line([{ t: (d ? 'drwxr-xr-x' : n.indexOf('/dev/') === 0 ? 'crw-rw-rw-' : '-rw-r--r--') + '  1 ' + (n.indexOf('/dev/') === 0 ? 'ac      ac     ' : USER + ' ' + USER) + ' ' + lpad(sz, 5) + '  ', c: 'dm' },
      n === BLOG ? blogLink : d ? { t: name, c: 'dir' } : { t: name, cmd: 'cat ' + n }]);
  }
  def('ls', 'files', 'list files (-l long, -a all)', (a) => {
    const flags = a.filter((x) => x[0] === '-').join('');
    const bad = flags.replace(/[-la1h]/g, '');
    if (bad) return err("ls: invalid option -- '" + bad[0] + "'");
    const long = flags.indexOf('l') >= 0;
    const all = flags.indexOf('a') >= 0;
    const targets = a.filter((x) => x[0] !== '-');
    (targets.length ? targets : ['~']).forEach((x) => {
      const k = find(x);
      if (!k) return err("ls: cannot access '" + x + "': No such file or directory");
      if (k === '/dev') {
        const devs = DEV.map((d) => '/dev/' + d);
        if (long) { line({ t: 'total ' + devs.length, c: 'dm' }); devs.forEach((d) => lsRow(d)); return; }
        return line(devs.reduce((acc, d, i) => acc.concat(i ? ['   '] : [], [{ t: d.slice(5), cmd: 'cat ' + d }]), []));
      }
      if (k === BLOG) {
        if (long) line({ t: 'total ' + posts.length, c: 'dm' });
        return posts.forEach((p) => line([{ t: p.date + '  ', c: 'dm' }, { t: p.title, href: p.url }]));
      }
      if (k !== '~') return long ? lsRow(k) : line({ t: k.replace(/^\/dev\//, ''), cmd: 'cat ' + k });
      const names = (all ? ['.', '..'] : []).concat([BLOG], files, [RESUME]);
      if (long) {
        line({ t: 'total ' + names.length, c: 'dm' });
        names.forEach((n) => lsRow(n));
        return;
      }
      line(names.reduce((acc, n, i) => acc.concat(i ? ['   '] : [], [n === BLOG ? blogLink : n === '.' || n === '..' ? { t: n, c: 'dir' } : { t: n, cmd: 'cat ' + n }]), []));
    });
  });
  def('ll', 'files', 'alias for ls -la', (a) => C.ls.f(['-la'].concat(a)));
  def('cat', 'files', 'print a file: cat work, cat /dev/entropy', async (a) => {
    if (!a.length) return err('usage: cat <file>   (try: ls)');
    for (const t of a) {
      const k = find(t);
      if (!k) { err('cat: ' + t + ': No such file or directory'); continue; }
      if (k === '~' || k === '/dev' || k === BLOG) { err('cat: ' + t + ': Is a directory'); continue; }
      if (k === '/dev/null') continue;
      if (k === '/dev/entropy') { await entropyStream(); continue; }
      if (k === RESUME) { show(renderMd(resumeMd())); continue; }
      show(renderSection(k));
    }
  });
  def('cd', 'files', 'change directory', (a) => {
    const t = a[0] || '~';
    const k = find(t);
    if (!k) return err('cd: no such file or directory: ' + t);
    if (k === '/dev') return line({ t: 'cd: permission denied: /dev (ac owns it)', c: 'err' });
    if (k === BLOG) return openBlog();
    if (k !== '~') return err('cd: not a directory: ' + t);
  });
  def('pwd', 'files', 'print working directory', () => line('/home/' + USER));
  def('tree', 'files', 'show the filesystem', () => {
    line({ t: '.', c: 'dir' });
    const all = files.concat([RESUME]);
    line([{ t: '\u251c\u2500\u2500 ', c: 'dm' }, blogLink]);
    all.forEach((n, i) => line([{ t: i === all.length - 1 ? '\u2514\u2500\u2500 ' : '\u251c\u2500\u2500 ', c: 'dm' }, { t: n, cmd: 'cat ' + n }]));
    line('');
    line({ t: '1 directory, ' + all.length + ' files', c: 'dm' });
  });
  def('grep', 'files', 'search everything: grep <text>', (a) => {
    const q = a.filter((x) => x[0] !== '-').join(' ').toLowerCase();
    if (!q) return err('usage: grep <text>');
    let n = 0;
    files.forEach((k) => renderSection(k).forEach((l) => {
      const s = plain(l);
      if (n < 50 && s.toLowerCase().indexOf(q) >= 0) { n++; line([{ t: k, cmd: 'cat ' + k, c: 'dir' }, { t: ': ', c: 'dm' }, s.trim()]); }
    }));
    if (!n) line({ t: '(no matches)', c: 'dm' });
  });

  // system
  def('uname', 'system', 'system info (-a, -n, -r)', (a) => {
    const f = a.join('');
    if (/a/.test(f)) return line('Multivac ' + HOST + ' ' + KERNEL + ' #1 SMP hyperspace');
    if (/n/.test(f)) return line(HOST);
    if (/r/.test(f)) return line(KERNEL);
    line('Multivac');
  });
  def('hostname', 'system', '', () => line(HOST), true);
  def('whoami', 'system', 'current user', () => line(USER));
  def('date', 'system', 'current date', () => line(stamp()));
  def('uptime', 'system', 'session uptime', () => line(hhmmss() + '  up ' + elapsed() + ' (+ eons),  1 user,  load average: \u221e, \u221e, \u221e'));
  def('neofetch', 'system', 'system summary', () => neofetch());
  def('last', 'system', 'who logged in before you', () => last());
  def('ps', 'system', 'running processes (ps aux)', () => ps());
  def('top', 'system', 'process monitor', () => {
    line('top - ' + hhmmss() + ' up eons,  1 user,  load average: \u221e, \u221e, \u221e');
    line('Tasks:   3 total,   1 running,   2 sleeping,   0 stopped,   0 zombie');
    line('%Cpu(s): 100.0 ac,  0.0 newuser,  0.0 idle');
    line('');
    ps();
  });
  def('df', 'system', 'disk usage of the universe (df -h)', () => df());

  // network
  def('ssh', 'network', 'connect: ssh ' + (socials.map((s) => s.key).join(' | ') || '<host>'), (a) => ssh(a[0]));
  def('curl', 'network', '', () => {
    line(['You are already inside. From a real shell: ', { t: 'man multivac', cmd: 'man multivac' }, { t: ' (see CURL)', c: 'dm' }]);
  }, true);

  // shell
  def('man', 'shell', 'manual: man multivac', (a) => {
    if (!a[0]) return line('What manual page do you want?');
    if (a[0] === 'multivac' || a[0] === 'msh' || a[0] === 'ac') return manMultivac();
    const c = C[a[0]];
    if (!c || !c.d) return err('No manual entry for ' + a[0]);
    line([{ t: a[0], c: 'h' }, '  ', c.d]);
  });
  def('clear', 'shell', 'clear the screen', () => out.replaceChildren());
  def('history', 'shell', 'command history', () => hist.forEach((h, i) => line([{ t: lpad(i + 1, 4) + '  ', c: 'dm' }, { t: h, cmd: h }])));
  def('echo', 'shell', 'print text', (a, raw) => line(raw.replace(/^\s*echo\s?/, '')));
  def('exit', 'shell', 'log out', () => {
    line('logout');
    line({ t: 'Connection to ' + HOST + ' closed.', c: 'dm' });
    line({ t: '[press Enter to reconnect]', c: 'dm' });
    closed = true;
  });
  def('logout', 'shell', '', () => C.exit.f([]), true);
  def('sudo', 'shell', '', () => {
    line({ t: '[sudo] password for ' + USER + ':', c: 'dm' });
    line(USER + ' is not in the sudoers file. This incident will be reported to AC.');
  }, true);
  def('rm', 'shell', '', (a) => err("rm: cannot remove '" + (a.filter((x) => x[0] !== '-')[0] || '') + "': Read-only file system"), true);
  ['vi', 'vim', 'nano', 'emacs', 'touch', 'mkdir'].forEach((e) => def(e, 'shell', '', () => err(e + ': Read-only file system'), true));

  // multivac
  def('ask', 'multivac', 'ask Multivac a question', (a) => {
    const q = a.join(' ').trim();
    if (!q) return err('usage: ask <question>');
    if (answered) {
      line({ t: 'The question has been answered.', c: 'mv' });
      return;
    }
    line({ t: 'INSUFFICIENT DATA FOR MEANINGFUL ANSWER.', c: 'mv' });
    if (/entropy/i.test(q) && /revers/i.test(q)) {
      asked = Math.min(ASKS, asked + 1);
      if (asked >= ASKS) return letThereBeLight();
      line({ t: 'collecting data ... (' + asked + '/' + ASKS + ')', c: 'dm' });
    }
  });
  def('multivac', 'multivac', 'about this machine', () => show([
    '',
    { t: 'MULTIVAC', c: 'mv' },
    'Named after the computer in Isaac Asimov\'s "The Last Question" (1956).',
    ['There is one question it keeps being asked. Try ', { t: 'ask how can entropy be reversed?', cmd: 'ask how can entropy be reversed?' }],
    ['See also ', { t: 'neofetch', cmd: 'neofetch' }, ', ', { t: 'last', cmd: 'last' }, ', ', { t: 'man multivac', cmd: 'man multivac' }, '.'],
    '',
  ]));
  def('ac', 'multivac', '', () => C.multivac.f([]), true);

  // ---------- Asimov pieces ----------
  const ART = [
    '   .  *  .',
    ' *  .---.  *',
    '   (  *  )',
    " .  '---'  .",
    '   *  .  *',
  ];
  const ART_W = 15;
  const FADE = ['#f2f5ef', '#f0b35a', '#d9893a', '#a65d2c', '#6e3c22', '#3d2218', '#1e120d', '#000000'];
  const LIT = ['#fff8e7', '#ffe9a8', '#ffd479', '#f0b35a', '#ffd479', '#ffe9a8', '#fff8e7', '#ffffff'];

  function entropyBar() {
    const cells = 12;
    const full = answered ? 0 : Math.max(0, cells - Math.round((asked / ASKS) * cells));
    return '\u2588'.repeat(full) + '\u2591'.repeat(cells - full);
  }
  function neofetch() {
    const rows = [
      [{ t: WHO, c: 'u' }],
      [{ t: '-'.repeat(WHO.length), c: 'dm' }],
      ['OS', 'Multivac ' + KERNEL],
      ['Host', HOST + ' (hyperspace)'],
      ['Kernel', KERNEL],
      ['Uptime', elapsed() + ' (+ eons)'],
      ['Shell', 'msh'],
      ['Lineage', LINEAGE],
      ['Users', 'adell, lupov, jerrodd, vj-23x, mq-17j, zee prime, dee sub wun, man'],
      ['Stars', answered ? 'one, and then more' : 'burning out'],
      ['Entropy', entropyBar() + '  ' + (answered ? 'reversed' : 'increasing')],
      ['Data', answered ? 'sufficient' : 'insufficient (' + asked + '/' + ASKS + ')'],
      ['Question', 'how can entropy be reversed?  [' + (answered ? 'answered' : 'pending') + ']'],
      [''],
      (answered ? LIT : FADE).map((c) => ({ t: '\u2588\u2588\u2588', color: c })),
    ].map((r) => (typeof r[0] === 'string' && r.length === 2 ? [{ t: pad(r[0] + ':', 10), c: 'h' }, r[1]] : r));
    const artCls = answered ? 'h' : 'dm';
    if (cols() < ART_W + 10 + LINEAGE.length + 2) {
      rows.forEach((r) => line(r));
      return;
    }
    const n = Math.max(ART.length, rows.length);
    for (let i = 0; i < n; i++) {
      const a = ART[i - 2] || '';
      line([{ t: rpad(a, ART_W), c: artCls }].concat(rows[i] || []));
    }
  }

  function last() {
    const L = [
      ['newuser', 'ttys000', 'browser', stamp().slice(0, 21), 'still logged in'],
      ['ac', 'hyper0', 'hyperspace', 'epoch unknown', 'still logged in'],
      ['man', 'cosmic0', 'cosmic-ac', 'epoch unknown', 'gone - merged'],
      ['deesub', 'univ1', 'universal-ac', 'epoch unknown', 'gone'],
      ['zeeprime', 'univ0', 'universal-ac', 'epoch unknown', 'gone'],
      ['mq-17j', 'gal1', 'galactic-ac', 'epoch unknown', 'gone'],
      ['vj-23x', 'gal0', 'galactic-ac', 'epoch unknown', 'gone'],
      ['jerrodd', 'micro0', 'microvac', 'epoch unknown', 'gone'],
      ['lupov', 'pts/1', 'multivac', 'Sat May 21 2061', 'gone'],
      ['adell', 'pts/0', 'multivac', 'Sat May 21 2061', 'gone'],
    ];
    L.forEach((r, i) => line([
      { t: rpad(r[0], 10), c: i === 0 ? 'u' : '' },
      { t: rpad(r[1], 9) + rpad(r[2], 14) + rpad(r[3], 23), c: 'dm' },
      { t: r[4], c: /still/.test(r[4]) ? 'h' : 'dm' },
    ]));
    line('');
    line({ t: 'wtmp begins Sat May 21 2061', c: 'dm' });
  }

  function ps() {
    line({ t: 'USER       PID  %CPU %MEM  TTY      STAT  START  TIME  COMMAND', c: 'dm' });
    line([{ t: 'ac           1 ' + (answered ? '  0.0' : '100.0') + '    \u221e  hyper0   ' + (answered ? 'Z ' : 'R ') + '    2061       \u221e  ', c: '' },
      { t: answered ? '[ac] <defunct: question answered>' : 'ac --collect-data --question="how can entropy be reversed?"', c: answered ? 'dm' : 'h' }]);
    line('newuser   ' + 4000 + '   0.0  0.1  ttys000  Ss    ' + hhmmss().slice(0, 5) + '   0:00  -msh');
    line('newuser   ' + 4001 + '   0.0  0.0  ttys000  R+    ' + hhmmss().slice(0, 5) + '   0:00  ps aux');
  }

  function df() {
    const pct = (x) => lpad(Math.round(x) + '%', 5);
    const rows = [
      ['Filesystem', 'Size', 'Used', 'Avail', 'Use%', 'Mounted on'],
      ['/dev/hyperspace', '\u221e', '0', '\u221e', pct(0), '/ac'],
      ['/dev/stars', '1.0Y', answered ? '0.01Y' : '0.99Y', answered ? '0.99Y' : '0.01Y', pct(answered ? 1 : 99), '/stars'],
      ['/dev/entropy', 'MAX', answered ? '0' : 'MAX', answered ? 'MAX' : '0', pct(answered ? 0 : 100), '/'],
      ['/dev/data', '6.0Q', asked + '.0Q', (ASKS - asked) + '.0Q', pct(answered ? 100 : (asked / ASKS) * 100), '/question'],
    ];
    rows.forEach((r, i) => {
      const s = rpad(r[0], 17) + lpad(r[1], 5) + lpad(r[2], 7) + lpad(r[3], 7) + lpad(r[4], 6) + '  ' + r[5];
      line(i === 0 ? { t: s, c: 'dm' } : (/(100|99)%/.test(r[4]) ? { t: s, c: 'h' } : s));
    });
  }

  async function entropyStream() {
    const CH = '@%#*+=-:.';
    const w = Math.min(64, cols() - 2);
    const steps = 22;
    for (let i = 0; i < steps; i++) {
      const density = 1 - i / (steps - 1);
      let s = '';
      for (let j = 0; j < w; j++) {
        s += Math.random() < density ? CH[Math.min(CH.length - 1, Math.floor((1 - density) * CH.length + Math.random() * 3))] : ' ';
      }
      line({ t: s.replace(/\s+$/, '') || ' ', c: i > steps * 0.6 ? 'dm' : '' });
      scroll();
      await pause(70);
    }
    line({ t: answered ? '-- stream reversed: there is light --' : '-- heat death reached. insufficient data. --', c: 'mv' });
  }

  async function ssh(target) {
    if (!target) {
      err('usage: ssh <host>');
      if (socials.length) line([{ t: 'known hosts: ', c: 'dm' }].concat(socials.reduce((acc, s, i) => acc.concat(i ? [' '] : [], [{ t: s.key, cmd: 'ssh ' + s.key }]), [])));
      return;
    }
    const t = target.toLowerCase().replace(/^.*@/, '');
    const s = socials.find((x) => x.key === t || x.host.toLowerCase() === t || x.host.toLowerCase().replace(/^www\./, '') === t);
    if (!s) return err('ssh: Could not resolve hostname ' + target + ': Name or service not known');
    let d = line({ t: 'Connecting to ' + s.host + ' port 22 ', c: 'dm' });
    await dots(d, 6, 90);
    line({ t: 'Routing through hyperspace via ' + HOST + ' ... ok', c: 'dm' });
    await pause(250);
    d = line({ t: 'Authenticating as ' + USER + ' ', c: 'dm' });
    await dots(d, 4, 120);
    line({ t: 'INSUFFICIENT DATA FOR MEANINGFUL ANSWER. falling back to https.', c: 'mv' });
    line([{ t: 'Connection established: ', c: 'dm' }, { t: s.url, href: s.url }, { t: '  (click to open)', c: 'dm' }]);
  }

  function manMultivac() {
    const base = (location.origin && location.origin !== 'null' ? location.origin : '') + BASE;
    const H = (t) => line({ t: t, c: 'h' });
    const I = (t) => line('       ' + t);
    line([{ t: 'MULTIVAC(1)', c: 'dm' }, { t: '                 Asimov Manual                 ', c: 'dm' }, { t: 'MULTIVAC(1)', c: 'dm' }]);
    line('');
    H('NAME');
    I('multivac - a terminal that is still collecting data');
    line('');
    H('SYNOPSIS');
    I('help | whois | cat <file> | ls [-la] | ask <question>');
    line('');
    H('DESCRIPTION');
    I('A static, read-only shell for ' + ((me.whois && me.whois.name) || USER) + '.');
    I('Named after the computer in Isaac Asimov\'s "The Last Question" (1956).');
    I('It has been asked one question for a very long time.');
    line('');
    H('CURL');
    I('The same files are served as plain text:');
    TXT.filter((k) => files.indexOf(k) >= 0).forEach((k) => line(['         curl ', { t: base + k + '.txt', href: BASE + k + '.txt' }]));
    line('');
    H('FILES');
    I(files.join('  ') + '  ' + RESUME + '  /dev/entropy  /dev/null');
    line('');
    H('BUGS');
    I('INSUFFICIENT DATA FOR MEANINGFUL ANSWER.');
    line('');
    H('SEE ALSO');
    I('whois(1), last(1), neofetch(1), "The Last Question" (Asimov, 1956)');
    line('');
  }

  function letThereBeLight() {
    answered = true;
    out.replaceChildren();
    root.classList.add('void', 'off');
    const finish = () => {
      root.classList.remove('void', 'off');
      line('');
      line({ t: 'LET THERE BE LIGHT', c: 'mv big' });
      line('');
      inp.focus({ preventScroll: true });
    };
    if (REDUCE) { finish(); return; }
    return sleep(1500).then(finish);
  }

  // ---------- boot ----------
  async function boot() {
    try { await bootSteps(); }
    catch (e) { line({ t: 'boot error: ' + ((e && e.message) || e), c: 'err' }); }
    finally { busy = false; skip = false; root.classList.remove('off'); inp.placeholder = 'help'; setPS(); }
  }
  async function bootSteps() {
    busy = true;
    root.classList.add('off');
    out.replaceChildren();
    line({ t: 'Last login: ' + stamp() + ' on ttys000', c: 'dm' });
    line('');
    await typeLine('M U L T I V A C', 'mv', 40);
    line('');
    await pause(250);
    let d = line({ t: '> identify user ', c: 'dm' });
    await dots(d, 8, 70);
    d.append(' ' + USER);
    d = line({ t: '> query: who is ' + USER + '?' + ' ', c: 'dm' });
    await dots(d, 14, 70);
    await pause(350);
    line('');
    await typeLine('-=INSUFFICIENT DATA FOR MEANINGFUL ANSWER=-', 'mv', 25);
    line('');
    line(['Type ', { t: 'help', cmd: 'help' }, ' for a list of available commands, or open ', blogLink]);
    line('');
    busy = false;
    skip = false;
    root.classList.remove('off');
    inp.placeholder = 'help';
    setPS();
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) inp.focus({ preventScroll: true });
  }

  // ---------- execution ----------
  function tokenize(s) {
    const r = [];
    s.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (m, a, b, c) => { r.push(a != null ? a : b != null ? b : c); return m; });
    return r;
  }
  async function exec(raw) {
    if (busy) return;
    raw = String(raw || '');
    if (closed) {
      closed = false;
      skip = true;
      await boot();
      return;
    }
    inp.placeholder = '';
    echoCmd(raw);
    const s = raw.trim();
    if (s) {
      if (hist[hist.length - 1] !== s) hist.push(s);
      if (hist.length > 200) hist.shift();
    }
    hi = hist.length;
    if (s) {
      busy = true;
      root.classList.add('off');
      try {
        for (const part of s.split(/\s*(?:&&|;)\s*/).filter(Boolean)) {
          const args = tokenize(part);
          const name = (args.shift() || '').toLowerCase();
          const c = C[name];
          if (c) await c.f(args, part);
          else if (/\?\s*$/.test(part)) await C.ask.f(tokenize(part));
          else err('msh: command not found: ' + name + "   (try 'help')");
        }
      } catch (e) {
        err('msh: internal error');
      }
      busy = false;
      skip = false;
      root.classList.remove('off');
    }
    setPS();
    scroll();
    if (document.activeElement !== inp && window.matchMedia && window.matchMedia('(pointer: fine)').matches) inp.focus({ preventScroll: true });
  }

  // ---------- completion ----------
  function complete() {
    const v = inp.value;
    const m = v.match(/^(.*?)(\S*)$/);
    const head = m[1];
    const last = m[2];
    const cmdName = head.trim().split(/\s+/)[0];
    let pool;
    if (!head.trim()) pool = Object.keys(C).filter((k) => !C[k].h);
    else if (cmdName === 'ssh') pool = socials.map((s) => s.key);
    else if (cmdName === 'man') pool = Array.from(new Set(['multivac'].concat(Object.keys(C).filter((k) => !C[k].h))));
    else pool = files.concat([RESUME, BLOG], DEV.map((d) => '/dev/' + d));
    const cands = pool.filter((k) => k.indexOf(last) === 0);
    if (!cands.length) return;
    if (cands.length === 1) { inp.value = head + cands[0] + ' '; return; }
    let pre = cands[0];
    cands.forEach((c) => { while (c.indexOf(pre) !== 0) pre = pre.slice(0, -1); });
    if (pre.length > last.length) { inp.value = head + pre; return; }
    echoCmd(v);
    line(cands.join('   '), 'dm');
    scroll();
  }

  // ---------- events ----------
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = inp.value;
    inp.value = '';
    exec(v);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!inp.value && inp.placeholder) { inp.value = inp.placeholder + ' '; return; }
      complete();
      return;
    }
    if (e.key === 'ArrowUp') { if (hi > 0) { hi--; inp.value = hist[hi] || ''; } e.preventDefault(); return; }
    if (e.key === 'ArrowDown') { if (hi < hist.length) { hi++; inp.value = hist[hi] || ''; } e.preventDefault(); return; }
    if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); out.replaceChildren(); return; }
    if (e.ctrlKey && (e.key === 'c' || e.key === 'C') && !window.getSelection().toString()) {
      e.preventDefault();
      echoCmd(inp.value + '^C');
      inp.value = '';
    }
  });
  window.addEventListener('keydown', () => { if (busy) skip = true; });
  out.addEventListener('click', (e) => {
    const a = e.target.closest('a.run');
    if (!a) return;
    e.preventDefault();
    exec(a.dataset.cmd);
  });
  root.addEventListener('click', (e) => {
    if (busy) { skip = true; return; }
    if (e.target.closest('a')) return;
    if (window.getSelection && window.getSelection().toString()) return;
    inp.focus({ preventScroll: true });
  });

  inp.setAttribute('aria-label', 'command');
  setPS();
  boot().then(() => {
    const q = new URLSearchParams(window.location.search).get('cmd');
    if (q) exec(q.slice(0, 200));
  });
})();
