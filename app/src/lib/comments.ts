const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

// Line breaks and clickable links
export function commentToHtml(body: string) {
  return body
    .replace(/[&<>"']/g, (character) => entities[character])
    .replace(
      /https?:\/\/[^\s<]+/g,
      (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer" class="underline">${url}</a>`,
    )
    .replace(/\n/g, "<br />");
}
