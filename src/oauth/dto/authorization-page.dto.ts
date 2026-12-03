import type { Page } from '../oauth.entity';

function escape(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
export function loginHtml(page: Extract<Page, { kind: 'login' }>) {
  const inputs = Object.entries(page.params)
    .filter(([, v]) => typeof v === 'string')
    .map(
      ([k, v]: [string, string]) =>
        `<input type="hidden" name="${escape(k)}" value="${escape(v)}">`,
    )
    .join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>Authorize MCP access</title>
    <main><h1>Authorize MCP access</h1><p>Allow <strong>${escape(page.client.name)}</strong> to read and change your finance data? After login you will return to <strong>${escape(new URL(page.params.redirect_uri!).host)}</strong>.</p>
    ${page.retry ? '<p role="alert">Login failed. Check your credentials and confirm your email.</p>' : ''}
    <form method="post" action="authorize">${inputs}
    <label>Email <input type="email" name="email" required autocomplete="username"></label>
    <label>Password <input type="password" name="password" required autocomplete="current-password"></label>
    <button>Log in and allow access</button></form></main></html>`;
}
