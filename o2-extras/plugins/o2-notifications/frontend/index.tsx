/**
 * o2steam Notifications
 *
 * A button in Steam's top bar with one list of:
 *   - comments (on your profile and your items, optionally replies in threads you follow)
 *   - trade offers sent to you
 *   - people who are no longer in your friends list
 *
 * Comments and trade offers come from the same notification list Steam's own bell reads (asking for it does not
 * mark anything as read). Steam keeps no record of removals, so the plugin remembers your friends list and
 * compares. The list is kept on this PC, one per account.
 */

// ---------------------------------------------------------------- Steam class names
// Steam's newer UI build renamed its CSS classes. Selectors below still say the old readable name;
// S() turns ".OldName" into ":is(.OldName,.newName)" so it matches on both builds.
const CLASS_ALIASES: Record<string, string[]> = {"NotificationsButton": ["NrXJnE7n0oc-"], "TitleBarControls": ["vhl-71y9Fbg-", "lTKivHuJlDM-"]};
function S(sel: string): string {
	return sel.replace(/\.([A-Z][A-Za-z0-9]*)(?![\w-])/g, (m, n) => {
		const a = CLASS_ALIASES[n];
		return a ? ':is(.' + n + ',' + a.map((c) => '.' + c).join(',') + ')' : m;
	});
}

const W = window as any;
declare const friendStore: any;
declare const g_PopupManager: any;

const STORAGE_KEY = 'o2steam-notifications.v1:';
const MAX_ITEMS = 200;
const POLL_MS = 90 * 1000;
const FRIENDS_MS = 30 * 1000;
const TYPE_COMMENT = 3; // Steam's ESteamNotificationType
const TYPE_TRADE_OFFER = 9;
const BUTTON_ID = 'o2n-button';
const PANEL_ID = 'o2n-panel';
const STYLE_ID = 'o2n-style';

type Kind = 'comment' | 'trade' | 'removed';

interface Item {
	key: string;
	kind: Kind;
	at: number; // ms
	account: number;
	name: string;
	avatar: string;
	text?: string;
	url: string;
	followed?: boolean; // a reply in a thread you follow, not something of yours
}

interface Saved {
	items: Item[];
	friends: Record<string, [string, string]> | null; // account id -> name, avatar
	seenAt: number;
	followed: boolean;
	popup: boolean;
	tradePopup: boolean;
}

const fresh = (): Saved => ({ items: [], friends: null, seenAt: Date.now(), followed: false, popup: true, tradePopup: true });

const state = {
	account: '',
	saved: fresh(),
	filter: 'all' as 'all' | Kind,
	missing: new Set<string>(), // friends that were gone at the last check
	removedByYou: new Set<number>(),
	error: '',
	panel: null as HTMLElement | null, // the open list
	menu: null as any, // Steam's menu window holding it
	closedAt: 0,
};
const docs = new Set<Document>();
const startedAt = Date.now();

// ---------------------------------------------------------------- storage

/** false until Steam knows who is signed in */
function useAccount(): boolean {
	let id = '';
	try {
		id = String(friendStore.currentUserSteamID.ConvertTo64BitString());
	} catch {}
	if (!/^7656119\d{10}$/.test(id)) return false;
	if (id !== state.account) {
		state.account = id;
		state.saved = fresh();
		state.missing.clear();
		try {
			const raw = localStorage.getItem(STORAGE_KEY + id);
			if (raw) state.saved = { ...state.saved, ...JSON.parse(raw) };
		} catch {}
	}
	return true;
}

function persist() {
	try {
		localStorage.setItem(STORAGE_KEY + state.account, JSON.stringify(state.saved));
	} catch {}
}

// ---------------------------------------------------------------- who is who

function person(account: number): { name: string; avatar: string } {
	try {
		const ui = friendStore.m_FriendsUIFriendStore;
		const player = ui.GetPlayer(account);
		const name = String(player.persona?.m_strPlayerName ?? '');
		if (!name) ui.QueueFriendPersonaStateLoad(player);
		return { name, avatar: String(player.persona?.avatar_url_medium ?? '') };
	} catch {
		return { name: '', avatar: '' };
	}
}

const profileUrl = (account: number) => `https://steamcommunity.com/profiles/${BigInt(account) + 76561197960265728n}`;

// ---------------------------------------------------------------- comments and trade offers

let loader: any = null;

