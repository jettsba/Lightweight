/** The sign-in email.
 *
 *  Email is not the web: tables and inline styles only, no CSS variables, no custom fonts
 *  (Gmail strips `@font-face`, so the display face would silently fall back anyway). Gmail and
 *  Outlook can invert a dark palette in dark mode, so nothing may depend on the ink ground —
 *  the code has to read on white too, which is why it is bone-on-ink inside a bordered cell
 *  rather than relying on the page colour.
 *
 *  The code is selectable text, never an image: people copy it. It is in the subject line as
 *  well, so it is readable from the notification without opening anything. */
export function loginCodeEmail(code: string, minutes: number): { subject: string; html: string; text: string } {
  const subject = `${code} is your Lightweight code`;

  const text = [
    'LIGHTWEIGHT',
    '',
    `Your sign-in code: ${code}`,
    '',
    `It works for ${minutes} minutes and once only.`,
    'If you did not ask for it, nothing has happened — ignore this message.',
  ].join('\n');

  // Spaced characters read as a code rather than a number, and stop mail clients from
  // turning six digits into a phone link.
  const spaced = code.split('').join('&#8202;');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="color-scheme" content="dark light"></head>
<body style="margin:0;padding:0;background:#0b0a09;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#0b0a09;">
<tr><td align="center" style="padding:40px 20px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:420px;">
    <tr><td style="padding-bottom:28px;font:700 15px/1 Arial,Helvetica,sans-serif;letter-spacing:.22em;color:#e9e1cd;">
      LIGHTWEIGHT
    </td></tr>
    <tr><td style="padding-bottom:10px;font:400 14px/1.5 Arial,Helvetica,sans-serif;color:#aaa294;">
      Your sign-in code
    </td></tr>
    <tr><td align="center" style="padding:22px 10px;border:2px solid #e9e1cd;">
      <span style="font:700 40px/1 Arial,Helvetica,sans-serif;letter-spacing:.14em;color:#e9e1cd;">${spaced}</span>
    </td></tr>
    <tr><td style="padding-top:18px;font:400 13px/1.6 Arial,Helvetica,sans-serif;color:#aaa294;">
      It works for ${minutes} minutes and once only.
    </td></tr>
    <tr><td style="padding-top:24px;border-top:1px solid #3a3733;font:400 12px/1.6 Arial,Helvetica,sans-serif;color:#6f6a61;">
      Did not ask for this? Nothing has happened. Ignore the message.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
