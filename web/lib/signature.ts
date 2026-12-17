// Turns a signature written as simple text into email HTML. Used by the sender and by the preview in "My email".
// **text** is bold, a line saying [logo] is where the logo goes, web and email addresses become links.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s: string) => esc(s)
  .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
  .replace(/(https?:\/\/[^\s<]+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, (m, url) => `<a href="${url ? m : `mailto:${m}`}">${m}</a>`);

export function signatureHtml(signature: string, logoSrc: string | null) {
  const img = logoSrc ? `<img src="${logoSrc}" alt="Logo" width="230" style="display:block;border:0;max-width:230px;height:auto;margin:6px 0">` : '';
  let placed = false;
  const lines = signature.split('\n').map(l => {
    if (/^\s*\[logo\]\s*$/i.test(l)) { placed = true; return img; }
    return rich(l) + '<br>';
  });
  if (!placed && img) lines.push(img);
  return lines.join('');
}
export const signatureText = (signature: string) => signature.replace(/^[ \t]*\[logo\][ \t]*\n?/gim, '').replace(/\*\*([^*\n]+)\*\*/g, '$1');
export const emailHtml = (body: string, signature: string, logoSrc: string | null) =>
  `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.45;color:#111">${esc(body).replace(/\n/g, '<br>')}${signature ? `<br><br>${signatureHtml(signature, logoSrc)}` : ''}</div>`;
