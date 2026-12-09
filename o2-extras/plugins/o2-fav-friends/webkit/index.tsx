/**
 * o2steam Favourite Friends - web part
 *
 * On YOUR OWN profile, under the Friends box, adds a second box with the friends you pick. It looks like Steam's
 * own Friends box (same markup, so Steam's styles draw it: avatar, name, status, level badge). The box has a name
 * you can change (my fav friend, brothers...). "Edit" opens a small editor: type a friend's name and the matching
 * friends appear as small rectangles (picture on the left, name on the right); click one to add it.
 *
 * Everything stays on this computer: the list is kept in this browser's storage and drawn on your own screen, so
 * other people do not see it. Names, pictures and levels are read from Steam's own pages (your friends list and
 * the mini profile), nothing is sent anywhere.
 */

const W = window as any;

const BLOCK_ID = 'o2ff-block';
const STYLE_ID = 'o2ff-style';
const STORAGE = 'o2steam-fav-friends.v1:';
const DEFAULT_TITLE = 'my fav friend';
const MAX_FRIENDS = 12;
const MAX_TITLE = 40;
const MAX_SUGGESTIONS = 6;

interface Fav {
	steamid: string;
	account: string;
	name: string;
	avatar: string;
	state: string; // online | offline | in-game
	status: string; // the small line under the name
	level: number;
	levelClass: string; // lvl_100 lvl_plus_80
}

interface Saved {
	title: string;
	favs: Fav[];
}

type Friend = Omit<Fav, 'level' | 'levelClass'>;

// ---------------------------------------------------------------- small helpers

function el(tag: string, props: Record<string, any> = {}, ...kids: (Node | string | null)[]): any {
	const e = document.createElement(tag) as any;
	for (const [key, value] of Object.entries(props)) {
		if (key === 'style') e.setAttribute('style', value);
		else if (key.startsWith('data-') || key === 'href' || key === 'src' || key === 'dir' || key === 'placeholder') e.setAttribute(key, value);
		else e[key] = value;
	}
	for (const kid of kids) if (kid !== null) e.append(kid);
	return e;
}

const own = () => String(W.g_steamID ?? '');

function load(): Saved {
	try {
		const data = JSON.parse(localStorage.getItem(STORAGE + own()) ?? '');
		if (data && Array.isArray(data.favs)) return { title: String(data.title ?? '') || DEFAULT_TITLE, favs: data.favs };
	} catch {}
	return { title: DEFAULT_TITLE, favs: [] };
}

function save(saved: Saved) {
	try {
		localStorage.setItem(STORAGE + own(), JSON.stringify(saved));
	} catch {}
}

/** Steam's level badge class: 181 is "lvl_100 lvl_plus_80", 45 is "lvl_40" */
function levelClass(level: number): string {
	if (level >= 100) {
		const plus = Math.floor((level % 100) / 10) * 10;
		return `lvl_${Math.floor(level / 100) * 100}${plus ? ` lvl_plus_${plus}` : ''}`;
	}
	return `lvl_${Math.floor(level / 10) * 10}`;
}

// ---------------------------------------------------------------- reading Steam's own pages

async function loadFriends(): Promise<Friend[] | null> {
	try {
		const response = await fetch('/my/friends/', { credentials: 'same-origin' });
		if (!response.ok) return null;
		const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
		const out: Friend[] = [];
		doc.querySelectorAll<HTMLElement>('.friend_block_v2[data-steamid]').forEach((block) => {
			const steamid = block.dataset.steamid ?? '';
			const account = block.dataset.miniprofile ?? '';
			if (!/^7656119\d{10}$/.test(steamid) || !account) return;
			const content = block.querySelector('.friend_block_content');
			const name = (content?.firstChild?.textContent ?? '').trim();
			const status = (block.querySelector('.friend_small_text')?.textContent ?? '').replace(/\s+/g, ' ').trim();
			const avatar = block.querySelector('img')?.getAttribute('src') ?? '';
			const state = block.classList.contains('in-game') ? 'in-game' : block.classList.contains('online') ? 'online' : 'offline';
			out.push({ steamid, account, name: name || steamid, avatar, state, status });
		});
		return out.length ? out : null;
	} catch {
		return null;
	}
}

async function loadLevel(account: string): Promise<{ level: number; levelClass: string } | null> {
	try {
		const response = await fetch(`/miniprofile/${account}/json/`, { credentials: 'same-origin' });
		if (!response.ok) return null;
		const data = await response.json();
		const level = Number(data?.level);
		if (!Number.isFinite(level)) return null;
		const given = String(data?.level_class ?? '').match(/lvl_\d+(?: lvl_plus_\d+)?/)?.[0];
		return { level, levelClass: given ?? levelClass(level) };
	} catch {
		return null;
	}
}

