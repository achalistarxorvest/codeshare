const TTL = 5 * 60 * 1000;          // code and data lifetime
const CHUNK = 64 * 1024;            // transfer chunk size
const MAX_BUFFER = 4 * 1024 * 1024; // pause sending above this
const PREFIX = 'codeshare-v1-';     // change this to your own unique value
const PEER_OPTIONS = window.PEER_OPTIONS || {};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- helpers ---------- */
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text; // textContent keeps names safe from XSS
  return node;
};
const fmtSize = (n) => {
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = n ? Math.min(3, Math.floor(Math.log(n) / Math.log(1024))) : 0;
  return `${(n / 1024 ** i).toFixed(i ? 1 : 0)} ${u[i]}`;
};
const fmtTime = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const toast = (msg) => {
  $('#toast .toast-body').textContent = msg;
  if (window.bootstrap) bootstrap.Toast.getOrCreateInstance('#toast', { delay: 3500 }).show();
};
const copy = async (text) => {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { toast('Copy failed, please copy manually'); }
};
const save = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = el('a'); a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
// Animate.css
const animateCss = (node, name) => {
  node.classList.remove('animate__animated', `animate__${name}`);
  void node.offsetWidth;
  node.classList.add('animate__animated', `animate__${name}`);
};
// canvas-confetti
const celebrate = () => window.confetti && !reduced && confetti({ particleCount: 140, spread: 80, origin: { y: .7 } });

/* ---------- intro animations: GSAP + AOS ---------- */
if (window.AOS) AOS.init({ once: true, duration: 700, disable: reduced });
if (window.gsap && !reduced) {
  gsap.from('.hero-title, .hero-sub, .mode-switch', { y: 30, opacity: 0, stagger: .12, duration: .7, ease: 'power3.out' });
  gsap.from('.picker', { scale: .6, opacity: 0, stagger: .05, delay: .3, ease: 'back.out(1.7)' });
}

/* ---------- mode + theme ---------- */
function setMode(mode) {
  $$('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  $('#sendPanel').classList.toggle('d-none', mode !== 'send');
  $('#receivePanel').classList.toggle('d-none', mode !== 'receive');
  animateCss($(`#${mode}Panel`), 'fadeInUp');
}
$$('.mode-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
const setTheme = (t) => {
  document.documentElement.dataset.bsTheme = t;
  try { localStorage.setItem('theme', t); } catch {}
};
try { setTheme(localStorage.getItem('theme') || 'dark'); } catch {}
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark');

/* ---------- choosing content ---------- */
let items = []; // { file, path }

function addFiles(list) {
  for (const entry of list) {
    const file = entry.file || entry;
    const path = entry.path || file.webkitRelativePath || file.name;
    if (!items.some((i) => i.path === path && i.file.size === file.size && i.file.lastModified === file.lastModified))
      items.push({ file, path });
  }
  renderSelected();
}
function renderSelected() {
  const list = $('#selectedList');
  list.replaceChildren();
  items.slice(0, 200).forEach((item, index) => {
    const li = el('li');
    const del = el('button', 'btn btn-sm btn-close');
    del.setAttribute('aria-label', `Remove ${item.path}`);
    del.onclick = () => { items.splice(index, 1); renderSelected(); };
    li.append(el('i', 'bi bi-file-earmark'), el('span', 'name', item.path), el('small', 'text-secondary', fmtSize(item.file.size)), del);
    list.append(li);
  });
  if (items.length > 200) list.append(el('li', '', `+ ${items.length - 200} more`));
  $('#selectedHead').classList.toggle('d-none', !items.length);
  $('#selectedSummary').textContent = `${items.length} file(s), ${fmtSize(items.reduce((s, i) => s + i.file.size, 0))}`;
}
$$('.picker').forEach((b) => b.addEventListener('click', () => $(`#${b.dataset.input}`).click()));
$$('input[type=file]').forEach((input) => input.addEventListener('change', () => { addFiles([...input.files]); input.value = ''; }));
$('#clearBtn').onclick = () => { items = []; renderSelected(); };
$('#textInput').addEventListener('input', (e) => {
  const v = e.target.value;
  $('#textStats').textContent = `${v ? v.split('\n').length.toLocaleString() : 0} lines, ${v.length.toLocaleString()} characters`;
});

/* drag and drop, including folders */
async function walk(entry, prefix = '') {
  if (entry.isFile) {
    const file = await new Promise((res, rej) => entry.file(res, rej));
    return [{ file, path: prefix + entry.name }];
  }
  const reader = entry.createReader();
  const out = [];
  for (;;) { // readEntries returns results in batches
    const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) return out;
    for (const child of batch) out.push(...await walk(child, `${prefix}${entry.name}/`));
  }
}
const zone = $('#dropZone');
['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); zone.classList.add('over'); }));
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) zone.classList.remove('over'); });
document.addEventListener('drop', async (e) => {
  e.preventDefault(); zone.classList.remove('over');
  if (!$('#codeView').classList.contains('d-none')) return;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const plain = [...e.dataTransfer.files];
  try { addFiles(entries.length ? (await Promise.all(entries.map((en) => walk(en)))).flat() : plain); }
  catch { toast('Could not read the dropped items'); }
});

