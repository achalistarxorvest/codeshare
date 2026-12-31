const TTL = 5 * 60 * 1000;          // code and data lifetime
const MAX_CHUNK = 256 * 1024;       // biggest piece sent at once, if both browsers allow it
const MAX_BUFFER = 8 * 1024 * 1024; // pause sending above this
const MAX_TOTAL = 2 * 1024 ** 3;    // 2 GB per share
const READ_BLOCK = 4 * 1024 * 1024; // read files 4 MB at a time
const PART = 200;                   // file names per list message
const STALL = 60000;                // give up on a silent device
const PREFIX = 'codeshare-v1-';     // change this to your own unique value

// connection settings: adds your TURN relay (js/config.js) when one is set
async function loadPeerOptions() {
  if (window.PEER_OPTIONS) return window.PEER_OPTIONS;
  if (!window.TURN_API_URL) return {};
  try {
    const res = await fetch(window.TURN_API_URL, { signal: AbortSignal.timeout(6000) });
    const iceServers = await res.json();
    if (res.ok && Array.isArray(iceServers)) return { config: { iceServers } };
  } catch { /* fall back to the defaults */ }
  return {};
}
const peerOptions = loadPeerOptions();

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
try { setTheme(localStorage.getItem('theme') || 'light'); } catch {}
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark');

/* ---------- choosing content ---------- */
let items = []; // { file, path }

const textSize = () => new Blob([$('#textInput').value]).size;
const TOO_BIG = 'Limit is 2 GB. You cannot share a file or folder larger than this.';

function addFiles(list) {
  const key = (p, f) => `${p}|${f.size}|${f.lastModified}`;
  const have = new Set(items.map((i) => key(i.path, i.file)));
  const fresh = [];
  for (const entry of list) {
    const file = entry.file || entry;
    const path = entry.path || file.webkitRelativePath || file.name;
    if (!have.has(key(path, file))) { have.add(key(path, file)); fresh.push({ file, path }); }
  }
  const total = [...items, ...fresh].reduce((s, i) => s + i.file.size, textSize());
  if (total > MAX_TOTAL) return warn(`${TOO_BIG} You selected ${fmtSize(total)}.`);
  $('#limitAlert').classList.add('d-none');
  items = items.concat(fresh);
  renderSelected();
}
function warn(message) {
  $('#limitAlert').textContent = message;
  $('#limitAlert').classList.remove('d-none');
  animateCss($('#limitAlert'), 'headShake');
  toast(message);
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
  const size = items.reduce((s, i) => s + i.file.size, 0);
  $('#selectedSummary').textContent = `${items.length} file(s), ${fmtSize(size)}`;
  $('#usage').style.width = `${Math.min(100, size / MAX_TOTAL * 100)}%`;
  $('#usageText').textContent = `${fmtSize(size)} of 2 GB`;
}
$$('.picker').forEach((b) => b.addEventListener('click', () => {
  // many phone browsers cannot pick a whole folder
  if (b.dataset.input === 'pickFolder' && /Android|iPhone|iPad/i.test(navigator.userAgent))
    toast('If your phone does not open folders, use "Files" and select all, or send a ZIP.');
  $(`#${b.dataset.input}`).click();
}));
$$('input[type=file]').forEach((input) => input.addEventListener('change', () => { addFiles([...input.files]); input.value = ''; }));
$('#clearBtn').onclick = () => { items = []; $('#limitAlert').classList.add('d-none'); renderSelected(); };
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
  if ($('#composer').classList.contains('d-none')) return;
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  const plain = [...e.dataTransfer.files];
  try { addFiles(entries.length ? (await Promise.all(entries.map((en) => walk(en)))).flat() : plain); }
  catch { toast('Could not read the dropped items'); }
});

/* ---------- SENDER ---------- */
let sendPeer = null, sendTick = null, payload = null, code = '', deadline = 0, activeTransfers = 0, delivered = 0, deviceNo = 0, version = 0;
const links = new Set(); // one "send the latest data" function per connected device

const randomCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

