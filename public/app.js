const $ = (id) => document.getElementById(id);
const origin = location.origin;
const [, route, slug] = location.pathname.split('/');
const show = (id) => document.querySelectorAll('section').forEach((s) => (s.hidden = s.id !== id));
const say = (text = '') => ($('status').textContent = text);
const handle = (name) => (/^\w{1,15}$/.test(name) ? `@${name}` : name);
const intent = (text, url) => `https://x.com/intent/post?${new URLSearchParams({ text, url })}`;

// textContent only: user text is never parsed as HTML.
function el(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};

async function api(path, method = 'GET', body) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed. Please try again.');
  return data;
}

async function run(button, task) {
  say();
  if (button) button.disabled = true;
  try { await task(); }
  catch (err) { say(err.message); }
  finally { if (button) button.disabled = false; }
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); say('Link copied.'); }
  catch { window.prompt('Copy this link:', text); }
}

document.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copy($(b.dataset.copy).value)));

$('create-form').onsubmit = (e) => {
  e.preventDefault();
  run(e.submitter, async () => {
    const box = await api('create-box', 'POST', { name: $('name').value });
    const share = `${origin}/b/${box.slug}`;
    const inbox = `${origin}/inbox/${box.slug}?key=${box.secretKey}`;
    store.set('xmasbox', { inbox });
    $('share-link').value = share;
    $('inbox-link').value = inbox;
    $('go-inbox').href = inbox;
    $('post-box').href = intent('My Christmas Box is open 🎁 Tell me what you never said. It’s anonymous.', share);
    show('created');
  });
};

$('message').oninput = (e) => ($('count').textContent = `${e.target.value.length} / 280`);

$('send-form').onsubmit = (e) => {
  e.preventDefault();
  run(e.submitter, async () => {
    const gift = document.querySelector('[name=gift]:checked')?.value || '';
    await api('send-note', 'POST', { slug, gift, message: $('message').value });
    show('sent');
  });
};

/* ---------- Inbox ---------- */
const key = new URLSearchParams(location.search).get('key');
let owner = '';

async function loadNotes() {
  const data = await api(`get-notes?${new URLSearchParams({ slug, key: key || '' })}`);
  owner = data.name;
  store.set('xmasbox', { inbox: location.href });
  $('inbox-title').textContent = `${handle(owner)}’s inbox`;
  show('inbox');
  $('notes').replaceChildren(...data.notes.map(noteView));
  if (!data.notes.length) $('notes').append(el('p', 'No notes yet. Post your public link on X to get the first one.'));
}

function noteView(note) {
  const item = el('article');
  if (note.gift) item.append(el('div', note.gift, 'gift'));
  item.append(el('p', note.message, 'msg'));

  const card = el('button', 'Generate X Card');
  card.onclick = () => run(card, () => makeCard(note));

  const share = el('a', 'Share on X', 'btn ghost');
  share.target = '_blank';
  share.rel = 'noopener';
  share.href = intent('Someone slipped an unsigned note into my Christmas Box 🎁 Think you can top it?', `${origin}/b/${slug}`);

  const del = el('button', 'Delete note', 'ghost');
  del.onclick = () => {
    if (!confirm('Delete this note for good?')) return;
    run(del, async () => {
      await api('delete-note', 'DELETE', { slug, key, id: note.id });
      item.remove();
      say('Note deleted.');
    });
  };
  item.append(card, share, del);
  return item;
}

$('copy-public').onclick = () => copy(`${origin}/b/${slug}`);
$('refresh').onclick = (e) => run(e.target, loadNotes);

/* ---------- 1080x1350 card ---------- */
function wrap(ctx, text, width) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) { // break very long words
        if (ctx.measureText(line + ch).width > width) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

function shape(ctx, points, fill, stroke) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.stroke(); }
}

function fitText(ctx, text, x, y, size, width, font) {
  do ctx.font = `${font.replace('#', size)}`;
  while (ctx.measureText(text).width > width && --size > 16);
  ctx.fillText(text, x, y);
}