/** Steam's own "get my notifications" function, found by its error text so a Steam update can move it around */
function steamLoader(): any {
	if (loader) return loader;
	let require: any;
	W.webpackChunksteamui.push([[Symbol('o2n')], {}, (r: any) => (require = r)]);
	const mark = 'Invalid steamid for GetSteamNotifications';
	for (const id of Object.keys(require.m)) {
		if (!String(require.m[id]).includes(mark)) continue;
		for (const value of Object.values(require(id) as any)) {
			if (typeof value === 'function' && String(value).includes(mark)) return (loader = value);
		}
	}
	throw new Error("Steam's notification list was not found (Steam changed)");
}

function toItem(n: any): Item | null {
	let body: any;
	try {
		body = JSON.parse(n.body_data);
	} catch {
		return null;
	}
	if (n.notification_type === TYPE_TRADE_OFFER) {
		const account = Number(body.sender);
		if (!account) return null;
		return { key: `t:${n.notification_id}`, kind: 'trade', at: n.timestamp * 1000, account, ...person(account), url: 'https://steamcommunity.com/my/tradeoffers/' };
	}
	if (n.notification_type === TYPE_COMMENT) {
		const account = Number(body.account_id);
		if (!account || account === Number(BigInt(state.account) - 76561197960265728n)) return null;
		const time = Number(body.last_post) || n.timestamp;
		const where = String(body.json_data?.title || body.title || '').trim();
		const text = String(body.text ?? '').slice(0, 140);
		// the same link Steam's bell opens
		const url = `https://steamcommunity.com/comment/${Number(body.type)}/bounce/${body.owner_steam_id}/${body.forum_id}/?feature2=${body.topic_id}&tscn=${time - 1}`;
		return { key: `c:${n.notification_id}:${time}`, kind: 'comment', at: time * 1000, account, ...person(account), text: where ? `${where}: ${text}` : text, url, followed: !Number(body.bis_owner) };
	}
	return null;
}

function add(items: Item[]): Item[] {
	const known = new Set(state.saved.items.map((i) => i.key));
	const added = items.filter((i) => !known.has(i.key));
	if (!added.length) return [];
	state.saved.items = [...added, ...state.saved.items].sort((a, b) => b.at - a.at).slice(0, MAX_ITEMS);
	persist();
	return added;
}

async function poll() {
	if (!useAccount()) return;
	try {
		const data = await steamLoader()(friendStore.m_CMInterface.m_ServiceTransport, state.account, 0, undefined, undefined, true, false);
		const added = add((data.notifications ?? []).map(toItem).filter(Boolean) as Item[]);
		// only offers that arrived since Steam was started, not the backlog of the first check
		for (const item of added) if (item.kind === 'trade' && item.at > startedAt && state.saved.tradePopup) popup(item.name || 'Someone', 'sent you a trade offer');
		state.error = '';
	} catch (e: any) {
		state.error = String(e?.message ?? e);
	}
	redraw();
}

// ---------------------------------------------------------------- removed friends

/** remembers who you removed or blocked yourself, so it is not reported as them removing you */
function watchOwnRemovals() {
	const ui = friendStore.m_FriendsUIFriendStore;
	for (const method of ['RemoveFriendBySteamID', 'BlockPlayer']) {
		const original = ui[method];
		if (typeof original !== 'function' || original.o2n) continue;
		const wrapped: any = function (this: any, who: any, ...rest: any[]) {
			try {
				const account = typeof who === 'string' ? Number(BigInt(who) - 76561197960265728n) : Number(who?.GetAccountID?.() ?? who?.accountid ?? who?.persona?.m_steamid?.GetAccountID?.());
				if (account) state.removedByYou.add(account);
			} catch {}
			return original.call(this, who, ...rest);
		};
		wrapped.o2n = true;
		ui[method] = wrapped;
	}
}