$('#createBtn').onclick = async () => {
  const text = $('#textInput').value;
  if (!text && !items.length) return toast('Add some text or a file first');
  if (!window.Peer) return toast('Network library did not load. Check your internet.');
  if (items.reduce((s, i) => s + i.file.size, textSize()) > MAX_TOTAL) return warn(TOO_BIG);
  const next = [];
  if (text) next.push({ blob: new Blob([text], { type: 'text/plain' }), path: 'shared-text.txt', isText: true });
  items.forEach((i) => next.push({ blob: i.file, path: i.path }));
  payload = next;
  version += 1;
  if (sendPeer && deadline) { // already sharing: same code, new data
    deadline = Date.now() + TTL;
    showComposer(false);
    links.forEach((send) => send());
    toast(links.size ? `Sending new data to ${links.size} connected device(s)` : 'Data updated. The code is the same.');
    return;
  }
  $('#receivers').replaceChildren();
  delivered = 0; deviceNo = 0;
  $('#deliveredCount').textContent = '0';
  $('#devices').classList.add('d-none');
  $('#createBtn').disabled = true;
  openSender(0, await peerOptions);
  keepAwake();
};

const CREATE_LABEL = $('#createBtn').innerHTML;
// while sharing, the composer can be opened again to send something else
function showComposer(open) {
  $('#composer').classList.toggle('d-none', !open);
  $('#moreBtn').innerHTML = open ? '<i class="bi bi-x-lg"></i> Cancel' : '<i class="bi bi-plus-circle"></i> Share more data';
  $('#createBtn').innerHTML = sendPeer && deadline ? '<i class="bi bi-send-fill"></i> Send new data (same code)' : CREATE_LABEL;
  $('#createBtn').disabled = false;
}
$('#moreBtn').onclick = () => {
  const open = $('#composer').classList.contains('d-none');
  if (open) { // start with an empty box
    items = []; renderSelected();
    $('#textInput').value = ''; $('#textInput').dispatchEvent(new Event('input'));
    $('#limitAlert').classList.add('d-none');
  }
  showComposer(open);
  if (open) { animateCss($('#composer'), 'fadeInDown'); $('#composer').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); }
};

function openSender(attempt, options) {
  code = randomCode();
  const peer = new Peer(PREFIX + code, options);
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
    if (err.type === 'unavailable-id' && attempt < 5) { peer.destroy(); openSender(attempt + 1, options); return; }
    if (!deadline) { stopSharing(); toast('Could not create a code. Check your internet and try again.'); }
  });
}

const qrcodeAvailable = () => window.qrcode && window.qrcode(0, 'M');
const shareUrl = () => `${location.origin}${location.pathname}?code=${code}`;

// keep a phone screen on while sharing; reconnect after switching apps
let wakeLock = null;
async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !sendPeer) return;
  keepAwake();
  if (sendPeer.disconnected && !sendPeer.destroyed) sendPeer.reconnect();
});

