/* جهان چهارم — سرور Cloudflare Workers + D1 (پلن رایگان) */
/* همهٔ بررسی‌های دسترسی این‌جا انجام می‌شود؛ مرورگر فقط نمایش می‌دهد. */

const FOREVER = 4102444800000, MINUTE = 60000, HOUR = 3600000, DAY = 86400000;
const ADMIN_ID = '25802580', OFFICIAL_ID = '400000', AI_ID = 'ai', UN_CHANNEL = 'c_un_channel', UN_GROUP = 'c_un_group';
const ADMIN_PASS_HASH = '4e41bca0588b255df5d1e3bcd2abe4e10933fbaec9f604bb6365f21107b422d8';
const ADMIN_PHRASE_HASH = '3c21f8bf6487cc3483f7665ca6f59917f0a2e7c078d31eb8eb33f0b24367f227';
const SLOT_PRICES = { 3: 5000, 4: 12000, 5: 25000, 6: 75000 };
const EMBLEM_PRICE = 8000;
const ATTACKS = {
  ground: { cost: 500, minutes: 5, words: 4000, banHours: 1, shameHours: 2, labelHours: 12, name: 'زمینی', emoji: '🪖' },
  air: { cost: 2500, minutes: 12, words: 12000, banHours: 4, shameHours: 8, labelHours: 30, name: 'هوایی', emoji: '✈️' },
  sea: { cost: 6500, minutes: 20, words: 21000, banHours: 24, shameHours: 30, labelHours: 45, name: 'دریایی', emoji: '🚢' },
  full: { cost: 10000, minutes: 30, words: 33000, banHours: 1, shameHours: 2, labelHours: 9999999999999, name: 'کامل', emoji: '⚔️' },
};
const RANKS = [[3, '🎗️', 1000], [5, '🥉', 2000], [10, '🥈', 3000], [25, '🥇', 5000], [50, '🏅', 7000], [125, '🎖️', 10000], [250, '🏆', 15000], [1000, '🪄', 35000], [5000, '🎩', 75000], [10000, '⚔️', 100000], [25000, '🔱', 200000]];
const PERM_KEYS = ['editChat', 'addMembers', 'removeMembers', 'editMsgs', 'deleteMsgs', 'pin', 'mute', 'ban', 'shield', 'titles', 'link'];
const FREE_EMBLEMS = ['star', 'fire', 'heart', 'bolt', 'leaf'];

let env = null;

/* ---------- ابزارها ---------- */
const j = x => JSON.stringify(x), p = x => { try { return JSON.parse(x); } catch (e) { return null; } };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function sha256(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return hex(d); }
async function pbkdf2(pass, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(bits);
}
const rand = n => { let s = ''; const c = 'abcdefghijkmnpqrstuvwxyz23456789'; while (s.length < n) s += c[Math.floor(Math.random() * c.length)]; return s; };
const R = (o, code = 200) => new Response(j(o), { status: code, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'GET,POST,OPTIONS' } });
const RE = (msg, code = 403) => R({ error: msg }, code);