function checkFriends() {
	if (!useAccount()) return;
	const ui = friendStore.m_FriendsUIFriendStore;
	if (!ui.friends_list_ready || ui.m_bFriendsListLoadFailed) return;
	const now = new Set<number>(ui.m_setFriendAccountIDs);
	const before = state.saved.friends;
	// a list that suddenly lost half its people is still loading, not a mass unfriending
	if (before && now.size < Object.keys(before).length / 2) return;

	const next: Record<string, [string, string]> = {};
	now.forEach((account) => {
		const p = person(account);
		next[account] = [p.name || before?.[account]?.[0] || '', p.avatar || before?.[account]?.[1] || ''];
	});

	const gone: Item[] = [];
	for (const [id, [name, avatar]] of Object.entries(before ?? {})) {
		const account = Number(id);
		if (now.has(account)) continue;
		if (state.removedByYou.has(account)) continue;
		if (!state.missing.has(id)) {
			state.missing.add(id); // report it only if it is still gone at the next check
			next[id] = [name, avatar];
			continue;
		}
		gone.push({ key: `r:${id}:${Date.now()}`, kind: 'removed', at: Date.now(), account, name, avatar, url: profileUrl(account) });
	}
	for (const id of Array.from(state.missing)) if (now.has(Number(id)) || gone.some((g) => g.account === Number(id))) state.missing.delete(id);

	state.saved.friends = next;
	persist();
	for (const item of add(gone)) if (state.saved.popup) popup(item.name || 'Someone', 'is no longer in your friends');
	redraw();
}

// ---------------------------------------------------------------- the button and the list

function el(doc: Document, tag: string, props: Record<string, any> = {}, ...kids: (Node | string | null)[]): HTMLElement {
	const e = doc.createElement(tag) as any;
	for (const [k, v] of Object.entries(props)) {
		if (k.startsWith('on')) e[k] = v;
		else e.setAttribute(k, v);
	}
	for (const k of kids) if (k !== null) e.append(k);
	return e;
}

const visible = () => state.saved.items.filter((i) => state.saved.followed || !i.followed);
const unseen = () => visible().filter((i) => i.at > state.saved.seenAt).length;

function ago(at: number) {
	const minutes = Math.max(0, Math.round((Date.now() - at) / 60000));
	if (minutes < 60) return `${minutes}m`;
	if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
	return `${Math.round(minutes / (60 * 24))}d`;
}

const WHAT: Record<Kind, string> = { comment: 'commented', trade: 'sent you a trade offer', removed: 'is no longer in your friends' };
const open = (url: string) => W.SteamClient.URL.ExecuteSteamURL(`steam://openurl/${url}`);

function drawList(doc: Document, panel: HTMLElement) {
	// The buttons are built once and then only updated. Steam closes a menu as soon as the focus leaves it, and removing
	// the button that was just pressed does exactly that.
	if (!panel.querySelector('.o2n-list')) {
		const tabs: [typeof state.filter, string][] = [['all', 'All'], ['comment', 'Comments'], ['trade', 'Trade offers'], ['removed', 'Removed']];
		panel.append(
			el(doc, 'div', { class: 'o2n-tabs' }, ...tabs.map(([id, label]) => el(doc, 'button', { 'data-tab': id, onclick: () => { state.filter = id; redraw(); } }, label))),
			el(doc, 'div', { class: 'o2n-list' }),
			el(
				doc,
				'div',
				{ class: 'o2n-foot' },
				el(doc, 'button', { class: 'o2n-followed', onclick: () => { state.saved.followed = !state.saved.followed; persist(); redraw(); } }),
				el(doc, 'button', { onclick: () => { state.saved.items = []; persist(); redraw(); } }, 'Clear'),
				// the avatars plugin's window for asking for a new profile look
				W.__o2look ? el(doc, 'button', { onclick: () => { state.menu?.Hide(); W.__o2look.open(); } }, 'Change my look') : null,
			),
		);
	}
	panel.querySelectorAll<HTMLElement>('.o2n-tabs button').forEach((button) => (button.className = button.dataset.tab === state.filter ? 'o2n-on' : ''));
	panel.querySelector('.o2n-followed')!.textContent = `${state.saved.followed ? '☑' : '☐'} Replies in threads I follow`;

	const rows = visible().filter((i) => state.filter === 'all' || i.kind === state.filter).map((item) => {
		const name = item.name || person(item.account).name || 'Unknown player';
		return el(
			doc,
			'div',
			{ class: `o2n-row o2n-${item.kind}${item.at > state.saved.seenAt ? ' o2n-new' : ''}`, onclick: () => open(item.url) },
			el(doc, 'img', { src: item.avatar || person(item.account).avatar, class: 'o2n-face' }),
			el(doc, 'div', { class: 'o2n-body' }, el(doc, 'div', {}, el(doc, 'b', {}, name), ` ${WHAT[item.kind]}`), item.text ? el(doc, 'div', { class: 'o2n-text', dir: 'auto' }, item.text) : null),
			el(doc, 'div', { class: 'o2n-time' }, ago(item.at)),
		);
	});
	const list = panel.querySelector('.o2n-list')!;
	const scroll = list.scrollTop;
	list.replaceChildren(...(rows.length ? rows : [el(doc, 'div', { class: 'o2n-empty' }, state.error || 'Nothing yet.')]));
	list.scrollTop = scroll;
}

