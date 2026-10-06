// Local preview for the transactional email, so the layout is never tried out on real people.
//
//   node scripts/mail-preview.mjs              → http://localhost:5174
//   node scripts/mail-preview.mjs --send ME@…  → actually send one, using .env for the keys
//
// The template is re-imported on every request, so editing `server/mail-templates.ts` and
// hitting refresh is the whole loop — no build, no restart.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.MAIL_PREVIEW_PORT ?? process.env.PORT ?? 5174);
const ORIGIN = `http://localhost:${PORT}`;

/** Fresh every time: the query string defeats the ESM module cache so edits show on refresh. */
async function render(code, minutes) {
  const m = await import(`../server/mail-templates.ts?t=${Date.now()}`);
  return m.loginCodeEmail(code, minutes, ORIGIN);
}

// ---------------------------------------------------------------- send mode

const sendAt = process.argv.indexOf('--send');
if (sendAt !== -1) {
  const to = process.argv[sendAt + 1];
  if (!to) {
    console.error('usage: node --env-file=.env scripts/mail-preview.mjs --send you@example.com');
    process.exit(1);
  }
  if (!process.env.MAIL_API_KEY) {
    console.error('MAIL_API_KEY is not set. Run it as:\n  node --env-file=.env scripts/mail-preview.mjs --send ' + to);
    process.exit(1);
  }
  const { makeMailer } = await import('../server/mail.ts');
  // A real send has to point at the real origin, or the header image 404s in the inbox.
  const mail = await (async () => {
    const m = await import('../server/mail-templates.ts');
    return m.loginCodeEmail('123456', 15, process.env.APP_ORIGIN ?? 'https://app.lightweight.lol');
  })();
  const mailer = makeMailer({
    transport: process.env.MAIL_TRANSPORT ?? 'resend',
    apiKey: process.env.MAIL_API_KEY,
    from: process.env.MAIL_FROM,
    replyTo: process.env.MAIL_REPLY_TO,
  });
  await mailer.send(to, mail.subject, mail.html, mail.text);
  console.log(`sent to ${to} — the code in it is a fake 123456, it will not sign anyone in`);
  process.exit(0);
}

// ---------------------------------------------------------------- preview mode

/** Strips every background declaration and drops the mail onto the client's own white ground —
 *  what a client that honours colours but not backgrounds would actually show. The white has to
 *  be forced here rather than left to the iframe, or the pane inherits the preview's dark chrome
 *  and reports a pass it has not earned. */
const stripBackgrounds = (html) =>
  html
    .replace(/\s*bgcolor="[^"]*"/g, '')
    .replace(/background:#[0-9a-f]{3,8};?/gi, '')
    .replace('</head>', '<style>html,body{background:#ffffff !important;}</style></head>');

const SHELL = (code, minutes) => `<!doctype html>
<meta charset="utf-8"><title>Email preview</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; background:#15130f; color:#e9e1cd;
         font:14px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace; }
  header { padding:14px 18px; border-bottom:1px solid #3a3733; display:flex; gap:18px;
           align-items:center; flex-wrap:wrap; position:sticky; top:0; background:#15130f; z-index:2; }
  label { color:#aaa294; }
  input { background:#0b0a09; color:#e9e1cd; border:1px solid #3a3733; padding:6px 8px;
          font:inherit; width:7em; }
  .panes { display:flex; gap:18px; padding:18px; align-items:flex-start; overflow-x:auto; }
  .pane { flex:none; }
  .pane h2 { font:600 12px/1 inherit; letter-spacing:.08em; text-transform:uppercase;
             color:#aaa294; margin:0 0 8px; }
  .pane p { margin:6px 0 0; color:#6f6a61; font-size:11px; max-width:40ch; }
  iframe { border:1px solid #3a3733; background:transparent; display:block; }
</style>
<header>
  <strong>Lightweight · email preview</strong>
  <span><label>code</label> <input id="code" value="${code}"></span>
  <span><label>minutes</label> <input id="min" value="${minutes}" style="width:4em"></span>
  <a href="/raw" target="_blank" style="color:#ef4a3c">open raw</a>
  <span style="color:#6f6a61">edit server/mail-templates.ts → refresh</span>
</header>
<div class="panes">
  <div class="pane"><h2>Apple Mail · 375</h2>
    <iframe src="/raw" width="375" height="620"></iframe></div>
  <div class="pane"><h2>Gmail · no web font · 375</h2>
    <iframe src="/raw?font=0" width="375" height="620"></iframe>
    <p>Gmail strips @font-face. The wordmark is baked, so only the code falls back.</p></div>
  <div class="pane"><h2>Desktop · 640</h2>
    <iframe src="/raw" width="640" height="620"></iframe></div>
  <div class="pane"><h2>Images off · 375</h2>
    <iframe src="/raw?images=0" width="375" height="620"></iframe>
    <p>Outlook's default, and Gmail's for an unknown sender.</p></div>
  <div class="pane"><h2>Backgrounds stripped</h2>
    <iframe src="/raw?bg=0" width="375" height="620"></iframe>
    <p>Worst case: a client that drops bgcolor and inline background. Shows whether the text
       survives on the client's own ground.</p></div>
</div>
<script>
  const q = () => '?code=' + encodeURIComponent(code.value) + '&minutes=' + encodeURIComponent(min.value);
  const reload = () => document.querySelectorAll('iframe').forEach((f) => {
    const u = new URL(f.src, location.origin);
    const extra = ['images', 'bg', 'font'].filter((k) => u.searchParams.has(k)).map((k) => '&' + k + '=0').join('');
    f.src = '/raw' + q() + extra;
  });
  code.addEventListener('input', reload);
  min.addEventListener('input', reload);
</script>`;

createServer(async (req, res) => {
  const url = new URL(req.url, ORIGIN);
  try {
    const asset = url.pathname.match(/^\/email\/([\w.-]+\.(png|woff2))$/);
    if (asset) {
      const buf = await readFile(join(ROOT, 'public/email', asset[1]));
      const type = asset[2] === 'png' ? 'image/png' : 'font/woff2';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', 'access-control-allow-origin': '*' }).end(buf);
      return;
    }
    const code = (url.searchParams.get('code') ?? '481902').replace(/\D/g, '').padEnd(6, '0').slice(0, 6);
    const minutes = Number(url.searchParams.get('minutes')) || 15;

    if (url.pathname === '/raw') {
      const mail = await render(code, minutes);
      let html = mail.html;
      if (url.searchParams.get('images') === '0') html = html.replace(/src="[^"]*"/g, 'src="about:blank"');
      if (url.searchParams.get('bg') === '0') html = stripBackgrounds(html);
      // Gmail drops @font-face: without this pane the preview only ever shows Apple Mail.
      if (url.searchParams.get('font') === '0') html = html.replace(/<!--\[if !mso\]><!-->[\s\S]*?<!--<!\[endif\]-->/, '');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
      return;
    }
    if (url.pathname === '/text') {
      const mail = await render(code, minutes);
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
        .end(`Subject: ${mail.subject}\n\n${mail.text}`);
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      .end(SHELL(code, minutes));
  } catch (e) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }).end(String(e?.stack ?? e));
  }
}).listen(PORT, () => {
  console.log(`email preview on ${ORIGIN}  ·  edit server/mail-templates.ts and refresh`);
});