/* ---------- لایهٔ داده (D1 با سند JSON برای هر موجودیت) ---------- */
async function q(sql, args = []) { const st = env.DB.prepare(sql).bind(...args); return (await st.all()).results; }
async function q1(sql, args = []) { const st = env.DB.prepare(sql).bind(...args); const r = await st.first(); return r || null; }
async function ex(sql, args = []) { await env.DB.prepare(sql).bind(...args).run(); }
async function kvGet(k, d = null) { const r = await q1('SELECT v FROM kv WHERE k=?', [k]); return r ? p(r.v) : d; }
async function kvSet(k, v) { await ex('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [k, j(v)]); }
async function curVersion() { const r = await q1('SELECT MAX(v) AS m FROM changes'); return (r && r.m) || 1; }
async function bump(k, id) { await ex('INSERT INTO changes(k,id) VALUES(?,?)', [k, id]); }
const now = () => Date.now();


async function seedServer() {
  if (await kvGet('seeded')) return;
  if (await q1('SELECT id FROM users WHERE id=?', [ADMIN_ID])) { await kvSet('seeded', 1); return; }
  await loadDB();
  const db = dbCache;
  const mk = (id, num, name, bio, emoji, extra) => ({ id, num: num || '', name, bio: bio || '', avatar: null, emoji: emoji || null, created: now(), online: false, lastSeen: 0, isAI: id === AI_ID, isOfficial: id === OFFICIAL_ID, ...(extra || {}) });
  const allEmblems = ['star','fire','heart','bolt','leaf','crown','diamond','rocket','dragon','skull','unicorn','lion','wolf','eagle','snake','tiger','shark','volcano','ice','galaxy','comet','sun','moon','rainbow','flower','butterfly','horse','mask','trophy','ring'];
  const admin = mk(ADMIN_ID, ADMIN_ID, 'مدیر جهان چهارم', 'مدیریت برنامهٔ جهان چهارم', '🛡️', { privacy: { id: 'all', idX: [], add: 'all', addX: [], msg: 'all', msgX: [], photo: 'all', photoX: [], bio: 'all', bioX: [] }, wallet: { balance: 0, tx: [] }, slots: { groups: 99, channels: 99 }, blocked: [], notif: {}, emblems: allEmblems, emblem: null, restrict: { msg: 0, attack: 0, create: 0, earn: 0 }, fullWins: 0, attackBanUntil: 0, shameUntil: 0, ranksClaimed: [], aiStamps: [], earnCap: null, settings: {}, devices: [] });
  db.users.push(admin);
  { const asalt = rand(12); await ex('INSERT INTO users(id,num,auth,data) VALUES(?,?,?,?)', [ADMIN_ID, ADMIN_ID, j({ salt: asalt, hash: await pbkdf2('08522580', asalt) }), j(admin)]); }
  const official = mk(OFFICIAL_ID, '', 'جهان چهارم', 'مرکز اعلان‌های جهان چهارم — همهٔ اعلان‌های برنامه اینجا نمایش داده می‌شوند', '🌐');
  db.users.push(official);
  await ex('INSERT INTO users(id,num,auth,data) VALUES(?,?,?,?)', [OFFICIAL_ID, '', j({}), j(official)]);
  const ai = mk(AI_ID, '', 'دستیار هوشمند', 'دستیار رسمی جهان چهارم؛ پاسخگوی سؤالات شما و مجری دستورات گروه‌ها', '🤖');
  db.users.push(ai);
  await ex('INSERT INTO users(id,num,auth,data) VALUES(?,?,?,?)', [AI_ID, '', j({}), j(ai)]);
  const mkChat = (id, type, title, about) => ({ id, type, title, about: about || '', avatar: null, emblem: null, members: [ADMIN_ID, OFFICIAL_ID], admins: [ADMIN_ID], perms: {}, mutes: {}, bans: [], owner: ADMIN_ID, created: now(), link: rand(15), titles: {}, locked: false, hiddenMembers: false, comments: false, shieldUntil: 0, noAttack: false, sign: null });
  await saveChat(db, mkChat(UN_CHANNEL, 'channel', 'سازمان ملل', 'کانال رسمی جهان چهارم — اخبار و اطلاعیه‌ها'));
  await saveChat(db, mkChat(UN_GROUP, 'group', 'سازمان ملل', 'گروه رسمی جهان چهارم'));
  await kvSet('seeded', 1);
}
async function ensureSchema() {
  await ex(`CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT)`);
  await ex(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, num TEXT, auth TEXT, data TEXT)`);
  await ex(`CREATE TABLE IF NOT EXISTS tokens(h TEXT PRIMARY KEY, uid TEXT, device TEXT, ghost INTEGER DEFAULT 0, pending INTEGER DEFAULT 0, created INTEGER, exp INTEGER)`);
  await ex(`CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, data TEXT)`);
  await ex(`CREATE TABLE IF NOT EXISTS msgs(id TEXT PRIMARY KEY, chat TEXT, data TEXT, created INTEGER)`);
  await ex(`CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, data TEXT)`);
  await ex(`CREATE TABLE IF NOT EXISTS changes(v INTEGER PRIMARY KEY AUTOINCREMENT, k TEXT, id TEXT)`);
  await ex(`CREATE TABLE IF NOT EXISTS userdata(uid TEXT PRIMARY KEY, uc TEXT, folders TEXT)`);
}

/* ---------- قواعد مشترک (پورت شده از کلاینت) ---------- */
const siteAdmin = uid => uid === ADMIN_ID;
const isOfficialU = u => !!u && u.id === OFFICIAL_ID;
const userByIdS = (db, id) => db.users.find(x => x.id === id) || null;
const chatByIdS = (db, id) => db.chats.find(x => x.id === id) || null;
function hasPerm(c, uid, key) {
  if (!c || c.type === 'private' || !c.members.includes(uid)) return false;
  if (c.owner === uid || siteAdmin(uid)) return true;
  if (uid === AI_ID) return true;
  if (!c.admins.includes(uid)) return false;
  return !!(c.perms[uid] || {})[key];
}
function canManage(c, uid) { return c && c.type !== 'private' && c.members.includes(uid) && (c.owner === uid || c.admins.includes(uid) || siteAdmin(uid)); }
const isMutedS = (c, uid) => !!(c.mutes && c.mutes[uid] && c.mutes[uid] > now());
function privacyAllows(target, key, actor) {
  if (!target || target.isAI || isOfficialU(target)) return true;
  if (siteAdmin(actor)) return true;
  if ((target.blocked || []).includes(actor)) return false;
  const rule = target.privacy ? target.privacy[key] : 'all', X = (target.privacy && target.privacy[key + 'X']) || [];
  if (actor === target.id) return true;
  return rule === 'nobody' ? X.includes(actor) : !X.includes(actor);
}
function canPostS(c, uid, me) {
  if (!c || !c.members.includes(uid)) return 'member';
  if (c.type === 'private') {
    const o = userByIdS(dbCache, c.members.find(m => m !== uid));
    if (o && isOfficialU(o)) return 'official';
    if (o && (o.blocked || []).includes(uid)) return 'blocked';
    if (me && me.restrict && me.restrict.msg > now()) return 'restricted';
    if (o && !privacyAllows(o, 'msg', uid)) return 'privacy';
    return null;
  }
  if (isMutedS(c, uid)) return 'muted';
  if (c.locked && !canManage(c, uid)) return 'locked';
  if (c.type === 'channel' && !(c.owner === uid || c.admins.includes(uid) || siteAdmin(uid))) return 'channel';
  if (me && me.restrict && me.restrict.msg > now()) return 'restricted';
  return null;
}
function canDeleteMsgS(c, uid, m, meU) {
  if (m.senderId === uid) return true;
  if (c.type === 'private') return !!(meU && m.senderId === OFFICIAL_ID && m.notif);
  return hasPerm(c, uid, 'deleteMsgs');
}
function canEditMsgS(c, uid, m) {
  if (m.svc || m.fwd || m.poll) return false;
  if (m.senderId === uid) return true;
  if (c.type === 'private') return false;
  return hasPerm(c, uid, 'editMsgs');
}
function wordCount(text) {
  let n = 0;
  for (const tok of String(text || '').split(/\s+/)) { if (!tok) continue; if (/[\p{L}]/u.test(tok) && !/^[\d\p{P}\p{S}\s]+$/u.test(tok)) n++; }
  return n;
}
const stripMdS = s => String(s || '').replace(/```[\s\S]*?```|`[^`\n]*`/g, m => m.replace(/`/g, '')).replace(/(\*\*|__|~~|==|\|\||\+\+|!!|@@|##|%%|\$\$|\^\^)/g, '').replace(/@\[([^\]]+)\]\([^)]*\)/g, '$1');

/* ---------- حافظهٔ موقت درخواست ---------- */
let dbCache = null;
async function loadDB() {
  const users = (await q('SELECT data FROM users')).map(r => p(r.data));
  const chats = (await q('SELECT data FROM chats')).map(r => p(r.data));
  const msgs = (await q('SELECT id, data FROM msgs')).map(r => ({ ...p(r.data) }));
  const reports = (await q('SELECT data FROM reports')).map(r => p(r.data));
  const db2 = { devices: {}, folders: {}, uc: {} };
  for (const r of await q('SELECT uid, uc, folders FROM userdata')) { if (r.uc) db2.uc[r.uid] = p(r.uc); if (r.folders) db2.folders[r.uid] = p(r.folders); }
  const [site, attacks, seq] = await Promise.all([kvGet('site'), kvGet('attacks', []), kvGet('seq', 1)]);
  const version = await curVersion();
  dbCache = { users, chats, messages: msgs, reports, site, attacks, version, seq, devices: {}, folders: db2.folders, uc: db2.uc, sessions: [] };
  return dbCache;
}
async function nextMsgId() {
  const s = (await kvGet('seq', 1)) + 1; await kvSet('seq', s); return 'm' + s;
}

/* ---------- پیام‌رسان داخلی (اعلان‌ها) ---------- */
async function privateChatIdIn(db, a, b) {
  let c = db.chats.find(x => x.type === 'private' && x.members.length === 2 && x.members.includes(a) && x.members.includes(b));
  if (!c) { c = { id: 'c' + (++db.seq), type: 'private', title: '', members: [a, b], admins: [], owner: null, created: now() }; db.chats.push(c); await saveChat(db, c); }
  return c.id;
}
async function addMsgS(db, chatId, senderId, text, extra = {}) {
  const m = { id: await nextMsgId(), chatId, senderId, text, date: now(), readBy: [senderId], ...extra };
  db.messages.push(m);
  await ex('INSERT INTO msgs(id, chat, data, created) VALUES(?,?,?,?)', [m.id, chatId, j(m), m.date]);
  await bump('msg', m.id); await bump('chat', chatId);
  return m;
}
async function creditS(db, uid, amount, type, note) {
  const u = userByIdS(db, uid); if (!u || u.isAI) return false;
  u.wallet = u.wallet || { balance: 0, tx: [] };
  u.wallet.balance = Math.round((u.wallet.balance + amount) * 100) / 100;
  u.wallet.tx.unshift({ id: 't' + Math.random().toString(36).slice(2, 9), type, amount, note: note || '', date: now() });
  if (u.wallet.tx.length > 300) u.wallet.tx.length = 300;
  await ex('UPDATE users SET data=? WHERE id=?', [j(u), uid]); await bump('user', uid);
  return true;
}
async function notifyUserS(db, uid, type, text) {
  const u = userByIdS(db, uid); if (!u || u.isAI) return false;
  if (u.notif && u.notif[type] === false) return false;
  const cid = await privateChatIdIn(db, OFFICIAL_ID, uid);
  const st = (db.uc[uid] = db.uc[uid] || {}); st[cid] = st[cid] || {}; st[cid].clearedAt = 0;
  await addMsgS(db, cid, OFFICIAL_ID, text, { notif: type, readBy: [OFFICIAL_ID] });
  return true;
}
async function saveChat(db, c) { await ex('INSERT INTO chats(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [c.id, j(c)]); await bump('chat', c.id); }
async function saveUser(db, u) { await ex('INSERT INTO users(id,num,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [u.id, u.num || '', j(u)]); await bump('user', u.id); }
async function saveMsg(db, m) { await ex('INSERT INTO msgs(id,chat,data,created) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [m.id, m.chatId, j(m), m.date]); await bump('msg', m.id); }
async function delMsgRow(id) { await ex('DELETE FROM msgs WHERE id=?', [id]); }
async function saveReports(db) { for (const r of db.reports) await ex('INSERT INTO reports(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [r.id, j(r)]); await bump('site', 'reports'); }
async function saveAttacks(db) { await kvSet('attacks', db.attacks); await bump('site', 'attacks'); }

/* ---------- حملات: شمارش، موفقیت، شکست، جلوگیری ---------- */
async function onMessageForAttack(db, c, m) {
  if (c.type !== 'group' || m.svc) return;
  const a = db.attacks.find(x => x.chatId === c.id && x.status === 'running');
  if (!a || m.senderId !== a.by) return;
  a.words += wordCount(m.text);
  if (a.words >= a.needed) await attackSuccessS(db, a);
  else await saveAttacks(db);
}
async function attackSuccessS(db, a) {
  const t = ATTACKS[a.type], c = chatByIdS(db, a.chatId), u = userByIdS(db, a.by), n = now();
  a.status = 'success'; a.ended = n;
  c.attacked = { type: a.type, by: a.by, at: n, until: t.labelHours > 99999999 ? FOREVER : n + t.labelHours * HOUR };
  if (a.type === 'full') { c.noAttack = true; u.fullWins = (u.fullWins || 0) + 1; for (const [wn, ic, rw] of RANKS) { if (u.fullWins >= wn && !(u.ranksClaimed || []).includes(wn)) { u.ranksClaimed = (u.ranksClaimed || []).concat([wn]); await creditS(db, u.id, rw, 'reward', 'جایزهٔ نشان ' + ic + ' برای ' + wn + ' حملهٔ کامل موفق'); notifyUserS(db, u.id, 'wallet', `🎗️ **نشان ${ic}** برای ${wn} حملهٔ کامل موفق گرفتی و **${rw} تومان** جایزه گرفتید!`); } } }
  await addMsgS(db, c.id, 'system', a.type === 'full' ? `🏆 این گروه توسط ${u.name} حملهٔ کامل شده و فتح شد!` : `${t.emoji} این گروه توسط ${u.name} «${t.name}» شد`, { svc: true });
  await notifyUserS(db, u.id, 'attack', `🏆 **حملهٔ «${t.name}» شما موفق شد**${a.type === 'full' ? ' و گروه فتح شد!' : '.'}\nگروه: «${stripMdS(c.title)}»`);
  if (c.owner !== a.by) await notifyUserS(db, c.owner, 'attack', `💔 **گروه «${stripMdS(c.title)}» هدف حملهٔ موفق قرار گرفت**${a.type === 'full' ? ' و فتح شد.' : '.'}\nحمله‌کننده: ${u.name}`);
  await saveChat(db, c); await saveUser(db, u); await saveAttacks(db);
}
async function attackFailS(db, a, reason) {
  const t = ATTACKS[a.type], c = chatByIdS(db, a.chatId), u = userByIdS(db, a.by), n = now();
  a.status = 'failed'; a.ended = n; a.reason = reason || '';
  if (u && !siteAdmin(u.id)) { u.attackBanUntil = n + t.banHours * HOUR; u.shameUntil = n + t.shameHours * HOUR; }
  if (c) await addMsgS(db, c.id, 'system', `💔 «${t.name}» ${u ? u.name : ''} شکست خورد`, { svc: true });
  if (u) await notifyUserS(db, u.id, 'attack', `💔 **حملهٔ «${t.name}» شما شکست خورد**${reason === 'stopped' ? ' (با دکمهٔ جلوگیری متوقف شد).' : ' (مهلت تمام شد).'}`);
  if (u) await saveUser(db, u); await saveAttacks(db);
}
async function settleAttacksS(db) {
  let changed = false;
  for (const a of db.attacks.filter(x => x.status === 'running')) {
    if (now() > a.deadline) { await attackFailS(db, a, 'time'); changed = true; }
  }
  return changed;
}

/* ---------- فیلتر حالت برای هر کاربر ---------- */
function stateFor(db, me, full) {
  const meIsAdmin = siteAdmin(me.id);
  const users = db.users.filter(u => !u.deleted).map(u => {
    const o = { ...u };
    if (o.auth) delete o.auth;
    if (o.id !== me.id && !meIsAdmin) {
      if (!privacyAllows(u, 'photo', me.id)) o.avatar = null;
      if (!privacyAllows(u, 'bio', me.id)) o.bio = '';
      o.blocked = []; o.devices = []; o.wallet = { balance: 0, tx: [] }; o.restrict = { msg: 0, attack: 0, create: 0, earn: 0 };
      o.slots = { groups: 2, channels: 2 }; o.notif = {}; o.aiStamps = []; o.earnCap = null; o.devicesSeen = undefined;
    }
    if (o.id !== me.id) { o.aiStamps = []; delete o.ucData; delete o.folderData; }
    if (o.isAI) { delete o.wallet; o.aiStamps = []; }
    return o;
  });
  const myChats = db.chats.filter(c => meIsAdmin || c.members.includes(me.id) || c.id === UN_CHANNEL || c.id === UN_GROUP);
  const chats = myChats.map(c => {
    const o = { ...c };
    if (o.hiddenMembers && !canManage(c, me.id)) o.members = o.members.filter(m => m === me.id);
    return o;
  });
  const chatIds = new Set(chats.map(c => c.id));
  const messages = db.messages.filter(m => chatIds.has(m.chatId));
  const uc = db.uc[me.id] || {};
  const folders = {}; if (db.folders && db.folders[me.id]) folders[me.id] = db.folders[me.id];
  const meU = userByIdS(db, me.id);
  const site = { ...db.site }; delete site.adminPhraseHash;
  return { users, chats, messages, reports: db.reports, attacks: db.attacks, site, devices: (meU && meU.devices) || {}, folders, uc, seq: db.seq, version: db.version, me: me.id };
}

/* ---------- توکن‌ها ---------- */
async function makeToken(uid, device, ghost, pending) {
  const tok = rand(20) + Math.floor(Math.random() * 1e15).toString(36) + rand(20);
  const h = await sha256(tok);
  await ex('INSERT INTO tokens(h,uid,device,ghost,pending,created,exp) VALUES(?,?,?,?,?,?,?)', [h, uid, device || 'دستگاه', ghost ? 1 : 0, pending ? 1 : 0, now(), now() + 30 * DAY]);
  await ex('DELETE FROM tokens WHERE exp < ?', [now()]);
  return tok;
}
async function authUser(req) {
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!auth) return null;
  const h = await sha256(auth);
  const t = await q1('SELECT * FROM tokens WHERE h=?', [h]);
  if (!t || t.exp < now() || t.pending) return null;
  await ex('UPDATE tokens SET exp=? WHERE h=?', [now() + 30 * DAY, h]);
  await loadDB();
  const u = userByIdS(dbCache, t.uid);
  if (!u) return null;
  return { u, ghost: !!t.ghost };
}

/* ---------- ثبت‌نام / ورود ---------- */
async function shapeNewUser(num, name, bio, avatar) {
  return { id: num, num, name, bio: bio || '', avatar: avatar || null, emoji: null, created: now(), banned: false, online: true, lastSeen: now(),
    privacy: { id: 'all', idX: [], add: 'all', addX: [], msg: 'all', msgX: [], photo: 'all', photoX: [], bio: 'all', bioX: [] },
    wallet: { balance: 0, tx: [] }, slots: { groups: 2, channels: 2 }, fullWins: 0, attackBanUntil: 0, shameUntil: 0, ranksClaimed: [],
    restrict: { msg: 0, attack: 0, create: 0, earn: 0 }, earnCap: null, aiStamps: [], blocked: [], notif: {}, emblems: FREE_EMBLEMS.slice(), emblem: null, devices: [], settings: {} };
}
async function register(req) {
  const b = await req.json();
  const num = String(b.num || '').replace(/\D/g, '');
  if (num.length < 6 || num.length > 12) return RE('شناسه باید 6 تا 12 رقم باشد', 400);
  if (!/^\d{4,12}$/.test(String(b.pass || ''))) return RE('رمز باید 4 تا 12 رقم باشد', 400);
  const name = String(b.name || '').trim(); if (!name) return RE('نام را وارد کنید', 400);
  if (String(b.bio || '').length > 300 || String(name).length > 40) return RE('متن طولانی است', 400);
  const avatar = typeof b.avatar === 'string' && b.avatar.startsWith('data:image') && b.avatar.length < 400000 ? b.avatar : null;
  if (await q1('SELECT id FROM users WHERE num=?', [num])) return RE('این شناسه قبلاً ثبت شده؛ وارد شوید', 400);
  await loadDB();
  const salt = rand(12), hash = await pbkdf2(b.pass, salt);
  const u = await shapeNewUser(num, name, String(b.bio || '').trim(), avatar);
  dbCache.users.push(u);
  await ex('INSERT INTO users(id,num,auth,data) VALUES(?,?,?,?)', [num, num, j({ salt, hash, failed: 0 }), j(u)]);
  await bump('user', num);
  // عضویت سازمان ملل + گفتگوی اعلان‌ها + خوش‌آمد
  const g = chatByIdS(dbCache, UN_GROUP), ch = chatByIdS(dbCache, UN_CHANNEL);
  if (g && !g.members.includes(num)) { g.members.push(num); await saveChat(dbCache, g); await addMsgS(dbCache, g.id, 'system', `${name} به گروه پیوست`, { svc: true }); }
  if (ch && !ch.members.includes(num)) { ch.members.push(num); await saveChat(dbCache, ch); }
  const cid = await privateChatIdIn(dbCache, OFFICIAL_ID, num);
  const site = dbCache.site;
  const welcome = String(site.welcome || '').replace(/\{name\}/g, name).replace(/\{id\}/g, num);
  const st = (dbCache.uc[num] = dbCache.uc[num] || {}); st[cid] = st[cid] || {}; st[cid].clearedAt = 0;
  await addMsgS(dbCache, cid, OFFICIAL_ID, welcome, { notif: 'system', readBy: [OFFICIAL_ID] });
  const token = await makeToken(num, b.device, false);
  dbCache.version = await curVersion();
  return R({ token, user: u, version: dbCache.version });
}
async function login(req) {
  const b = await req.json();
  const num = String(b.num || '').replace(/\D/g, '');
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const fk = 'fail:' + ip + ':' + num, fails = (await kvGet(fk, { n: 0, t: 0 }));
  if (fails.n >= 10 && now() - fails.t < 900000) return RE('تلاش‌های زیاد؛ 15 دقیقه بعد دوباره', 429);
  const row = await q1('SELECT * FROM users WHERE num=?', [num]);
  if (!row) return RE('شناسه یا رمز اشتباه است', 401);
  const a = p(row.auth);
  const hash = await pbkdf2(String(b.pass || ''), a.salt);
  if (hash !== a.hash) { await kvSet(fk, { n: fails.n + 1, t: now() }); return RE('شناسه یا رمز اشتباه است', 401); }
  await kvSet(fk, { n: 0, t: 0 });
  await loadDB();
  const u = userByIdS(dbCache, num);
  if (!u) return RE('حساب پیدا نشد', 401);
  if (u.banned && (!u.bannedUntil || u.bannedUntil >= FOREVER || u.bannedUntil > now())) return RE('این حساب توسط مدیریت مسدود شده است', 403);
  u.online = true; u.lastSeen = now(); await saveUser(dbCache, u);
  const token = await makeToken(num, b.device, false, num === ADMIN_ID);
  return R({ token, user: u, version: dbCache.version, needPhrase: num === ADMIN_ID });
}
async function verifyPhrase(req) {
  const b = await req.json();
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const t = auth ? await q1('SELECT * FROM tokens WHERE h=?', [await sha256(auth)]) : null;
  if (!t || t.uid !== ADMIN_ID || !t.pending) return RE('درخواست نامعتبر است', 403);
  const site = dbCache.site || (await kvGet('site'));
  if (await sha256('phrase:' + String(b.phrase || '').trim()) !== site.adminPhraseHash) return RE('جملهٔ امنیتی اشتباه است', 403);
  await ex('UPDATE tokens SET pending=0 WHERE h=?', [t.h]);
  return R({ ok: true });
}
async function logout(req) {
  const auth = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (auth) await ex('DELETE FROM tokens WHERE h=?', [await sha256(auth)]);
  return R({ ok: true });
}

/* ---------- دریافت حالت ---------- */
async function state(req, url) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const db = dbCache;
  await settleAttacksS(db);
  const since = +(url.searchParams.get('since') || 0);
  if (since && since < db.version) {
    const rows = await q('SELECT k, id FROM changes WHERE v > ?', [since]);
    const want = new Set(rows.map(r => r.k + ':' + r.id));
    console.log('DBG delta since=' + since + ' dbv=' + db.version + ' rows=' + j(rows));
    const all = stateFor(db, a.u, false);
    const out = { version: db.version, me: a.u.id, users: [], chats: [], messages: [], reports: [], attacks: null, site: null, folders: null, uc: null, devices: null, seq: db.seq, del: { messages: [], chats: [], users: [] } };
    if (want.has('site:site')) { out.site = all.site; out.reports = all.reports; out.attacks = all.attacks; }
    if (want.has('site:attacks')) out.attacks = all.attacks;
    if (want.has('site:reports')) out.reports = all.reports;
    const foldersChanged = [...want].some(x => x.startsWith('folders:'));
    if (foldersChanged) out.folders = all.folders;
    const ucChanged = [...want].some(x => x.startsWith('uc:'));
    if (ucChanged) out.uc = all.uc;
    for (const entry of want) { const [k, id] = entry.split(':');
      if (k === 'user') { const u = all.users.find(x => x.id === id); if (u) out.users.push(u); else out.del.users.push(id); }
      if (k === 'chat') { const c = all.chats.find(x => x.id === id); if (c) out.chats.push(c); else out.del.chats.push(id); }
      if (k === 'msg') { const m = all.messages.find(x => x.id === id); if (m) out.messages.push(m); else out.del.messages.push(id); }
    }
    return R(out);
  }
  return R(stateFor(db, a.u, true));
}

/* ---------- همگام‌سازی نوشتن‌ها (با اعتبارسنجی کامل) ---------- */
async function sync(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, meU = a.u, db = dbCache;
  const b = await req.json();
  console.log('SYNC me=' + me + ' new=' + (b.newMsgs || []).length + ' chg=' + (b.chgMsgs || []).length + ' chats=' + (b.chats || []).length + ' users=' + (b.users || []).length + ' del=' + (b.delMsgs || []).length + '/' + (b.delChats || []).length);
  const map = {};
  const apply = { users: [], messages: [], chats: [], wallet: null, maps: b.maps || null };
  const reject = msg => { console.log('SYNC REJECT me=' + me + ': ' + msg); return RE(msg, 403); };
  // گفتگوها
  for (const c of (b.chats || [])) {
    let old = chatByIdS(db, c.id);
    if (!old) {
      // گفتگوی جدید (ساخت گروه/کانال) — شناسه از سرور
      if (!/^(tc|c_un)/.test(c.id) && !/^t/.test(c.id)) return reject('گفتگو پیدا نشد');
      if (c.type === 'private') {
        const other = (c.members || []).find(x => x !== me);
        const o = other ? userByIdS(db, other) : null;
        if (!o) return reject('کاربر پیدا نشد');
        const exists = db.chats.find(x => x.type === 'private' && x.members.length === 2 && x.members.includes(me) && x.members.includes(other));
        if (exists) { map[c.id] = exists.id; apply.chats.push(exists); continue; }
        const real2 = 'c' + rand(10);
        map[c.id] = real2;
        const pc = { id: real2, type: 'private', title: '', members: [me, other], admins: [], owner: null, created: now() };
        db.chats.push(pc); await saveChat(db, pc); apply.chats.push(pc);
        continue;
      }
      if (!['group', 'channel'].includes(c.type)) return reject('نوع گفتگو نامعتبر است');
      const title = String(c.title || '').trim();
      if (!title || title.length > 64) return reject('نام گفتگو نامعتبر است');
      const kind = c.type === 'group' ? 'groups' : 'channels';
      const owned = db.chats.filter(x => x.type === c.type && x.owner === me).length;
      const slots = (meU.slots || {})[kind] || 2;
      if (!(meU.restrict && meU.restrict.create > now()) && owned >= slots && !siteAdmin(me)) return reject('سقف ساخت گفتگو پر شده است');
      const real = 'c' + rand(10);
      map[c.id] = real;
      old = { id: real, type: c.type, title, about: String(c.about || '').slice(0, 300), avatar: c.avatar && String(c.avatar).startsWith('data:image') && c.avatar.length < 900000 ? c.avatar : null, emblem: null, members: [me], admins: [], perms: {}, mutes: {}, bans: [], owner: me, created: now(), link: rand(15), titles: {}, locked: false, hiddenMembers: false, comments: false, shieldUntil: 0, noAttack: false, sign: null };
      db.chats.push(old);
      for (const id of (c.members || [])) {
        if (id === me) continue;
        const u2 = userByIdS(db, id);
        if (!u2) continue;
        if (!privacyAllows(u2, 'add', me) && !siteAdmin(me)) continue;
        if ((u2.blocked || []).includes(me) || (meU.blocked || []).includes(id)) continue;
        old.members.push(id);
        if (id === AI_ID) { old.admins.push(AI_ID); old.perms[AI_ID] = { all: true }; }
      }
      if (c.type === 'group') await addMsgS(db, real, 'system', `${meU.name} گروه «${title}» را ساخت`, { svc: true });
      await saveChat(db, old); apply.chats.push(old);
      continue;
    }
    if (j(stripVolatile(old)) === j(stripVolatile(c))) continue;
    if (j(stripVolatile(old)) === j(stripVolatile(c))) continue;
    const rules = [
      [['title', 'about', 'avatar', 'emblem', 'sign', 'link'], () => hasPerm(old, me, 'editChat') || old.type === 'private'],
      [['hiddenMembers', 'comments'], () => old.owner === me || siteAdmin(me) || hasPerm(old, me, 'editChat')],
      [['pinned'], () => hasPerm(old, me, 'pin')],
      [['shieldUntil'], () => old.owner === me || hasPerm(old, me, 'shield') || siteAdmin(me)],
      [['noAttack'], () => siteAdmin(me)],
      [['drafts', 'bgOnly'], () => true],
    ];
    const changes = [];
    for (const k of Object.keys(c)) {
      if (['members', 'admins', 'perms', 'mutes', 'bans', 'titles', 'attacked', 'id', 'type', 'owner', 'created'].includes(k)) continue;
      if (j(old[k]) === j(c[k])) continue;
      const rule = rules.find(r => r[0].includes(k));
      if (!rule || !rule[1]()) return reject('اجازهٔ این تغییر در گفتگو را ندارید');
      old[k] = c[k]; changes.push(k);
    }
    // اعضا
    if (j(old.members) !== j(c.members)) {
      const added = c.members.filter(x => !old.members.includes(x));
      const removed = old.members.filter(x => !c.members.includes(x));
      for (const id of added) {
        const u = userByIdS(db, id);
        if (!u) return reject('کاربر پیدا نشد');
        if (old.type !== 'private') {
          if (!privacyAllows(u, 'add', me) && !siteAdmin(me)) return reject('این کاربر اجازهٔ افزودن به گروه/کانال را به شما نداده است');
          if ((u.blocked || []).includes(me) || (meU.blocked || []).includes(id)) return reject('به دلیل مسدودی، افزودن ممکن نیست');
          if ((old.bans || []).find(x => x.id === id && x.until > now())) return reject('این کاربر در گروه بن است');
        }
        old.members.push(id);
        console.log('DBG ADDMEMBER chat=' + old.id + ' by=' + me + ' added=' + id + ' type=' + old.type);
        await addMsgS(db, old.id, 'system', `${meU.name} ${u.name} را اضافه کرد`, { svc: true });
      }
      for (const id of removed) {
        if (id === me || siteAdmin(me) || hasPerm(old, me, 'removeMembers')) {
          if (old.owner === id) return reject('مالک را نمی‌توان حذف کرد');
          old.members = old.members.filter(x => x !== id);
          old.admins = (old.admins || []).filter(x => x !== id);
        } else { console.log('DBG remove: chat=' + old.id + ' remover=' + me + ' target=' + id + ' recvMembers=' + j(c.members) + ' srvMembers=' + j(old.members) + ' recvOwner=' + c.owner + ' srvOwner=' + old.owner); return reject('اجازهٔ حذف عضو را ندارید'); }
      }
    }
    if (j(old.admins || []) !== j(c.admins || []) || j(old.perms || {}) !== j(c.perms || {})) {
      if (old.owner !== me && !siteAdmin(me)) return reject('فقط مالک دسترسی مدیران را تغییر می‌دهد');
      const addedA = (c.admins || []).filter(x => !(old.admins || []).includes(x));
      for (const id of addedA) if (id !== AI_ID && !old.members.includes(id)) return reject('مدیر باید عضو باشد');
      old.admins = c.admins || []; old.perms = c.perms || {};
      for (const id of addedA) if (id === AI_ID) old.perms[AI_ID] = { all: true };
    }
    if (j(old.mutes || {}) !== j(c.mutes || {})) {
      for (const k of Object.keys(c.mutes || {})) {
        if ((old.mutes || {})[k] !== c.mutes[k]) {
          if (k === me || siteAdmin(me) || (hasPerm(old, me, 'mute') && old.owner !== k)) old.mutes[k] = c.mutes[k];
          else return reject('اجازهٔ سکوت را ندارید');
        }
      }
      for (const k of Object.keys(old.mutes || {})) if (!(k in (c.mutes || {})) && (k === me || siteAdmin(me) || hasPerm(old, me, 'mute'))) delete old.mutes[k];
    }
    if (j(old.bans || []) !== j(c.bans || [])) {
      for (const bn of (c.bans || [])) {
        if (!(old.bans || []).find(x => x.id === bn.id && x.until === bn.until)) {
          if (!hasPerm(old, me, 'ban') || old.owner === bn.id) return reject('اجازهٔ بن را ندارید');
          old.bans = (old.bans || []).filter(x => x.id !== bn.id); old.bans.push(bn);
        }
      }
    }
    if (j(old.titles || {}) !== j(c.titles || {})) {
      for (const k of Object.keys(c.titles || {})) {
        if ((old.titles || {})[k] !== c.titles[k]) {
          if (!hasPerm(old, me, 'titles') || old.owner === k) return reject('اجازهٔ تعیین لقب را ندارید');
          old.titles[k] = c.titles[k];
        }
      }
      for (const k of Object.keys(old.titles || {})) if (!(k in (c.titles || {})) && (k === me || hasPerm(old, me, 'titles'))) delete old.titles[k];
    }
    if (typeof c.members !== 'undefined' && c.members.length === 0 && old.type !== 'private') return reject('گروه نمی‌تواند بی‌عضو شود');
    await saveChat(db, old); apply.chats.push(old);
  }
  for (const id of (b.delChats || [])) {
    const old = chatByIdS(db, id);
    if (!old || old.type === 'private') continue;
    const full = old.attacked && old.attacked.type === 'full' && now() - old.attacked.at < 15 * DAY;
    if (!(old.owner === me || siteAdmin(me)) || (full && me !== ADMIN_ID)) return reject('اجازهٔ حذف این گروه را ندارید');
    db.chats = db.chats.filter(x => x.id !== id);
    await ex('DELETE FROM chats WHERE id=?', [id]);
    for (const m of db.messages.filter(m => m.chatId === id)) await delMsgRow(m.id);
    db.messages = db.messages.filter(m => m.chatId !== id);
    await bump('site', 'chats');
  }
  // پیام‌های جدید
  for (const m of (b.newMsgs || [])) {
    m.chatId = map[m.chatId] || m.chatId;
    if (m.cid) { const dup = db.messages.find(x => x.cid === m.cid && x.senderId === m.senderId); if (dup) { map[m.id] = dup.id; apply.messages.push(dup); continue; } }
    const c = chatByIdS(db, m.chatId);
    if (!c) return reject('گفتگو پیدا نشد');
    if (m.senderId === me && !c.members.includes(me)) return reject('شما عضو این گفتگو نیستید');
    if (m.svc && m.senderId === 'system') { /* پیام سیستمی ظاهری */ }
    else {
      const why = canPostS(c, m.senderId, m.senderId === me ? meU : userByIdS(db, me));
      if (why) { const M = { member: 'عضو این گفتگو نیستید', official: 'حساب جهان چهارم پیام دریافت نمی‌کند', blocked: 'شما مسدود شده‌اید', restricted: 'ارسال پیام شما محدود شده است', privacy: 'این کاربر اجازهٔ دریافت پیام ندارد', muted: 'شما سکوت شده‌اید', locked: 'گروه قفل است', channel: 'فقط مدیران می‌توانند در کانال پست بگذارند' }; return reject(M[why] || 'ارسال ممکن نیست'); }
      if (m.senderId === OFFICIAL_ID) {
        if (!siteAdmin(me)) return reject('فقط مدیر سایت می‌تواند با حساب رسمی پیام بدهد');
      } else if (m.senderId !== me && m.senderId !== AI_ID) return reject('فرستنده معتبر نیست');
      if (m.senderId === AI_ID) {
        const mu = userByIdS(db, me);
        mu.aiStamps = mu.aiStamps || [];
        mu.aiStamps = mu.aiStamps.filter(t => t > now() - 86400000);
        if (!siteAdmin(me)) {
          if (mu.aiStamps.filter(t => t > now() - 60000).length >= (db.site.aiPerMin || 3)) return reject('سقف پیام دستیار در دقیقه پر است');
          if (mu.aiStamps.filter(t => t > now() - 86400000).length >= (db.site.aiPerDay || 90)) return reject('سقف روزانهٔ دستیار پر است');
        }
        mu.aiStamps.push(now()); await saveUser(db, mu); apply.users.push(mu);
      }
    }
    const text = String(m.text || '');
    if (text.length > 4000) return reject('پیام طولانی است');
    if (m.photo && !(String(m.photo).startsWith('data:image') && m.photo.length < 900000)) return reject('عکس بزرگ‌تر از حد مجاز است');
    const real = m.id && /^t/.test(m.id) ? await nextMsgId() : (m.id || await nextMsgId());
    if (m.id && /^t/.test(m.id)) m.cid = m.id;
    if (real !== m.id) map[m.id] = real;
    m.id = real; m.date = m.date || now(); m.readBy = [m.senderId];
    db.messages.push(m);
    await ex('INSERT INTO msgs(id,chat,data,created) VALUES(?,?,?,?)', [m.id, m.chatId, j(m), m.date]);
    await bump('msg', m.id); await bump('chat', m.chatId);
    apply.messages.push(m);
    await onMessageForAttack(db, c, m);
    // کسب تومان در گروه (سقف در سرور)
    if (c.type === 'group' && !m.svc && m.senderId === me && !m.earned) {
      const u = userByIdS(db, me);
      if (!(u.restrict && u.restrict.earn > now())) {
        const cap = (u.earnCap != null ? u.earnCap : db.site.earnCap) || 0;
        const recent = db.messages.filter(x => x.senderId === me && x.earned && x.date > now() - 10000).length;
        if (recent < cap) { m.earned = true; await saveMsg(db, m); await creditS(db, me, 1, 'earn', 'ارسال پیام در گروه'); apply.wallet = userByIdS(db, me).wallet; apply.users.push(userByIdS(db, me)); }
      }
    }
  }
  // ویرایش/حذف/واکنش/خواندن/رأی پیام‌ها
  for (const m of (b.chgMsgs || [])) {
    if (m.chatId && map[m.chatId]) m.chatId = map[m.chatId];
    const old = db.messages.find(x => x.id === m.id);
    if (!old) return reject('پیام پیدا نشد');
    const c = chatByIdS(db, m.chatId);
    if (j(old) === j(m)) continue;
    // واکنش‌ها: فقط تغییرهای خود کاربر پذیرفته است
    if (j(old.reactions || {}) !== j(m.reactions || {})) {
      const or = old.reactions || {}, nr = m.reactions || {};
      const merged = {};
      for (const e in or) merged[e] = (or[e] || []).filter(x => x !== me);
      for (const e in nr) if ((nr[e] || []).includes(me)) { merged[e] = merged[e] || []; merged[e].push(me); }
      for (const e in merged) if (!merged[e].length) delete merged[e];
      m.reactions = merged;
    }
    if (j(old.readBy || []) !== j(m.readBy || [])) {
      m.readBy = (old.readBy || []).concat([(m.readBy || []).includes(me) ? me : null].filter(Boolean));
    }
    if (m.views && (old.views || []).length !== m.views.length && !old.views.includes(me)) m.views = (old.views || []).concat([me]);
    if (old.text !== m.text) {
      if (!canEditMsgS(c, me, old)) return reject('اجازهٔ ویرایش این پیام را ندارید');
      if (String(m.text || '').length > 4000) return reject('پیام طولانی است');
      m.editDate = m.editDate || now();
    }
    if (m.poll && old.poll && j(old.poll.votes || {}) !== j(m.poll.votes || {})) {
      m.poll = { ...old.poll, votes: { ...(old.poll.votes || {}), [me]: m.poll.votes[me] } };
    }
    Object.assign(old, m, { reactions: m.reactions, readBy: m.readBy });
    await saveMsg(db, old); apply.messages.push(old);
  }
  for (const id of (b.delMsgs || [])) {
    const old = db.messages.find(x => x.id === id);
    if (!old) continue;
    const c = chatByIdS(db, old.chatId);
    if (!canDeleteMsgS(c, me, old, meU)) return reject('اجازهٔ حذف این پیام را ندارید');
    db.messages = db.messages.filter(x => x.id !== id);
    await delMsgRow(id); await bump('chat', old.chatId);
    for (const r of db.reports) if (r.msgId === id) r.status = 'resolved';
    await saveReports(db);
  }
  // کاربران
  const SELF_OK = ['name', 'bio', 'avatar', 'emoji', 'settings', 'privacy', 'notif', 'blocked', 'emblem', 'devices', 'online', 'lastSeen', 'devicesSeen', 'deleted'];
  for (const u of (b.users || [])) {
    const old = userByIdS(db, u.id);
    if (!old) return reject('کاربر پیدا نشد');
    if (old.isAI) return reject('دستیار قابل تغییر نیست');
    if (j(stripVolatile(old)) === j(stripVolatile(u))) continue;
    const self = u.id === me, admin = siteAdmin(me);
    const ADMIN_ONLY = ['banned', 'bannedUntil', 'restrict', 'wallet', 'slots', 'fullWins', 'attackBanUntil', 'shameUntil', 'ranksClaimed', 'earnCap'];
    for (const k of Object.keys(u)) {
      if (k === 'id' || j(old[k]) === j(u[k])) continue;
      if (ADMIN_ONLY.includes(k)) {
        if (!admin) return reject('فقط مدیر سایت مجاز است');
        if (k === 'banned' || k === 'bannedUntil') { /* بن */ }
        old[k] = u[k];
        if (k === 'banned' && u.banned) { await ex('DELETE FROM tokens WHERE uid=? AND ghost=0', [u.id]); }
        continue;
      }
      if (!self) return reject('فقط اطلاعات خودتان قابل تغییر است');
      if (SELF_OK.includes(k)) {
        if (k === 'emblem' && u.emblem && !(isAdminSelf(old) || (old.emblems || []).includes(u.emblem))) return reject('این نماد را ندارید');
        if (k === 'deleted' && u.deleted) return reject('حذف حساب با دکمهٔ خودش انجام شود');
        old[k] = u[k];
      } else return reject('تغییر این فیلد مجاز نیست');
    }
    await saveUser(db, old); apply.users.push(old);
  }
  // پوشه‌ها، uc، گزارش‌ها، تنظیمات سایت
  if (b.folders) { db.folders[me] = b.folders[me] || []; await ex('INSERT INTO userdata(uid,uc,folders) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET folders=excluded.folders', [me, j(db.uc[me] || {}), j(db.folders[me])]); await bump('folders', me); }
  if (b.uc) { db.uc[me] = b.uc[me] || {}; await ex('INSERT INTO userdata(uid,uc,folders) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET uc=excluded.uc', [me, j(db.uc[me]), j(db.folders[me] || [])]); await bump('uc', me); }
  if (b.reports) {
    const known = new Set(db.reports.map(r => r.id));
    for (const r of b.reports) {
      if (!known.has(r.id)) { if (r.reporterId !== me) return reject('گزارش فقط از طرف خودتان'); db.reports.push(r); }
      else { const old = db.reports.find(x => x.id === r.id); if (j(old) !== j(r)) { if (!siteAdmin(me)) return reject('تغییر گزارش فقط توسط مدیر'); Object.assign(old, r); } }
    }
    await saveReports(db);
  }
  if (b.site) {
    if (!siteAdmin(me)) return reject('فقط مدیر سایت');
    const s = { ...db.site };
    for (const k of ['welcome', 'earnCap', 'aiPerMin', 'aiPerDay']) if (k in b.site) s[k] = b.site[k];
    db.site = s; await kvSet('site', s); await bump('site', 'site');
  }
  if (b.delUsers) { /* حذف حساب فقط با مسیر اختصاصی */ }
  // حملات از طرف کلاینت → رد (سرور مالک حملات است)
  if (b.attacks !== undefined) { /* تغییرها فقط با مسیرهای اختصاصی اعمال شده‌اند */ }
  await settleAttacksS(db);
  return R({ ok: true, version: db.version, maps: map, apply });
}
function stripVolatile(u) {
  const o = { ...u };
  delete o.online; delete o.lastSeen;
  return o;
}
function isAdminSelf(u) { return !!u && u.id === ADMIN_ID; }

/* ---------- عمل‌های اختصاصی ---------- */
async function opAttack(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, meU = a.u, db = dbCache;
  const b = await req.json();
  const t = ATTACKS[b.type];
  if (!t) return RE('نوع حمله نامعتبر است', 400);
  const c = chatByIdS(db, b.chatId);
  if (!c || c.type !== 'group') return RE('حمله فقط برای گروه‌ها امکان‌پذیر است');
  if (!c.members.includes(me)) return RE('شما عضو این گروه نیستید');
  if (isMutedS(c, me)) return RE('شما سکوت شده‌اید');
  if (isSystemG(c)) return RE('حمله به این گروه ممکن نیست');
  if (c.noAttack) return RE('حمله به این گروه توسط مدیریت سایت مسدود شده است');
  if (c.attacked && c.attacked.type === 'full') return RE('این گروه قبلاً فتح شده است');
  if (c.shieldUntil > now()) return RE('این گروه تا پایان سپر قابل حمله نیست');
  if (db.attacks.find(x => x.chatId === c.id && x.status === 'running')) return RE('این گروه هم‌اکنون زیر حمله است');
  if (!siteAdmin(me)) {
    if (meU.restrict && meU.restrict.attack > now()) return RE('شما موقتاً از حمله محروم شده‌اید');
    if ((meU.attackBanUntil || 0) > now()) return RE('شما از حمله محروم هستید');
  }
  if (!(meU.wallet && meU.wallet.balance >= t.cost)) return RE('موجودی کافی نیست');
  meU.wallet.balance = Math.round((meU.wallet.balance - t.cost) * 100) / 100;
  meU.wallet.tx.unshift({ id: 't' + rand(8), type: 'attack', amount: -t.cost, note: 'هزینهٔ ' + t.name, date: now() });
  const atk = { id: 'a' + rand(8), chatId: c.id, by: me, type: b.type, started: now(), deadline: now() + t.minutes * MINUTE, words: 0, needed: t.words, status: 'running' };
  db.attacks.push(atk);
  await addMsgS(db, c.id, 'system', `${t.emoji} ${meU.name} «${t.name}» را آغاز کرد — مهلت ${t.minutes} دقیقه`, { svc: true });
  [c.owner].concat(c.admins || []).filter(x => x && x !== me && x !== AI_ID).forEach(x => notifyUserS(db, x, 'attack', `${t.emoji} **حمله به گروه «${stripMdS(c.title)}»**\n${meU.name} حملهٔ «${t.name}» را آغاز کرد. مهلت: ${t.minutes} دقیقه — برای جلوگیری وارد گروه شوید.`));
  await saveUser(db, meU); await saveAttacks(db); await saveChat(db, c);
  return R({ ok: true, version: db.version, user: meU, chat: c, attacks: db.attacks });
}
function isSystemG(c) { return c.id === UN_CHANNEL || c.id === UN_GROUP; }
async function opShield(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, db = dbCache;
  const b = await req.json();
  const c = chatByIdS(db, b.chatId);
  if (!c) return RE('گروه پیدا نشد');
  if (!(c.owner === me || hasPerm(c, me, 'shield') || siteAdmin(me))) return RE('دسترسی سپر را ندارید');
  if (Object.values(db.attacks).length && db.attacks.find(x => x.chatId === c.id && x.status === 'running')) await attackFailS(db, db.attacks.find(x => x.chatId === c.id && x.status === 'running'), 'stopped');
  c.shieldUntil = b.on ? now() + 90 * MINUTE : 0;
  const meU = userByIdS(db, me);
  await addMsgS(db, c.id, 'system', `🛡️ ${meU.name} سپر گروه را ${b.on ? 'برای 90 دقیقه فعال کرد' : 'غیرفعال کرد'}`, { svc: true });
  await saveChat(db, c);
  return R({ ok: true, version: db.version, chat: c, attacks: db.attacks });
}
async function opAttackStop(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, db = dbCache;
  const b = await req.json();
  const atk = db.attacks.find(x => x.id === b.id);
  if (!atk || atk.status !== 'running') return RE('حمله در جریان نیست');
  const c = chatByIdS(db, atk.chatId);
  if (!(c.owner === me || hasPerm(c, me, 'shield') || siteAdmin(me))) return RE('دسترسی جلوگیری را ندارید');
  const attacker = userByIdS(db, atk.by);
  await attackFailS(db, atk, 'stopped');
  c.mutes[atk.by] = now() + 15 * MINUTE;
  const meU = userByIdS(db, me);
  await addMsgS(db, c.id, AI_ID, `🚬 **${meU.name}** عزیز، دستور اجرا شد\nحملهٔ ${ATTACKS[atk.type].emoji} «${ATTACKS[atk.type].name}» کاربر ${attacker ? attacker.name : ''} متوقف شد و 15 دقیقه سکوت شد 🤐`, { svc: false });
  await saveChat(db, c);
  return R({ ok: true, version: db.version, chat: c, attacks: db.attacks });
}
async function opBuy(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, meU = a.u, db = dbCache;
  const b = await req.json();
  if (b.kind === 'slot') {
    const kind = b.target === 'group' ? 'groups' : 'channels';
    const cur = meU.slots[kind] || 2, price = SLOT_PRICES[cur + 1];
    if (!price) return RE('به حداکثر ظرفیت رسیده‌اید');
    if ((meU.wallet.balance || 0) < price) return RE('موجودی کافی نیست');
    meU.wallet.balance = Math.round((meU.wallet.balance - price) * 100) / 100;
    meU.wallet.tx.unshift({ id: 't' + rand(8), type: 'slot', amount: -price, note: 'ظرفیت ' + (cur + 1), date: now() });
    meU.slots[kind] = cur + 1;
    await notifyUserS(db, me, 'wallet', `🛒 **خرید ظرفیت ${b.target === 'group' ? 'گروه' : 'کانال'}**\nظرفیت شما به ${cur + 1} رسید.\n− ${price} تومان`);
  } else if (b.kind === 'emblem') {
    if ((meU.emblems || []).includes(b.target)) return RE('این نماد را دارید');
    if ((meU.wallet.balance || 0) < EMBLEM_PRICE) return RE('موجودی کافی نیست');
    meU.wallet.balance = Math.round((meU.wallet.balance - EMBLEM_PRICE) * 100) / 100;
    meU.wallet.tx.unshift({ id: 't' + rand(8), type: 'emblem', amount: -EMBLEM_PRICE, note: 'خرید نماد', date: now() });
    meU.emblems = (meU.emblems || []).concat([b.target]); meU.emblem = b.target;
    await notifyUserS(db, me, 'wallet', `💠 **نماد خریداری شد** و کنار نام شما نمایش داده می‌شود.\n− ${EMBLEM_PRICE} تومان`);
  } else return RE('نوع خرید نامعتبر است', 400);
  await saveUser(db, meU);
  return R({ ok: true, version: db.version, user: meU });
}
async function opGhost(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  if (!siteAdmin(a.u.id)) return RE('فقط مدیر سایت', 403);
  const b = await req.json();
  const u = userByIdS(dbCache, b.target);
  if (!u || u.isAI) return RE('کاربر پیدا نشد');
  const token = await makeToken(u.id, 'ورود روح مدیر', true);
  return R({ ok: true, token, user: u, version: dbCache.version });
}
async function opPhrase(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  if (!siteAdmin(a.u.id)) return RE('فقط مدیر سایت', 403);
  const b = await req.json();
  if (!b.phrase || String(b.phrase).trim().length < 3) return RE('جمله را درست بنویسید', 400);
  const site = dbCache.site;
  site.adminPhraseHash = await sha256('phrase:' + String(b.phrase).trim());
  await kvSet('site', site);
  return R({ ok: true, version: dbCache.version });
}
async function opPassword(req) {
  const a = await authUser(req); if (!a) return RE('ابتدا وارد شوید', 401);
  const b = await req.json();
  const row = await q1('SELECT auth FROM users WHERE id=?', [a.u.id]);
  const au = p(row.auth);
  const oldHash = await pbkdf2(String(b.old || ''), au.salt);
  if (oldHash !== au.hash) return RE('رمز فعلی اشتباه است', 403);
  if (!/^\d{4,12}$/.test(String(b.nw || ''))) return RE('رمز جدید 4 تا 12 رقم است', 400);
  const salt = rand(12);
  au.salt = salt; au.hash = await pbkdf2(String(b.nw), salt);
  await ex('UPDATE users SET auth=? WHERE id=?', [j(au), a.u.id]);
  await ex('DELETE FROM tokens WHERE uid=? AND ghost=0', [a.u.id]);
  const token = await makeToken(a.u.id, 'پس از تغییر رمز', false);
  return R({ ok: true, token });
}
async function opDeleteAccount(req) {
  const a = await authUser(req); if (!a || a.ghost) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, db = dbCache;
  db.users = db.users.filter(x => x.id !== me);
  await ex('DELETE FROM users WHERE id=?', [me]);
  await ex('DELETE FROM tokens WHERE uid=?', [me]);
  for (const c of db.chats) {
    if (c.members.includes(me)) {
      c.members = c.members.filter(m => m !== me);
      c.admins = (c.admins || []).filter(m => m !== me);
      if (c.owner === me) c.owner = c.admins[0] || c.members[0] || null;
      await saveChat(db, c);
    }
  }
  const keep = new Set(db.chats.map(c => c.id));
  for (const m of db.messages.filter(m => !keep.has(m.chatId))) await delMsgRow(m.id);
  db.messages = db.messages.filter(m => keep.has(m.chatId));
  delete db.uc[me]; delete db.folders[me];
  return R({ ok: true });
}
async function opDevicesKill(req) {
  const a = await authUser(req); if (!a || a.ghost) return RE('ابتدا وارد شوید', 401);
  const me = a.u.id, db = dbCache;
  const b = await req.json();
  const u = userByIdS(db, me);
  u.devices = u.devices || [];
  const cur = u.devices.find(d => d.current);
  if (now() - (cur ? cur.created : 0) < 24 * HOUR) return RE('تا 24 ساعت پس از ورود نمی‌توانید نشست‌های دیگر را پایان دهید');
  u.devices = u.devices.filter(d => d.sid !== b.sid && d.current);
  await saveUser(db, u);
  return R({ ok: true, user: u });
}

/* ---------- روتر ---------- */
async function handle(req, url, e, ctx) {
  env = e;
  if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'GET,POST,OPTIONS' } });
  await ensureSchema();
  const path = url.pathname.replace(/\/$/, '');
  try {
    if (req.method === 'POST' && path === '/api/register') return await register(req);
    if (req.method === 'POST' && path === '/api/login') return await login(req);
    if (req.method === 'POST' && path === '/api/verify-phrase') return await verifyPhrase(req);
    if (req.method === 'POST' && path === '/api/logout') return await logout(req);
    if (path === '/api/state') return await state(req, url);
    if (req.method === 'POST' && path === '/api/sync') return await sync(req);
    if (req.method === 'POST' && path === '/api/attack') return await opAttack(req);
    if (req.method === 'POST' && path === '/api/shield') return await opShield(req);
    if (req.method === 'POST' && path === '/api/attack-stop') return await opAttackStop(req);
    if (req.method === 'POST' && path === '/api/buy') return await opBuy(req);
    if (req.method === 'POST' && path === '/api/ghost') return await opGhost(req);
    if (req.method === 'POST' && path === '/api/admin-phrase') return await opPhrase(req);
    if (req.method === 'POST' && path === '/api/password') return await opPassword(req);
    if (req.method === 'POST' && path === '/api/delete-account') return await opDeleteAccount(req);
    if (req.method === 'POST' && path === '/api/devices/kill') return await opDevicesKill(req);
    if (path === '/api/health') return R({ ok: true, name: 'جهان چهارم', time: now() });
    return RE('مسیر پیدا نشد', 404);
  } catch (e) {
    return R({ error: 'خطای سرور: ' + (e.message || e) }, 500);
  }
}
export default { fetch: (req, e, ctx) => handle(req, new URL(req.url), e, ctx), scheduled: async (e) => { env = e; await ensureSchema(); await loadDB(); await settleAttacksS(dbCache); } };