/* ---------- SENDER ---------- */
let sendPeer = null, sendTick = null, payload = null, code = '', deadline = 0, activeTransfers = 0, delivered = 0;

const randomCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

$('#createBtn').onclick = () => {
  const text = $('#textInput').value;
  if (!text && !items.length) return toast('Add some text or a file first');
  if (!window.Peer) return toast('Network library did not load. Check your internet.');
  payload = [];
  if (text) payload.push({ blob: new Blob([text], { type: 'text/plain' }), path: 'shared-text.txt', isText: true });
  items.forEach((i) => payload.push({ blob: i.file, path: i.path }));
  $('#createBtn').disabled = true;
  openSender(0);
};

function openSender(attempt) {
  code = randomCode();
  const peer = new Peer(PREFIX + code, PEER_OPTIONS);
  sendPeer = peer;
  peer.on('open', () => {
    if (deadline) return; // reconnect, keep the original expiry
    deadline = Date.now() + TTL;
    showCode();
    sendTick = setInterval(updateSendTimer, 250);
  });
  peer.on('connection', onReceiver);
  peer.on('disconnected', () => { if (!peer.destroyed && deadline > Date.now()) peer.reconnect(); });
  peer.on('error', (err) => {
    if (err.type === 'unavailable-id' && attempt < 5) { peer.destroy(); openSender(attempt + 1); return; }
    if (!deadline) { stopSharing(); toast('Could not create a code. Check your internet and try again.'); }
  });
}

function showCode() {
  $('#composer').classList.add('d-none');
  $('#codeView').classList.remove('d-none');
  $('#codeDigits').replaceChildren(...[...code].map((d) => el('span', '', d)));
  // anime.js
  if (window.anime && !reduced) anime({ targets: '#codeDigits span', translateY: [-40, 0], opacity: [0, 1], rotateX: [90, 0], delay: anime.stagger(90), easing: 'easeOutElastic(1, .7)' });
}

function updateSendTimer() {
  const left = deadline - Date.now();
  $('#sendTimer').textContent = fmtTime(left);
  $('#timeBar').style.width = `${Math.max(0, left / TTL * 100)}%`;
  // a transfer that started in time is allowed to finish
  if (left <= 0 && !activeTransfers) { stopSharing(); toast('Code expired'); }
}

function stopSharing() {
  clearInterval(sendTick);
  sendPeer?.destroy();
  sendPeer = null; payload = null; deadline = 0; code = ''; activeTransfers = 0;
  delivered = 0;
  $('#deliveredCount').textContent = '0';
  $('#autoAccept').checked = false;
  $('#receivers').replaceChildren();
  $('#codeView').classList.add('d-none');
  $('#composer').classList.remove('d-none');
  $('#createBtn').disabled = false;
}
// turning the switch on also accepts everyone already waiting
$('#autoAccept').onchange = (e) => { if (e.target.checked) $$('.accept-btn').forEach((b) => b.click()); };
$('#stopBtn').onclick = () => { stopSharing(); toast('Sharing stopped'); };
$('#copyCodeBtn').onclick = () => copy(code);
$('#shareLinkBtn').onclick = async () => {
  const url = `${location.origin}${location.pathname}?code=${code}`;
  if (navigator.share) { try { await navigator.share({ title: 'CodeShare', text: `Code: ${code}`, url }); } catch {} }
  else copy(url);
};