// ---------------------------------------------------------------- the box

const CSS = `
#${BLOCK_ID} .o2ff-edit{float:right;margin-left:8px;cursor:pointer;opacity:.75;font-size:12px;color:#8f98a0;background:none;border:0;padding:0}
#${BLOCK_ID} .o2ff-edit:hover{opacity:1;color:#fff}
#${BLOCK_ID} .o2ff-empty{padding:10px 0;opacity:.7;font-size:12px}
#${BLOCK_ID} .friendBlock{position:relative}
#${BLOCK_ID} .o2ff-x{position:absolute;right:4px;top:50%;transform:translateY(-50%);z-index:3;width:20px;height:20px;line-height:18px;text-align:center;border:0;border-radius:3px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer;font-size:13px;padding:0}
#${BLOCK_ID} .o2ff-x:hover{background:#c33}
#${BLOCK_ID} .o2ff-editor{margin-top:8px;padding:8px;background:rgba(0,0,0,.3);border:1px solid rgba(102,192,244,.35);border-radius:3px;color:#c6d4df;font-size:12px}
#${BLOCK_ID} .o2ff-editor label{display:block;margin:6px 0 3px;opacity:.8}
#${BLOCK_ID} .o2ff-editor input{width:100%;box-sizing:border-box;background:rgba(0,0,0,.45);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:3px;padding:6px 8px;font:inherit}
#${BLOCK_ID} .o2ff-sug{display:flex;align-items:center;gap:8px;margin-top:4px;padding:4px 6px;background:rgba(0,0,0,.4);border:1px solid rgba(255,255,255,.12);border-radius:3px;cursor:pointer}
#${BLOCK_ID} .o2ff-sug:hover{background:rgba(102,192,244,.25);border-color:rgba(102,192,244,.6)}
#${BLOCK_ID} .o2ff-sug img{width:32px;height:32px;flex:none;border-radius:2px}
#${BLOCK_ID} .o2ff-sug span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${BLOCK_ID} .o2ff-note{margin-top:6px;opacity:.7}
#${BLOCK_ID} .o2ff-done{margin-top:8px;padding:5px 14px;background:rgba(102,192,244,.25);color:#cfe6ff;border:1px solid rgba(102,192,244,.55);border-radius:3px;cursor:pointer;font:inherit}
`;