// The list lives in a Steam menu (a window of its own, like the bell's). Drawn inside the main window it would be
// covered by the Store and Community pages.
function Menu() {
	const React = W.SP_REACT;
	const ref = React.useRef(null);
	React.useEffect(() => {
		const box: HTMLElement = ref.current;
		ensureStyle(box.ownerDocument);
		state.panel = box;
		drawList(box.ownerDocument, box);
		checkFriends();
		void poll();
		return () => {
			state.panel = null;
			state.menu = null;
			state.closedAt = Date.now();
			state.saved.seenAt = Date.now();
			persist();
			redraw();
		};
	}, []);
	// the size is set here too: Steam measures the menu before the style sheet is in
	return React.createElement('div', { ref, id: PANEL_ID, style: { width: 380, height: 460 }, onClick: (e: Event) => e.stopPropagation() });
}

function togglePanel(button: HTMLElement) {
	if (state.menu) return void state.menu.Hide();
	if (Date.now() - state.closedAt < 300) return; // this press is what just closed it
	state.menu = W.MILLENNIUM_API.showContextMenu(W.SP_REACT.createElement(Menu), button, { bForcePopup: true });
}

function ensureStyle(doc: Document) {
	if (doc.getElementById(STYLE_ID)) return;
	const style = doc.createElement('style');
	style.id = STYLE_ID;
	// each theme names its colours differently; with none of them the text takes the bell's colour
	const fg = 'var(--o2-fg,var(--vhs-ink,var(--OffWhite,var(--o2n-bell,#dcdedf))))';
	const themed = (other: string) => `var(--o2-bg,var(--vhs-panel,var(--GreenBG,var(--main-background,${other}))))`;
	const font = 'var(--o2-font,var(--vhs-font,sans-serif))';
	const line = `color-mix(in srgb,${fg} 35%,transparent)`;
	const hover = `color-mix(in srgb,${fg} 16%,transparent)`;
	style.textContent = `
#${BUTTON_ID}{-webkit-app-region:no-drag;position:relative;height:24px;min-width:48px;margin-right:8px;border:1px solid ${line};border-radius:2px;background:${themed('rgba(103,112,123,.28)')};color:${fg};font:700 12px ${font};cursor:pointer}
#${BUTTON_ID}:hover{box-shadow:inset 0 0 0 99px ${hover}}
#${BUTTON_ID}>i{position:absolute;top:-4px;right:-4px;min-width:15px;height:15px;border-radius:8px;background:var(--o2-fg,var(--vhs-acc,var(--Maize,#5c7e10)));color:var(--o2-bg,var(--vhs-bg,var(--BorderDark,#fff)));font:700 10px/15px ${font};font-style:normal;padding:0 3px;box-sizing:border-box}
#${PANEL_ID}{width:380px;height:460px;display:flex;flex-direction:column;background:${themed('#23262e')};border:1px solid ${line};color:var(--o2-fg,var(--vhs-ink,var(--OffWhite,#c6d4df)));font-family:${font};font-size:13px;box-sizing:border-box}
#${PANEL_ID} button{background:none;border:0;color:inherit;font:inherit;cursor:pointer;padding:6px 10px;border-radius:2px}
#${PANEL_ID} button:hover{background:${hover}}
.o2n-tabs{display:flex;gap:2px;padding:6px;border-bottom:1px solid rgba(255,255,255,.08)}
.o2n-tabs .o2n-on{background:${hover};box-shadow:inset 0 -2px 0 ${fg}}
.o2n-list{overflow:auto;flex:1;min-height:80px}
.o2n-row{display:flex;gap:10px;padding:9px 12px;cursor:pointer;border-bottom:1px solid rgba(255,255,255,.05);border-left:3px solid transparent}
.o2n-row:hover{background:rgba(255,255,255,.06)}
.o2n-new{border-left-color:var(--o2-fg,var(--vhs-acc,var(--Maize,#1a8fe8)));background:${hover}}
.o2n-face{width:34px;height:34px;border-radius:2px;flex:none;background:#333}
.o2n-body{flex:1;min-width:0;line-height:17px}
.o2n-body b{color:${fg}}
.o2n-removed b{color:#ff7b72}
.o2n-text{opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.o2n-time{opacity:.55;font-size:11px;flex:none}
.o2n-empty{padding:22px;text-align:center;opacity:.65}
.o2n-foot{display:flex;justify-content:space-between;padding:4px 6px;border-top:1px solid rgba(255,255,255,.08);font-size:12px}
`;
	doc.head.appendChild(style);
}

