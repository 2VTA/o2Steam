/**
 * o2steam Profile Tools - web part
 *
 * Two things on steamcommunity.com, only when you press them:
 *
 *  1. On the artwork upload page: a choice of upload type. It changes the same hidden fields people otherwise change
 *     with console commands (picture size for showcase quality, or the type for guide / workshop showcases).
 *     Steam's own form still does the upload.
 *
 *  2. On YOUR friends list: write one comment and post it on the profiles of the friends you tick. It waits a few
 *     seconds between posts, asks before it starts, can be stopped, and refuses messages with links (that is how
 *     stolen accounts spread scams).
 *
 * Nothing is sent anywhere except to steamcommunity.com itself.
 */

const W = window as any;

const PANEL_ID = 'o2pt-panel';
const DELAY_MS = 6000;
const MAX_LENGTH = 999;
const MAX_FAILS_IN_A_ROW = 3;
const LINK_RE = /(https?:|:\/\/|www\.|\[url|[\p{L}\p{N}-]+\.(com|net|org|ru|su|gg|io|me|xyz|info|co|link|site|online|shop|top|pw|tk|cc|ly|app|dev)(?![\p{L}\p{N}]))/iu;

// ---------------------------------------------------------------- small helpers

function el(tag: string, props: Record<string, any> = {}, ...kids: (Node | string)[]): any {
	const e = document.createElement(tag) as any;
	for (const [key, value] of Object.entries(props)) {
		if (key === 'style') e.setAttribute('style', value);
		else e[key] = value;
	}
	e.append(...kids);
	return e;
}

const BOX = 'background:rgba(0,0,0,.35);border:1px solid rgba(102,192,244,.45);border-radius:4px;padding:12px 14px;margin:0 0 14px;color:#c6d4df;font-size:13px;line-height:19px;text-align:left';
const BUTTON = 'background:rgba(102,192,244,.18);color:#cfe6ff;border:1px solid rgba(102,192,244,.55);border-radius:3px;padding:7px 14px;cursor:pointer;font:inherit;margin:8px 8px 0 0';
const BUTTON_ON = BUTTON + ';background:#1a8fe8;color:#fff';

function button(label: string, onclick: () => void) {
	return el('button', { type: 'button', style: BUTTON, onclick }, label);
}

const title = (text: string) => el('div', { style: 'font-weight:600;color:#fff;margin-bottom:2px' }, 'o2steam - ' + text);

// ---------------------------------------------------------------- 1. artwork upload types

interface UploadMode {
	label: string;
	help: string;
	type?: { app: number; file: number };
}

const MODES: UploadMode[] = [
	{ label: 'Artwork', help: 'A normal artwork upload.' },
	{ label: 'Guide', help: 'Uploads the picture as a guide, for the guide showcase. Visibility is set to public.', type: { app: 767, file: 9 } },
	{ label: 'Workshop', help: 'Uploads the picture as a workshop item, for the workshop showcase. Visibility is set to public.', type: { app: 480, file: 0 } },
];

/** the picture size that makes Steam keep the full quality (long artwork) */
const SHOWCASE_SIZE = [1000, 1];

/** puts back whatever the chosen type changed */
let undo: (() => void)[] = [];

function setValue(input: HTMLInputElement, value: string) {
	const before = input.value;
	input.value = value;
	undo.push(() => (input.value = before));
}

function applyMode(form: HTMLFormElement, mode: UploadMode, quality: boolean) {
	for (const step of undo.splice(0).reverse()) step();

	const field = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
	if (quality) {
		(['image_width', 'image_height'] as const).forEach((name, i) => {
			const input = field(name);
			if (!input) throw new Error(name);
			// Steam's page writes the picture's real size into the field with this id, then shows the preview. Hand the
			// id to an unnamed field (never uploaded): ours keeps its value and the preview still appears. Only
			// removing the id, as the console command does, crashes Steam's script and leaves the preview empty.
			const stand = el('input', { type: 'hidden', value: input.value });
			input.removeAttribute('id');
			stand.id = name;
			form.appendChild(stand);
			input.value = String(SHOWCASE_SIZE[i]);
			undo.push(() => {
				input.value = stand.value; // the real size, if a picture was picked meanwhile
				stand.remove();
				input.id = name;
			});
		});
	}
	if (mode.type) {
		const app = field('consumer_app_id');
		const file = field('file_type');
		if (!app || !file) throw new Error('consumer_app_id / file_type');
		setValue(app, String(mode.type.app));
		setValue(file, String(mode.type.file));
		const pub = form.querySelector<HTMLInputElement>('input[name="visibility"][value="0"]');
		const chosen = form.querySelector<HTMLInputElement>('input[name="visibility"]:checked');
		if (pub) {
			pub.checked = true;
			undo.push(() => {
				pub.checked = false;
				if (chosen) chosen.checked = true;
			});
		}
	}
}

function mountUpload(): boolean {
	const form = document.getElementById('SubmitItemForm') as HTMLFormElement | null;
	if (!form || !form.querySelector('input[name="image_width"]')) return false;
	if (document.getElementById(PANEL_ID)) return true;

	const help = el('div', { style: 'margin-top:8px;opacity:.85' });
	let mode = MODES[0];
	let quality = false;

	const apply = () => {
		try {
			applyMode(form, mode, quality);
			buttons.forEach((b) => b.setAttribute('style', b.textContent === mode.label ? BUTTON_ON : BUTTON));
			box.checked = quality;
			help.textContent = mode.help + (quality ? ' Full picture quality is on.' : '') + (mode.type || quality ? ' Ready - pick your picture and upload as usual.' : '');
		} catch (e: any) {
			help.textContent = `Steam's upload page has changed (${e?.message ?? e} not found), so nothing was changed.`;
		}
	};
	const buttons: HTMLButtonElement[] = MODES.map((m) =>
		button(m.label, () => {
			mode = m;
			if (m.type) quality = false; // guide and workshop change the type only; the size trick stays a separate tick
			apply();
		}),
	);
	const box = el('input', {
		type: 'checkbox',
		style: 'vertical-align:middle;margin:0 6px 0 0',
		onchange: () => {
			quality = box.checked;
			apply();
		},
	});
	const qualityRow = el('label', { style: 'display:block;margin-top:10px;cursor:pointer' }, box, 'Showcase quality (long artwork)');

	form.parentElement!.insertBefore(el('div', { id: PANEL_ID, style: BOX }, title('upload type'), el('div', {}, ...buttons), qualityRow, help), form);
	apply();
	return true;
}

// ---------------------------------------------------------------- 2. comment on selected friends

const send = { running: false, stop: false };

function selectedFriends(): { id: string; name: string }[] {
	const out: { id: string; name: string }[] = [];
	document.querySelectorAll<HTMLElement>('.friend_block_v2').forEach((card) => {
		if (!card.querySelector<HTMLInputElement>('.select_friend_checkbox')?.checked) return;
		const id = card.dataset.steamid ?? '';
		if (!/^7656119\d{10}$/.test(id)) return;
		const name = card.querySelector('.friend_block_content')?.firstChild?.textContent?.trim();
		out.push({ id, name: name || id });
	});
	return out;
}

async function postComment(steamId: string, comment: string): Promise<{ ok: boolean; error?: string }> {
	try {
		const response = await fetch(`/comment/Profile/post/${steamId}/-1/`, {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest' },
			body: new URLSearchParams({ comment, count: '6', sessionid: String(W.g_sessionID) }).toString(),
		});
		const data = await response.json().catch(() => null);
		if (data?.success) return { ok: true };
		return { ok: false, error: String(data?.error ?? `Steam said no (${response.status})`).replace(/<[^>]*>/g, '') };
	} catch (e: any) {
		return { ok: false, error: String(e?.message ?? e) };
	}
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function mountFriends(): boolean {
	const list = document.getElementById('friends_list');
	const manage = document.getElementById('manage_friends');
	// the select boxes and the manage bar only exist on your own list
	if (!list || !manage || typeof W.ToggleManageFriends !== 'function' || !list.querySelector('.select_friend_checkbox')) return false;
	if (document.getElementById(PANEL_ID)) return true;

	const text = el('textarea', {
		placeholder: 'Your comment (no links)',
		maxLength: MAX_LENGTH,
		rows: 3,
		style: 'width:100%;box-sizing:border-box;margin-top:8px;background:rgba(0,0,0,.4);color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:3px;padding:8px;font:inherit;resize:vertical',
	});
	const status = el('div', { style: 'margin-top:8px' });
	const log = el('div', { style: 'margin-top:6px;max-height:140px;overflow:auto;opacity:.85;font-size:12px' });

	let armed = '';
	const go = button('Send', () => void start());
	const stop = button('Stop', () => {
		send.stop = true;
		status.textContent = 'Stopping...';
	});
	stop.style.display = 'none';

	const refresh = () => {
		if (send.running) return;
		const count = selectedFriends().length;
		go.textContent = armed ? `Press again to post on ${count} profile${count === 1 ? '' : 's'}` : `Send to selected (${count})`;
	};
	const disarm = () => {
		armed = '';
		refresh();
	};

	async function start() {
		if (send.running) return;
		const comment = text.value.trim();
		const friends = selectedFriends();
		if (!comment) return void (status.textContent = 'Write the comment first.');
		if (LINK_RE.test(comment)) return void (status.textContent = 'Links are not allowed here - that is how stolen accounts spread scams.');
		if (!friends.length) return void (status.textContent = 'Tick the friends first (press "Select friends").');

		// the first press only asks; the second press with the same friends and text sends
		const key = comment + '|' + friends.map((f) => f.id).join(',');
		if (armed !== key) {
			armed = key;
			status.textContent = `About ${Math.ceil((friends.length * DELAY_MS) / 60000)} min. Keep this page open.`;
			return refresh();
		}

		armed = '';
		send.running = true;
		send.stop = false;
		go.style.display = 'none';
		stop.style.display = '';
		text.disabled = true;
		log.textContent = '';

		let posted = 0;
		let fails = 0;
		let done = 0;
		for (const friend of friends) {
			if (send.stop) break;
			if (done) await sleep(DELAY_MS);
			if (send.stop) break;
			const result = await postComment(friend.id, comment);
			done++;
			if (result.ok) {
				posted++;
				fails = 0;
			} else fails++;
			log.prepend(el('div', {}, `${friend.name}: ${result.ok ? 'posted' : result.error}`));
			status.textContent = `${done} of ${friends.length} - posted ${posted}`;
			if (fails >= MAX_FAILS_IN_A_ROW) break;
		}

		const why = send.stop ? 'Stopped.' : fails >= MAX_FAILS_IN_A_ROW ? 'Stopped: Steam refused several in a row, try again later.' : 'Done.';
		status.textContent = `${why} Posted ${posted} of ${friends.length}.`;
		send.running = false;
		go.style.display = '';
		stop.style.display = 'none';
		text.disabled = false;
		refresh();
	}

	const choose = button('Select friends', () => {
		if (getComputedStyle(manage).display === 'none') W.ToggleManageFriends();
	});

	text.addEventListener('input', disarm);
	list.addEventListener('click', () => setTimeout(disarm, 50));
	manage.addEventListener('click', () => setTimeout(disarm, 50));

	const panel = el('div', { id: PANEL_ID, style: BOX }, title('comment on friends'), text, el('div', {}, choose, go, stop), status, log);
	list.parentElement!.insertBefore(panel, list);
	refresh();
	return true;
}

// ---------------------------------------------------------------- 3. showcase-quality pictures on artwork pages

// A picture uploaded in showcase quality says it is 1000x1, so Steam's image wall draws it 0.2 pixels high (and asks
// for a thumbnail 2 pixels high): the page looks empty, with the captions piled over its menu. When a wall has such
// pictures it becomes a plain grid that shows every picture whole.
const WALL_STYLE_ID = 'o2pt-wall-style';
const WALL_CSS = `
.o2pt-wall{display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;height:auto!important;align-content:start}
.o2pt-wall>:not(.imageWallRow){grid-column:1/-1}
.o2pt-wall .imageWallRow,.o2pt-wall .imageWallRow div:not(a div){display:contents!important}
.o2pt-wall a.profile_media_item{display:block;width:auto!important;height:auto!important;aspect-ratio:1/1;float:none!important;margin:0!important;background:rgba(0,0,0,.35)}
.o2pt-wall .imgWallItem{width:100%!important;height:100%!important;margin:0!important;background-size:contain!important;background-position:center!important;background-repeat:no-repeat!important}
`;

const squashed = (link: HTMLElement) => Number(link.dataset.desiredAspect) >= 20;

function mountWall(): boolean {
	const links = Array.from(document.querySelectorAll<HTMLElement>('a.profile_media_item[data-desired-aspect]'));
	if (!links.some(squashed)) return false;
	if (!document.getElementById(WALL_STYLE_ID)) document.head.appendChild(el('style', { id: WALL_STYLE_ID, textContent: WALL_CSS }));
	document.querySelectorAll<HTMLElement>('.imageWallRow').forEach((row) => {
		const parent = row.parentElement!;
		if (!parent.closest('.imageWallRow') && !parent.classList.contains('o2pt-wall')) parent.classList.add('o2pt-wall');
	});
	for (const link of links.filter(squashed)) {
		const tile = link.querySelector<HTMLElement>('.imgWallItem');
		const value = tile?.style.backgroundImage ?? '';
		const url = value.slice(value.indexOf('(') + 1, value.lastIndexOf(')')).replace(/^["']|["']$/g, '');
		// the squashed thumbnail is the one with a height limit; ask for the picture in its real shape instead
		if (tile && url.startsWith('http') && url.includes('imh=')) tile.style.backgroundImage = `url("${url.split('?')[0]}?imw=512&ima=fit")`;
	}
	return true;
}

// ---------------------------------------------------------------- start

export default async function WebkitMain() {
	if (location.hostname !== 'steamcommunity.com') return;
	const mount = /^\/sharedfiles\/edititem\/767\/3\/?$/.test(location.pathname)
		? mountUpload
		: /^\/(id|profiles)\/[^/]+\/friends\/?$/.test(location.pathname)
			? mountFriends
			: /^\/(id|profiles)\/[^/]+\/images\/?$/.test(location.pathname)
				? mountWall
				: null;
	if (!mount) return;

	let timer: any = 0;
	const run = () => {
		try {
			mount();
		} catch {}
	};
	const start = () => {
		if (!document.body) return void setTimeout(start, 200);
		new MutationObserver(() => {
			clearTimeout(timer);
			timer = setTimeout(run, 200);
		}).observe(document.body, { childList: true, subtree: true, attributes: mount === mountWall, attributeFilter: mount === mountWall ? ['style'] : undefined });
		run();
	};
	start();
}