function mountBox(): boolean {
	if (!/^\/(id|profiles)\/[^/]+\/?$/.test(location.pathname)) return true; // not a profile page: nothing to do, stop watching
	if (!own() || String(W.g_rgProfileData?.steamid ?? '') !== own()) return true; // someone else's profile: never shown
	if (document.getElementById(BLOCK_ID)) return true;
	const after = document.querySelector('.profile_friend_links') ?? document.querySelector('.profile_group_links');
	if (!after) return false;

	if (!document.getElementById(STYLE_ID)) document.head.appendChild(el('style', { id: STYLE_ID, textContent: CSS }));

	const saved = load();
	let friends: Friend[] | null = null;
	let editing = false;
	let query = '';

	const labelText = el('span', { className: 'count_link_label' });
	const total = el('span', { className: 'profile_count_link_total' });
	const headerLink = el('a', { href: '#', onclick: (event: Event) => { event.preventDefault(); toggleEditor(); } }, labelText, ' ', total);
	const editButton = el('button', { type: 'button', className: 'o2ff-edit', onclick: () => toggleEditor() }, 'Edit');
	const header = el('div', { className: 'profile_count_link ellipsis' }, editButton, headerLink);
	const list = el('div', { className: 'profile_topfriends profile_count_link_preview' });
	const editor = el('div', { className: 'o2ff-editor', style: 'display:none' });
	const box = el('div', { id: BLOCK_ID, className: 'profile_friend_links profile_count_link_preview_ctn responsive_groupfriends_element' }, header, list, editor);
	after.insertAdjacentElement('afterend', box);

	const persist = () => save(saved);

	function row(fav: Fav) {
		const block = el(
			'div',
			{ className: `friendBlock persona ${fav.state}`, 'data-miniprofile': fav.account },
			el('a', { className: 'friendBlockLinkOverlay', href: `https://steamcommunity.com/profiles/${fav.steamid}` }),
			el('div', { className: `friendPlayerLevel ${fav.levelClass || 'lvl_0'}` }, el('span', { className: 'friendPlayerLevelNum' }, String(fav.level || 0))),
			el('div', { className: `playerAvatar ${fav.state}` }, el('img', { src: fav.avatar })),
			el('div', { className: 'friendBlockContent', dir: 'auto' }, fav.name, el('br'), el('span', { className: 'friendSmallText' }, fav.status)),
		);
		if (editing) {
			block.append(
				el('button', {
					type: 'button',
					className: 'o2ff-x',
					title: 'Remove',
					onclick: (event: Event) => {
						event.stopPropagation();
						saved.favs = saved.favs.filter((f) => f.steamid !== fav.steamid);
						persist();
						draw();
					},
				}, '✕'),
			);
		}
		return block;
	}

	function draw() {
		labelText.textContent = saved.title;
		total.textContent = String(saved.favs.length);
		list.textContent = '';
		if (saved.favs.length) saved.favs.forEach((fav) => list.append(row(fav)));
		else list.append(el('div', { className: 'o2ff-empty' }, 'Nobody yet. Press Edit and add your favourite friends.'));
		editButton.textContent = editing ? 'Close' : 'Edit';
		if (editing) drawEditor();
		else editor.style.display = 'none';
	}

	function drawSuggestions(into: HTMLElement) {
		into.textContent = '';
		const q = query.trim().toLowerCase();
		if (!q) return;
		if (!friends) return void into.append(el('div', { className: 'o2ff-note' }, 'Loading your friends...'));
		const taken = new Set(saved.favs.map((f) => f.steamid));
		const found = friends.filter((f) => !taken.has(f.steamid) && f.name.toLowerCase().includes(q)).slice(0, MAX_SUGGESTIONS);
		if (!found.length) return void into.append(el('div', { className: 'o2ff-note' }, 'No friend with that name.'));
		for (const friend of found) {
			into.append(
				el('div', { className: 'o2ff-sug', onclick: () => add(friend) }, el('img', { src: friend.avatar }), el('span', { dir: 'auto' }, friend.name)),
			);
		}
	}

	function drawEditor() {
		editor.style.display = '';
		editor.textContent = '';
		const title = el('input', {
			type: 'text',
			maxLength: MAX_TITLE,
			value: saved.title,
			oninput: () => {
				saved.title = title.value.trim().slice(0, MAX_TITLE) || DEFAULT_TITLE;
				labelText.textContent = saved.title;
				persist();
			},
		});
		const suggestions = el('div', {});
		const search = el('input', {
			type: 'text',
			placeholder: 'Type a friend\'s name',
			value: query,
			oninput: () => {
				query = search.value;
				drawSuggestions(suggestions);
			},
		});
		editor.append(
			el('label', {}, 'Box name'),
			title,
			el('label', {}, `Add a friend (${saved.favs.length} of ${MAX_FRIENDS})`),
			search,
			suggestions,
			el('div', { className: 'o2ff-note' }, 'Only you see this box, on this computer.'),
			el('button', { type: 'button', className: 'o2ff-done', onclick: () => toggleEditor() }, 'Done'),
		);
		drawSuggestions(suggestions);
	}

	async function add(friend: Friend) {
		if (saved.favs.length >= MAX_FRIENDS) return;
		if (saved.favs.some((f) => f.steamid === friend.steamid)) return;
		const level = await loadLevel(friend.account);
		saved.favs.push({ ...friend, level: level?.level ?? 0, levelClass: level?.levelClass ?? 'lvl_0' });
		query = '';
		persist();
		draw();
		(editor.querySelector('input:nth-of-type(2)') as HTMLInputElement | null)?.focus();
	}

	function toggleEditor() {
		editing = !editing;
		query = '';
		draw();
		if (editing) (editor.querySelector('input:nth-of-type(2)') as HTMLInputElement | null)?.focus();
	}

	// show what is saved at once, then bring names, pictures, status and levels up to date
	draw();
	void (async () => {
		friends = await loadFriends();
		if (friends) {
			const byId = new Map(friends.map((f) => [f.steamid, f]));
			for (const fav of saved.favs) {
				const now = byId.get(fav.steamid);
				if (now) Object.assign(fav, now);
			}
		}
		await Promise.all(
			saved.favs.map(async (fav) => {
				const level = await loadLevel(fav.account);
				if (level) Object.assign(fav, level);
			}),
		);
		persist();
		draw();
	})();
	return true;
}

// ---------------------------------------------------------------- start

export default async function WebkitMain() {
	if (location.hostname !== 'steamcommunity.com') return;
	if (!/^\/(id|profiles)\/[^/]+\/?$/.test(location.pathname)) return;

	let tries = 0;
	const run = () => {
		tries++;
		try {
			if (mountBox()) return;
		} catch {}
		if (tries < 40) setTimeout(run, 500);
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
	else run();
}