function onReceiver(conn) {
  if (Date.now() >= deadline) return conn.close();
  const card = el('div', 'glass p-3 mb-2');
  const status = el('div', 'mb-2', 'A device wants to receive your data.');
  const accept = el('button', 'btn btn-success btn-sm me-2', 'Accept');
  const reject = el('button', 'btn btn-outline-danger btn-sm', 'Reject');
  const bar = el('div', 'progress-bar');
  const wrap = el('div', 'progress d-none'); wrap.append(bar);
  card.append(status, accept, reject, wrap);
  $('#receivers').append(card);
  animateCss(card, 'bounceIn');

  let busy = false;
  const finish = () => { if (busy) { busy = false; activeTransfers = Math.max(0, activeTransfers - 1); } };
  accept.className += ' accept-btn';
  accept.onclick = async () => {
    if (!conn.open || Date.now() >= deadline) return toast('That request is no longer active');
    accept.remove(); reject.remove(); wrap.classList.remove('d-none');
    status.textContent = 'Sending...';
    busy = true; activeTransfers += 1;
    try {
      await transfer(conn, payload, (p) => { bar.style.width = `${p}%`; });
      status.textContent = 'Sent. Waiting for the other device to confirm...';
    } catch { status.textContent = 'Transfer stopped.'; finish(); }
  };
  reject.onclick = () => {
    if (conn.open) conn.send(JSON.stringify({ type: 'rejected' }));
    setTimeout(() => conn.close(), 300);
    card.remove();
  };
  conn.on('data', (data) => {
    if (typeof data === 'string' && JSON.parse(data).type === 'received') {
      status.textContent = 'Delivered successfully.'; finish(); celebrate();
      $('#deliveredCount').textContent = ++delivered;
    }
  });
  // the channel must be open before anything can be sent
  const autoStart = () => { if ($('#autoAccept').checked && accept.isConnected) accept.click(); };
  if (conn.open) autoStart(); else conn.on('open', autoStart);
  conn.on('close', () => {
    if (busy) status.textContent = 'The other device disconnected.';
    else if (accept.isConnected) card.remove();
    finish();
  });
}

function waitForDrain(channel) {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (channel.readyState !== 'open') return reject(new Error('closed'));
      if (channel.bufferedAmount <= MAX_BUFFER) return resolve();
      setTimeout(check, 20);
    };
    check();
  });
}

async function transfer(conn, list, onProgress) {
  const channel = conn.dataChannel;
  const total = list.reduce((s, i) => s + i.blob.size, 0);
  let sent = 0;
  const post = async (data) => {
    await waitForDrain(channel);
    channel.send(data);
  };
  await post(JSON.stringify({ type: 'manifest', files: list.map((i) => ({ path: i.path, size: i.blob.size, mime: i.blob.type, isText: !!i.isText })) }));
  for (const item of list) {
    for (let offset = 0; offset < item.blob.size; offset += CHUNK) {
      const buf = await item.blob.slice(offset, offset + CHUNK).arrayBuffer();
      await post(buf);
      sent += buf.byteLength;
      onProgress(total ? sent / total * 100 : 100);
    }
  }
  onProgress(100);
  await post(JSON.stringify({ type: 'done' }));
}

/* ---------- RECEIVER ---------- */
let recvPeer = null, recvTick = null, urls = [], received = [];

const safePath = (p) => String(p).split(/[\\/]+/).filter((s) => s && s !== '.' && s !== '..').join('/') || 'file';

$('#codeInput').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });

function resetReceiver() {
  clearInterval(recvTick);
  recvPeer?.destroy(); recvPeer = null;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = []; received = [];
  $('#receivedText').value = '';
  $('#receivedList').replaceChildren();
  ['#result', '#textResult', '#zipBtn', '#receiveProgress'].forEach((s) => $(s).classList.add('d-none'));
  $('#receiveBtn').disabled = false;
}

function fail(message) {
  resetReceiver();
  toast(message);
  animateCss($('#receiveForm'), 'headShake');
}

const progress = (label, pct) => {
  $('#progressLabel').textContent = label;
  $('#progressPct').textContent = `${Math.floor(pct)}%`;
  $('#progressBar').style.width = `${pct}%`;
};

