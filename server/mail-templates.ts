/** The sign-in email.
 *
 *  Composed like the home screen: a dithered plate, the name in display type under it, then
 *  the data. Email is not the web, so every part of that is placed where it survives:
 *
 *  - The plate and the wordmark are one image (`scripts/dither/build_email.py`), with the
 *    wordmark baked in real Tektur 900 at 75% width. Gmail strips `@font-face`, and a system
 *    font standing in for the display voice is the one thing the brand refuses. The image's
 *    `alt` is the same word, styled, so with images off the mail still opens on the name.
 *  - The code is live text, never an image: people copy it, and an image URL carrying a code
 *    would leave it in proxies and logs. It is set in Tektur where the client loads the face
 *    (Apple Mail, iOS Mail) and in a plain sans elsewhere. Six near-square cells, the way the sign-in
 *    screen draws it, framed in Signal Red: a red frame means "look at this". No whitespace
 *    between the cells, so selecting the row copies six digits and nothing else.
 *  - Everything else is the app's body setting — small caps, open tracking — which falls back
 *    to Arial gracefully because it is quiet on purpose.
 *
 *  This is a dark design and it depends on the ink ground: bone on white is 1.3:1. Every
 *  background is therefore declared twice — `bgcolor` attribute and inline `background` —
 *  because Outlook's Word engine honours the attribute and ignores the style. `npm run mail`
 *  previews all of this, including images off and backgrounds stripped. */
export function loginCodeEmail(
  code: string,
  minutes: number,
  origin = 'https://app.lightweight.lol',
): { subject: string; html: string; text: string } {
  const subject = `${code} is your Lightweight code`;

  const text = [
    'LIGHTWEIGHT',
    '',
    `Your sign-in code: ${code}`,
    '',
    `Active for ${minutes} minutes. Enter it in the app.`,
    '',
    'Did not ask for this? Nothing has happened.',
    'Ignore the message.',
    '',
    'lightweight.lol',
  ].join('\n');

  // Shown in the inbox list after the subject. Without one, clients pull the first text they
  // find — here the alt text of the header image.
  const preheader = `Active for ${minutes} minutes. Enter it in the app.`;

  const INK = '#0b0a09';
  const BONE = '#e9e1cd';
  const MUTED = '#aaa294'; // 7.8:1 on ink
  const QUIET = '#857f74'; // 5.0:1 — the dimmest text that still clears 4.5 at 12px
  const RULE = '#4e4b44'; // the app's 30% bone line, flattened: clients drop rgba borders
  const SIGNAL = '#ef4a3c';

  // The display face for the clients that load it; the stack after it is for the ones that do not.
  // No Arial Narrow: standing in for Tektur it stretches digits and caps vertically.
  const TEKTUR = `'Tektur Variable',Arial,Helvetica,sans-serif`;
  const BODY = `font-family:${TEKTUR};font-size:12px;line-height:1.55;font-weight:500;letter-spacing:.06em;text-transform:uppercase;`;

  const cell = (d: string) =>
    `<span class="cell" style="display:inline-block;width:46px;height:58px;margin:0 3px;border:2px solid ${SIGNAL};` +
    `font-family:${TEKTUR};font-size:34px;line-height:58px;font-weight:900;font-stretch:100%;` +
    `color:${BONE};text-align:center;mso-line-height-rule:exactly;">${d}</span>`;
  const cells = code.split('').map(cell).join('');

  const html = `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<title>${subject}</title>
<!--[if !mso]><!-->
<style>
  @font-face {
    font-family: 'Tektur Variable';
    src: url('${origin}/email/tektur.woff2') format('woff2');
    font-weight: 400 900;
    font-stretch: 75% 100%;
    font-display: swap;
  }
</style>
<!--<![endif]-->
<!--[if mso]><style>* { font-family: Arial, Helvetica, sans-serif !important; }</style><![endif]-->
<style>
  /* An enhancement only: every rule here is also set inline. */
  @media (max-width: 480px) {
    .wrap { padding: 28px 16px 36px !important; }
  }
  /* Six 50px cells and their gaps are 336px: they fit a 375 phone, not a 320 one. */
  @media (max-width: 374px) {
    .cell { width: 40px !important; height: 52px !important; margin: 0 2px !important;
            font-size: 30px !important; line-height: 52px !important; }
  }
  a { color: inherit !important; text-decoration: none !important; }
</style>
</head>
<body style="margin:0;padding:0;background:${INK};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${INK}" style="background:${INK};">
<tr><td align="center" class="wrap" bgcolor="${INK}" style="padding:36px 20px 44px;background:${INK};">
  <table role="presentation" width="440" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:440px;">

    <tr><td align="center" style="font-size:0;line-height:0;">
      <img src="${origin}/email/header.png" width="440" height="257" alt="LIGHTWEIGHT"
           style="display:block;width:100%;max-width:440px;height:auto;border:0;margin:0 auto;
                  color:${BONE};background:${INK};font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:1.2;
                  font-weight:700;letter-spacing:.18em;text-align:center;">
    </td></tr>

    <tr><td align="center" style="padding-top:34px;font-size:0;line-height:0;white-space:nowrap;">${cells}</td></tr>

    <tr><td align="center" style="padding-top:18px;${BODY}color:${MUTED};">
      Your sign-in code, active for ${minutes}&nbsp;minutes.<br>
      Enter it in the app.
    </td></tr>

    <tr><td style="padding:36px 10px 0;font-size:0;line-height:0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td height="1" bgcolor="${RULE}" style="height:1px;background:${RULE};font-size:0;line-height:0;">&nbsp;</td></tr>
      </table>
    </td></tr>

    <tr><td align="center" style="padding-top:22px;${BODY}color:${QUIET};">
      Didn’t ask for this? Nothing has happened.<br>
      Ignore the message.
    </td></tr>

    <tr><td align="center" style="padding-top:22px;${BODY}color:${QUIET};">
      <span style="color:${MUTED};">lightweight.lol</span>
    </td></tr>

  </table>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