/** adds the button next to Steam's bell and keeps its number right */
function decorate(doc: Document) {
	const bell = doc.querySelector(S('.NotificationsButton'));
	const bar = bell?.closest(S('.TitleBarControls'));
	if (!bar) return;
	ensureStyle(doc);
	let button = doc.getElementById(BUTTON_ID);
	if (!button) {
		button = el(doc, 'button', { id: BUTTON_ID, title: 'o2steam notifications', onclick: (e: Event) => { e.stopPropagation(); togglePanel(e.currentTarget as HTMLElement); } });
		bar.prepend(button);
	}
	const color = bell.ownerDocument.defaultView.getComputedStyle(bell).color;
	if (button.style.getPropertyValue('--o2n-bell') !== color) button.style.setProperty('--o2n-bell', color);
	const count = unseen();
	const label = `o2|${count}`;
	if (button.dataset.label === label) return;
	button.dataset.label = label;
	button.textContent = 'o2';
	if (count) button.append(el(doc, 'i', {}, count > 99 ? '99+' : String(count)));
}

function redraw() {
	docs.forEach(decorate);
	if (state.panel) drawList(state.panel.ownerDocument, state.panel);
}

/** Steam's own kind of toast, which also shows over games and web pages */
function popup(title: string, body: string) {
	try {
		W.MILLENNIUM_API.toaster.toast({ title, body, duration: 10000 });
	} catch {}
}

function attach(win: any) {
	try {
		const doc: Document = (win?.m_popup ?? win?.window ?? win)?.document;
		if (!doc || (doc as any).__o2nAttached) return;
		(doc as any).__o2nAttached = true;
		let timer: any = 0;
		const start = () => {
			if (!doc.body) return void setTimeout(start, 300);
			docs.add(doc);
			new MutationObserver(() => {
				clearTimeout(timer);
				timer = setTimeout(() => decorate(doc), 400);
			}).observe(doc.body, { childList: true, subtree: true });
			decorate(doc);
		};
		start();
	} catch {}
}

// ---------------------------------------------------------------- settings panel

function Panel() {
	const React = W.SP_REACT;
	const { ToggleField, DialogButton } = W.MILLENNIUM_API;
	const [, force] = React.useReducer((x: number) => x + 1, 0);
	const h = React.createElement;
	const toggle = (label: string, key: 'popup' | 'followed' | 'tradePopup') => {
		const flip = () => {
			state.saved[key] = !state.saved[key];
			persist();
			redraw();
			force();
		};
		return ToggleField ? h(ToggleField, { label, checked: state.saved[key], onChange: flip }) : h(DialogButton, { onClick: flip }, `${label}: ${state.saved[key] ? 'on' : 'off'}`);
	};
	return h(
		'div',
		{ style: { fontSize: 13, lineHeight: '19px', padding: '8px 4px' } },
		h('div', { style: { marginBottom: 10 } }, 'Press the "o2" button next to the bell at the top of Steam.'),
		toggle('Popup when someone is no longer your friend', 'popup'),
		toggle('Popup when a trade offer arrives', 'tradePopup'),
		toggle('Show replies in threads I follow', 'followed'),
		h('div', { style: { opacity: 0.75, marginTop: 8 } }, 'Removals are noticed from the day you turn this on. Removing someone from a web page yourself also shows here.'),
	);
}

export default async function PluginMain() {
	const begin = () => {
		if (!useAccount() || !friendStore.m_CMInterface?.m_ServiceTransport) return void setTimeout(begin, 5000);
		watchOwnRemovals();
		checkFriends();
		void poll();
		setInterval(checkFriends, FRIENDS_MS);
		setInterval(() => void poll(), POLL_MS);
	};
	setTimeout(begin, 5000);
	try {
		Array.from(g_PopupManager.GetPopups()).forEach(attach);
		g_PopupManager.AddPopupCreatedCallback(attach);
	} catch {}
	W.__o2n = { state, poll, checkFriends, redraw, persist, togglePanel };

	return {
		title: 'o2steam Notifications',
		icon: W.SP_REACT.createElement('span', null, 'o2'),
		content: W.SP_REACT.createElement(Panel),
	};
}
