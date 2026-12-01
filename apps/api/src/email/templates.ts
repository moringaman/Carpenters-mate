const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const layout = (title: string, body: string) => `<!doctype html>
<html><body style="margin:0;background:#f4f2ef;font-family:Inter,Segoe UI,Arial,sans-serif;color:#1e1a17">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<div style="font-weight:800;font-size:18px;margin-bottom:18px">Carpenter's Mate</div>
<div style="background:#fff;border-radius:16px;padding:24px">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body}
</div></div></body></html>`;

const button = (href: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#e8834a;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">${esc(label)}</a></p>`;

export function magicLinkEmail(link: string, minutes: number) {
  return {
    subject: "Your Carpenter's Mate sign-in link",
    html: layout(
      'Sign in to Carpenter’s Mate',
      `<p>Tap the button to sign in. The link works once and expires in ${minutes} minutes.</p>
${button(link, 'Sign in')}
<p style="font-size:13px;color:#5e5750">If you didn't ask for this, you can ignore this email.</p>`,
    ),
    text: `Sign in to Carpenter's Mate (the link works once and expires in ${minutes} minutes):\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    template: {
      type: 'account_verification',
      fields: { verification_link: link, expiry_minutes: minutes },
    },
  };
}

export function planEmail(title: string, link: string) {
  return {
    subject: `Your free ${title} plan`,
    html: layout(
      `Your ${title} plan`,
      `<p>Here's your printable plan: drawings, the full cut list, tools and every build step.</p>
${button(link, 'Open the plan')}
<p style="font-size:13px;color:#5e5750">Open it on a computer and choose Print, or Save as PDF.</p>`,
    ),
    text: `Here's your printable ${title} plan:\n${link}\n\nOpen it on a computer and choose Print, or Save as PDF.`,
    template: {
      type: 'generic',
      fields: { plan_title: title, plan_link: link },
    },
  };
}