function showCode() {
  showComposer(false);
  $('#codeView').classList.remove('d-none');
  $('#codeDigits').replaceChildren(...[...code].map((d) => el('span', '', d)));
  const qr = qrcodeAvailable();
  if (qr) { qr.addData(shareUrl()); qr.make(); $('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); }
  // anime.js
  if (window.anime && !reduced) anime({ targets: '#codeDigits span', translateY: [-40, 0], opacity: [0, 1], rotateX: [90, 0], delay: anime.stagger(90), easing: 'easeOutElastic(1, .7)' });
}

// the 5 minutes do not run while any device is receiving
function updateSendTimer() {
  if (activeTransfers > 0) deadline = Date.now() + TTL;
  const left = deadline - Date.now();
  $('#sendTimer').textContent = activeTransfers ? 'after sending finishes' : fmtTime(left);
  $('#timeLabel').textContent = activeTransfers ? 'Timer starts' : 'Expires in';
  $('#timeBar').style.width = `${Math.max(0, left / TTL * 100)}%`;
  if (left <= 0) { stopSharing(); toast('Code expired'); }
}

function stopSharing() {
  clearInterval(sendTick);
  sendPeer?.destroy();
  wakeLock?.release().catch(() => {}); wakeLock = null;
  sendPeer = null; payload = null; deadline = 0; code = ''; activeTransfers = 0;
  $$('#receivers .state.live').forEach((n) => { n.textContent = 'Stopped'; n.className = 'state badge text-bg-secondary'; });
  $('#codeView').classList.add('d-none');
  links.clear();
  showComposer(true);
}
$('#stopBtn').onclick = () => { stopSharing(); toast('Sharing stopped'); };
$('#copyCodeBtn').onclick = () => copy(code);
$('#shareLinkBtn').onclick = async () => {
  const url = shareUrl();
  if (navigator.share) { try { await navigator.share({ title: 'CodeShare', text: `Code: ${code}`, url }); } catch {} }
  else copy(url);
};

// every device that connects with the code receives the data straight away
function onReceiver(conn) {
  if (Date.now() >= deadline && !activeTransfers) return conn.close();
  const number = ++deviceNo;
  const card = el('div', 'device');
  const icon = el('i', 'bi bi-phone device-icon');
  const name = el('strong', 'd-block', `Device ${number}`);
  const info = el('small', 'text-secondary', 'Connecting...');
  const state = el('span', 'state live badge text-bg-warning', 'Connecting');
  const bar = el('div', 'progress-bar progress-bar-striped progress-bar-animated');
  const wrap = el('div', 'progress'); wrap.append(bar);
  const mid = el('div', 'flex-grow-1 min-w-0'); mid.append(name, info, wrap);
  card.append(icon, mid, state);
  $('#receivers').prepend(card);
  $('#devices').classList.remove('d-none');
  animateCss(card, 'fadeInUp');

  let busy = false, ackTimer = null, sentVersion = 0;
  const setState = (text, color, live = false) => { state.textContent = text; state.className = `state ${live ? 'live ' : ''}badge text-bg-${color}`; };
  const finish = () => {
    clearTimeout(ackTimer);
    if (!busy) return;
    busy = false;
    activeTransfers = Math.max(0, activeTransfers - 1);
    if (!activeTransfers) deadline = Date.now() + TTL; // fresh 5 minutes
  };
  const stalled = setTimeout(() => { if (!conn.open) setState('Failed', 'danger'); }, 30000);
  const start = async () => {
    clearTimeout(stalled);
    // one transfer at a time; a newer version is sent when this one is confirmed
    if (!payload || busy || !conn.open || sentVersion === version) return;
    sentVersion = version;
    links.add(start);
    bar.style.width = '0%';
    const since = Date.now();
    setState('Sending', 'info', true);
    busy = true; activeTransfers += 1;
    try {
      await transfer(conn, payload, (sent, total) => {
        const pct = total ? sent / total * 100 : 100;
        bar.style.width = `${pct}%`;
        info.textContent = `${info.dataset.device || 'Device'} - ${Math.floor(pct)}% (${fmtSize(sent)} of ${fmtSize(total)}) ${sent < total ? speedText(sent, total, since) : ''}`;
      });
      if (busy) ackTimer = setTimeout(() => { setState('Not confirmed', 'secondary'); finish(); start(); }, 3 * STALL);
    } catch { setState('Stopped', 'danger'); finish(); conn.close(); }
  };
  if (conn.open) start(); else conn.on('open', start);
  conn.on('data', (data) => {
    if (typeof data !== 'string') return;
    const msg = JSON.parse(data);
    if (msg.type === 'hello') {
      info.dataset.device = String(msg.device).slice(0, 40);
      name.textContent = `Device ${number}: ${info.dataset.device}`;
      icon.className = `bi ${/PC|Mac|Linux/.test(info.dataset.device) ? 'bi-laptop' : /iPad|tablet/.test(info.dataset.device) ? 'bi-tablet' : 'bi-phone'} device-icon`;
    }
    if (msg.type === 'received') {
      setState('Delivered', 'success'); finish(); celebrate();
      $('#deliveredCount').textContent = ++delivered;
      start(); // the data may have changed meanwhile
    }
  });
  conn.on('close', () => {
    clearTimeout(stalled);
    links.delete(start);
    if (busy) setState('Disconnected', 'danger');
    finish();
  });
}

// resolves as soon as the send buffer has room (an event, so background tabs stay fast)
function waitForDrain(channel) {
  if (channel.readyState !== 'open') return Promise.reject(new Error('closed'));
  if (channel.bufferedAmount <= MAX_BUFFER) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let last = channel.bufferedAmount, timer = null;
    const end = (error) => {
      clearInterval(timer);
      channel.removeEventListener('bufferedamountlow', low);
      channel.removeEventListener('close', closed);
      if (error) reject(error); else resolve();
    };
    const low = () => end();
    const closed = () => end(new Error('closed'));
    channel.bufferedAmountLowThreshold = MAX_BUFFER / 2;
    channel.addEventListener('bufferedamountlow', low);
    channel.addEventListener('close', closed);
    timer = setInterval(() => {
      if (channel.bufferedAmount <= MAX_BUFFER) return end();
      if (channel.bufferedAmount === last) end(new Error('stalled'));
      last = channel.bufferedAmount;
    }, STALL);
  });
}

// speed and time left, e.g. "12.4 MB/s, 01:10 left"
function speedText(done, total, since) {
  const seconds = (Date.now() - since) / 1000;
  if (seconds < 1 || !done) return '';
  const rate = done / seconds;
  return `${fmtSize(rate)}/s, ${fmtTime((total - done) / rate * 1000)} left`;
}