let cardFile;

async function makeCard(note) {
  const serif = "'Playfair Display'", sans = 'Inter';
  await Promise.allSettled([
    document.fonts.load(`600 60px ${serif}`, note.message),
    document.fonts.load(`700 30px ${sans}`),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const c = canvas.getContext('2d');
  c.fillStyle = '#0B1220';
  c.fillRect(0, 0, 1080, 1350);
  c.strokeStyle = '#D4AF37';
  c.lineWidth = 3;
  c.strokeRect(24, 24, 1032, 1302);

  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#F8F5F0';
  fitText(c, `A note for ${handle(owner)}`, 540, 112, 64, 940, `700 #px ${serif}`);

  // Ripped envelope flap behind the letter
  shape(c, [[60, 930], [60, 330], [190, 250], [240, 285], [320, 205], [540, 175], [700, 230], [770, 205], [860, 280], [910, 260], [1020, 330], [1020, 930]], '#131D31', '#D4AF37');

  // Letter with torn top edge
  const torn = [];
  for (let i = 0; i <= 30; i++) torn.push([110 + i * 28.66, 250 + [0, 18, 6, 26, 10][i % 5]]);
  shape(c, [...torn, [970, 1100], [110, 1100]], '#F8F5F0');

  if (note.gift) {
    c.font = `700 32px ${sans}`;
    const w = c.measureText(note.gift).width + 70;
    c.fillStyle = '#C1121F';
    c.beginPath();
    c.rect(540 - w / 2, 320, w, 70);
    c.fill();
    c.strokeStyle = '#D4AF37';
    c.stroke();
    c.fillStyle = '#F8F5F0';
    c.fillText(note.gift, 540, 357);
  }

  let size = 68, lines;
  do {
    c.font = `600 ${size}px ${serif}`;
    lines = wrap(c, note.message, 750);
  } while (lines.length * size * 1.35 > 480 && (size -= 2) > 14);
  c.fillStyle = '#0B1220';
  const lh = size * 1.35;
  lines.forEach((line, i) => c.fillText(line, 540, 665 - ((lines.length - 1) * lh) / 2 + i * lh));

  // Envelope front and broken wax seal
  shape(c, [[60, 930], [540, 1130], [1020, 930], [1020, 1240], [60, 1240]], '#131D31', '#D4AF37');
  c.fillStyle = '#C1121F';
  for (const [x, from, to] of [[528, 0.5, 1.5], [556, 1.5, 2.5]]) {
    c.beginPath();
    c.arc(x, 1130, 58, from * Math.PI, to * Math.PI);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.fillStyle = '#F8F5F0';
  c.font = `600 30px ${sans}`;
  c.fillText('Sent anonymously', 540, 1215);
  c.fillStyle = '#D4AF37';
  fitText(c, `${location.host}/b/${slug}`, 540, 1283, 34, 980, `700 #px ${sans}`);

  const url = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  cardFile = new File([blob], 'christmas-note.png', { type: 'image/png' });
  $('card-img').src = url;
  $('card-download').href = url;
  $('card-share').hidden = !navigator.canShare?.({ files: [cardFile] });
  $('preview').showModal();
}

$('card-share').onclick = () => navigator.share({ files: [cardFile] }).catch(() => {});
$('card-close').onclick = () => $('preview').close();

/* ---------- Routing ---------- */
if (route === 'b' && slug) {
  run(null, async () => {
    const { name } = await api(`send-note?${new URLSearchParams({ slug })}`);
    $('send-title').textContent = `Leave ${handle(name)} a note`;
    show('send');
  });
} else if (route === 'inbox' && slug) {
  say('Opening your inbox…');
  run(null, async () => { await loadNotes(); say(); });
} else {
  const saved = store.get('xmasbox');
  if (saved?.inbox) { $('saved').href = saved.inbox; $('saved').hidden = false; }
  show('home');
}
