export interface Mailer {
  send(to: string, subject: string, html: string, text: string): Promise<void>;
}

export interface MailConfig {
  transport: string;
  apiKey?: string;
  from?: string;
  replyTo?: string;
}

/** Writes the message to stdout instead of sending it. Development and CI: the code is read
 *  out of the server log. `main.ts` refuses to start with this transport in production. */
const consoleMailer: Mailer = {
  async send(to, subject, _html, text) {
    console.log(`\n──── mail to ${to}\n     ${subject}\n${text.replace(/^/gm, '     ')}\n────\n`);
  },
};

/** Resend. One POST; the provider is behind this interface so swapping it is one file. */
function resendMailer(cfg: MailConfig): Mailer {
  return {
    async send(to, subject, html, text) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({ from: cfg.from, to, subject, html, text, ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}) }),
      });
      if (!res.ok) {
        throw new Error(`mail provider refused the message (${res.status}): ${(await res.text()).slice(0, 300)}`);
      }
    },
  };
}

export function makeMailer(cfg: MailConfig): Mailer {
  return cfg.transport === 'resend' ? resendMailer(cfg) : consoleMailer;
}
