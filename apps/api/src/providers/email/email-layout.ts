/**
 * The branded frame every Vahak email sits in.
 *
 * Inline styles and a single table layout, because that is what email clients
 * render reliably. Callers pass pre-built `<tr>` rows and must escape every
 * value they interpolate with `escapeHtml`.
 */

/** Vahak's orange, and the ink that stays readable on it. */
export const EMAIL_ACCENT = '#ff6200';
export const EMAIL_ON_ACCENT = '#170900';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function brandedEmailHtml(rows: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f3efec;font-family:Arial,Helvetica,sans-serif;color:#170900;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:32px;">
            <tr><td style="border-bottom:3px solid ${EMAIL_ACCENT};padding-bottom:16px;"><span style="font-size:18px;font-weight:bold;">VorldX Vahak</span><br /><span style="font-size:12px;color:#6b625c;">A VorldX Saarthi product</span></td></tr>
            <tr><td style="font-size:0;line-height:24px;">&nbsp;</td></tr>
${rows}
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