async function transfer(conn, list, onProgress) {
  const channel = conn.dataChannel;
  const chunk = Math.min(MAX_CHUNK, conn.peerConnection?.sctp?.maxMessageSize || 64 * 1024);
  const total = list.reduce((s, i) => s + i.blob.size, 0);
  let sent = 0, shown = 0;
  const post = async (data) => {
    await waitForDrain(channel);
    channel.send(data);
  };
  // the file list is sent in parts so that huge folders fit
  for (let i = 0; i < list.length; i += PART) {
    await post(JSON.stringify({ type: 'manifest', last: i + PART >= list.length,
      files: list.slice(i, i + PART).map((f) => ({ path: f.path, size: f.blob.size, mime: f.blob.type, isText: !!f.isText })) }));
  }
  for (const item of list) {
    for (let start = 0; start < item.blob.size; start += READ_BLOCK) {
      const block = await item.blob.slice(start, start + READ_BLOCK).arrayBuffer();
      for (let o = 0; o < block.byteLength; o += chunk) {
        const piece = block.slice(o, o + chunk);
        await post(piece);
        sent += piece.byteLength;
        if (Date.now() - shown > 150) { shown = Date.now(); onProgress(sent, total); }
      }
    }
  }
  onProgress(total, total);
  await post(JSON.stringify({ type: 'done' }));
}

/* ---------- RECEIVER ---------- */
let recvPeer = null, recvTick = null, idleTick = null, urls = [], received = [];

const safePath = (p) => String(p).split(/[\\/]+/).filter((s) => s && s !== '.' && s !== '..').join('/') || 'file';

$('#codeInput').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (e.target.value.length === 6) $('#receiveForm').requestSubmit(); // no extra tap needed
});

function deviceName() {
  const u = navigator.userAgent;
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android phone' : 'Android tablet') : /Windows/.test(u) ? 'Windows PC' : /Mac/.test(u) ? 'Mac' : 'Linux PC';
  const browser = /Edg/.test(u) ? 'Edge' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser';
  return `${os}, ${browser}`;
}

function resetReceiver() {
  clearInterval(recvTick); clearInterval(idleTick);
  recvPeer?.destroy(); recvPeer = null;
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = []; received = [];
  $('#receivedText').value = '';
  $('#receivedList').replaceChildren();
  ['#result', '#textResult', '#zipBtn', '#receiveProgress', '#liveNote'].forEach((s) => $(s).classList.add('d-none'));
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

$('#receiveForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = $('#codeInput').value;
  if (!/^\d{6}$/.test(value)) return fail('Enter all 6 digits');
  if (!window.Peer) return fail('Network library did not load. Check your internet.');
  resetReceiver();
  $('#receiveBtn').disabled = true;
  $('#receiveProgress').classList.remove('d-none');
  progress('Connecting...', 0);

  const options = await peerOptions;
  const peer = new Peer(options);
  recvPeer = peer;
  let manifest = null, names = [], index = 0, parts = [], chunks = [], pending = 0, got = 0, total = 0, all = 0, shown = 0, began = 0, last = Date.now(), complete = false, receiving = false, batch = [];
  const giveUp = setTimeout(() => {
    if (recvPeer === peer && !manifest) fail('Could not connect. Keep the sender page open, or try both devices on the same Wi-Fi.');
  }, 30000);

  const closeFile = () => { // finish every file that has all its bytes
    while (manifest && index < manifest.length && got === manifest[index].size) {
      const meta = manifest[index++];
      batch.push({ ...meta, blob: new Blob([...parts, ...chunks], { type: meta.mime }) });
      parts = []; chunks = []; pending = 0; got = 0;
    }
  };

  // a problem during a later batch must not erase what already arrived
  const abort = (message) => {
    if (!complete) return fail(message);
    receiving = false; batch = []; manifest = null;
    clearInterval(idleTick);
    peer.destroy();
    $('#receiveProgress').classList.add('d-none');
    $('#liveNote').classList.add('d-none');
    startExpiry();
    toast(message);
  };

  peer.on('error', (err) => {
    // once files are flowing, losing the code server does not matter
    if (recvPeer !== peer || complete || manifest) return;
    clearTimeout(giveUp);
    fail(err.type === 'peer-unavailable' ? 'Wrong or expired code' : 'Connection problem. Please try again.');
  });
  peer.on('open', () => {
    const conn = peer.connect(PREFIX + value, { reliable: true, serialization: 'raw' });
    conn.on('open', () => {
      conn.send(JSON.stringify({ type: 'hello', device: deviceName() }));
      progress('Connected. Starting...', 0);
      last = Date.now();
      idleTick = setInterval(() => { if ((receiving || !complete) && Date.now() - last > STALL) abort('Transfer stopped. Please try again.'); }, 5000);
    });
    conn.on('data', (data) => {
      if (recvPeer !== peer) return;
      last = Date.now();
      if (typeof data === 'string') {
        const msg = JSON.parse(data);
        if (msg.type === 'manifest') {
          clearTimeout(giveUp);
          if (!receiving) { // a new batch begins
            receiving = true;
            manifest = null; names = []; batch = []; parts = []; chunks = [];
            index = 0; pending = 0; got = 0; total = 0; all = 0; began = 0;
            clearInterval(recvTick);
            $('#receiveProgress').classList.remove('d-none');
            progress('Receiving...', 0);
          }
          names = names.concat(msg.files);
          if (!msg.last) return;
          manifest = names.map((f) => ({ path: safePath(f.path), size: Number(f.size), mime: String(f.mime || 'application/octet-stream'), isText: !!f.isText }));
          total = manifest.reduce((s, f) => s + f.size, 0);
          if (!(total <= MAX_TOTAL)) return abort('This share is over the 2 GB limit');
          closeFile();
        }
        if (msg.type === 'done' && manifest) {
          if (index !== manifest.length) return abort('Transfer was incomplete. Try again.');
          complete = true;
          receiving = false; manifest = null;
          $('#receiveBtn').disabled = false;
          conn.send(JSON.stringify({ type: 'received' }));
          $('#liveNote').classList.remove('d-none');
          showResult(batch);
          batch = [];
        }
      } else if (manifest && index < manifest.length) {
        if (!began) began = Date.now();
        chunks.push(data);
        got += data.byteLength; all += data.byteLength; pending += data.byteLength;
        // group small chunks so big files use less memory
        if (pending >= 2 * READ_BLOCK) { parts.push(new Blob(chunks)); chunks = []; pending = 0; }
        if (got > manifest[index].size) return abort('Invalid data received');
        if (Date.now() - shown > 150 || all === total) {
          shown = Date.now();
          progress(`Receiving ${manifest[index].path} ${speedText(all, total, began)}`, total ? all / total * 100 : 100);
        }
        closeFile();
      }
    });
    conn.on('close', () => {
      if (recvPeer !== peer) return;
      clearTimeout(giveUp);
      if (!complete) fail('Sender disconnected');
      else if (receiving) abort('Sender disconnected');
      else $('#liveNote').classList.add('d-none');
    });
  });
});

