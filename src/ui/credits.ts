// Credits screen, built from public/assets/credits.json (written by tools/fetch-assets.mjs).
import { ASSETS } from '../render/pbr';

interface Credit { name: string; kind: string; authors: string[]; source: string; license: string }

export async function showCredits() {
  const box = document.getElementById('credits')!, list = document.getElementById('cr-list')!;
  box.style.display = 'grid';
  document.getElementById('cr-close')!.onclick = () => { box.style.display = 'none'; };
  if (list.childElementCount) return;
  try {
    const credits: Credit[] = await (await fetch(`${ASSETS}credits.json`)).json();
    for (const c of credits) {
      const li = document.createElement('li'); const a = document.createElement('a');
      a.href = c.source; a.target = '_blank'; a.rel = 'noopener'; a.textContent = c.name;
      li.append(a, document.createTextNode(` (${c.kind}) by ${c.authors.join(', ')} · ${c.license}`));
      list.append(li);
    }
  } catch { list.textContent = 'Credits could not be loaded.'; }
}