$('#receiveForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const value = $('#codeInput').value;
  if (!/^\d{6}$/.test(value)) return fail('Enter all 6 digits');
  if (!window.Peer) return fail('Network library did not load. Check your internet.');
  resetReceiver();
  $('#receiveBtn').disabled = true;
  $('#receiveProgress').classList.remove('d-none');
  progress('Connecting...', 0);

  const peer = new Peer(PEER_OPTIONS);
  recvPeer = peer;
  let manifest = null, index = 0, chunks = [], got = 0, total = 0, all = 0, complete = false;
  const giveUp = setTimeout(() => { if (recvPeer === peer && !manifest) fail('No response. Ask the sender to accept, or try again.'); }, 60000);

  const closeFile = () => { // finish every file that has all its bytes
    while (manifest && index < manifest.length && got === manifest[index].size) {
      const meta = manifest[index++];
      received.push({ ...meta, blob: new Blob(chunks, { type: meta.mime }) });
      chunks = []; got = 0;
    }
  };

  peer.on('error', (err) => {
    if (recvPeer !== peer || complete) return;
    clearTimeout(giveUp);
    fail(err.type === 'peer-unavailable' ? 'Wrong or expired code' : 'Connection problem. Please try again.');
  });
  peer.on('open', () => {
    const conn = peer.connect(PREFIX + value, { reliable: true, serialization: 'raw' });
    conn.on('open', () => progress('Waiting for the sender to accept...', 0));
    conn.on('data', (data) => {
      if (recvPeer !== peer) return;
      if (typeof data === 'string') {
        const msg = JSON.parse(data);
        if (msg.type === 'rejected') { clearTimeout(giveUp); fail('The sender rejected the request'); }
        if (msg.type === 'manifest') {
          clearTimeout(giveUp);
          manifest = msg.files.map((f) => ({ path: safePath(f.path), size: Number(f.size), mime: String(f.mime || 'application/octet-stream'), isText: !!f.isText }));
          total = manifest.reduce((s, f) => s + f.size, 0);
          closeFile();
        }
        if (msg.type === 'done' && manifest) {
          if (index !== manifest.length) return fail('Transfer was incomplete. Try again.');
          complete = true;
          $('#receiveBtn').disabled = false;
          conn.send(JSON.stringify({ type: 'received' }));
          showResult();
          setTimeout(() => peer.destroy(), 1500);
        }
      } else if (manifest && index < manifest.length) {
        chunks.push(data);
        got += data.byteLength; all += data.byteLength;
        if (got > manifest[index].size) return fail('Invalid data received');
        progress(`Receiving ${manifest[index].path}`, total ? all / total * 100 : 100);
        closeFile();
      }
    });
    conn.on('close', () => { if (recvPeer === peer && !complete) { clearTimeout(giveUp); fail('Sender disconnected'); } });
  });
});

async function showResult() {
  $('#receiveProgress').classList.add('d-none');
  $('#result').classList.remove('d-none');
  const until = Date.now() + TTL;
  const tick = () => {
    $('#recvTimer').textContent = fmtTime(until - Date.now());
    if (Date.now() >= until) { resetReceiver(); $('#codeInput').value = ''; toast('Data expired and was cleared'); }
  };
  tick(); recvTick = setInterval(tick, 500);

  const textItem = received.find((f) => f.isText);
  const files = received.filter((f) => !f.isText);
  if (textItem) {
    $('#receivedText').value = await textItem.blob.text();
    $('#textResult').classList.remove('d-none');
  }
  if (files.length > 1) $('#zipBtn').classList.remove('d-none');

  files.forEach((f, i) => {
    const col = el('div', 'col-12 col-sm-6');
    const card = el('div', 'glass p-2 h-100 d-flex flex-column gap-2');
    const kind = f.mime.split('/')[0];
    if (i < 60 && ['image', 'audio', 'video'].includes(kind)) {
      const media = el(kind === 'image' ? 'img' : kind, 'media');
      const url = URL.createObjectURL(f.blob); urls.push(url);
      media.src = url;
      if (kind === 'image') media.alt = f.path; else { media.controls = true; media.playsInline = true; }
      card.append(media);
    }
    const name = el('div', 'small text-break', `${f.path} (${fmtSize(f.blob.size)})`);
    const btn = el('button', 'btn btn-sm btn-outline-info mt-auto', 'Download');
    btn.onclick = () => save(f.blob, f.path.split('/').pop());
    card.append(name, btn); col.append(card);
    $('#receivedList').append(col);
  });
  if (window.gsap && !reduced && files.length) gsap.from('#receivedList > div', { y: 25, opacity: 0, stagger: .04 });
  celebrate();
}

$('#copyTextBtn').onclick = () => copy($('#receivedText').value);
$('#saveTextBtn').onclick = () => save(new Blob([$('#receivedText').value], { type: 'text/plain' }), 'shared-text.txt');
$('#zipBtn').onclick = async () => {
  if (!window.JSZip) return toast('ZIP library did not load');
  const zip = new JSZip(), used = new Set();
  received.filter((f) => !f.isText).forEach((f) => {
    let name = f.path;
    for (let n = 2; used.has(name); n++) name = f.path.replace(/(\.[^./]*)?$/, ` (${n})$1`);
    used.add(name); zip.file(name, f.blob);
  });
  $('#zipBtn').disabled = true;
  try { save(await zip.generateAsync({ type: 'blob' }), 'codeshare.zip'); }
  finally { $('#zipBtn').disabled = false; }
};

/* ---------- shared link, PWA ---------- */
const linked = new URLSearchParams(location.search).get('code');
if (/^\d{6}$/.test(linked || '')) { setMode('receive'); $('#codeInput').value = linked; }

window.addEventListener('beforeunload', (e) => { if (sendPeer) e.preventDefault(); });
let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('#installBtn').classList.remove('d-none'); });
$('#installBtn').onclick = async () => { await installEvent?.prompt(); installEvent = null; $('#installBtn').classList.add('d-none'); };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