function startExpiry() {
  clearInterval(recvTick);
  const until = Date.now() + TTL;
  const tick = () => {
    $('#recvTimer').textContent = fmtTime(until - Date.now());
    if (Date.now() >= until) { resetReceiver(); $('#codeInput').value = ''; toast('Data expired and was cleared'); }
  };
  recvTick = setInterval(tick, 500);
  tick();
}

async function showResult(batch) {
  $('#receiveProgress').classList.add('d-none');
  $('#result').classList.remove('d-none');
  received = received.concat(batch);
  startExpiry();
  animateCss($('#result'), 'fadeInUp');

  const textItem = batch.find((f) => f.isText); // newest text replaces the old one
  const files = batch.filter((f) => !f.isText);
  if (textItem) {
    $('#receivedText').value = await textItem.blob.text();
    $('#textResult').classList.remove('d-none');
  }
  if (received.filter((f) => !f.isText).length > 1) $('#zipBtn').classList.remove('d-none');

  const added = [];
  files.slice(0, 200).forEach((f, i) => {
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
    added.push(col);
  });
  if (files.length > 200) $('#receivedList').append(el('p', 'text-secondary', `+ ${files.length - 200} more files. Use "Download all as ZIP".`));
  if (window.gsap && !reduced && files.length) gsap.from(added, { y: 25, opacity: 0, stagger: .04 });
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
  try { save(await zip.generateAsync({ type: 'blob', streamFiles: true }), 'codeshare.zip'); }
  finally { $('#zipBtn').disabled = false; }
};

/* ---------- shared link, PWA ---------- */
const linked = new URLSearchParams(location.search).get('code');
if (/^\d{6}$/.test(linked || '')) { setMode('receive'); $('#codeInput').value = linked; $('#receiveForm').requestSubmit(); }

window.addEventListener('beforeunload', (e) => { if (sendPeer) e.preventDefault(); });
let installEvent = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; $('#installBtn').classList.remove('d-none'); });
$('#installBtn').onclick = async () => { await installEvent?.prompt(); installEvent = null; $('#installBtn').classList.add('d-none'); };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
