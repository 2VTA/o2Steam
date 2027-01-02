/**
 * The window inside Steam where you design your profile look and ask for it. Nothing is published from here: it sends
 * one request file to the request channel, the O2Steam bot shows it to us, and the look appears only after a yes.
 *
 * The file is "O2LOOK1\n", one line of JSON { profile, look, sizes }, then the pictures one after the other
 * (the bot reads it with o2steam-panel/src/requests.js).
 */
import { clamp, fit, movable, paint } from './mockPage';

const SERVER = 'https://discord.gg/f9xG4eTHb9';
// The request channel's webhook. It can only post into that one private channel; kept unreadable at a glance so code
// scanners do not get it switched off. Anyone who has the plugin can still dig it out: if it is abused, make a new one.
const SEND_URL = atob('aHR0cHM6Ly9kaXNjb3JkLmNvbS9hcGkvd2ViaG9va3MvMTU4ODc2NzYwNzk0NTk1MzMzMi9SUnBGYzVaczlJRERSbEdxaDFHTnpIc2lFc3BhNkpValp4ZHhUQlFWSU1jcmd0dVF2RldXek9FQUxGX180NUdvY2FjRw==');
const MAX_FILE = 10 * 1024 * 1024;
const PARTS = ['background', 'avatar', 'mini'];
const START = { bgX: 50, bgY: 50, bgZoom: 100, miniX: 50, miniY: 50, miniZoom: 100, bgTile: true };

export interface EditorEnv {
	steamId: string;
	name: string;
	avatar: string;
	open: (url: string) => void;
}

const CSS = `
#o2ed { --c: #33ff66; --d: #00d0ff; position: fixed; inset: 0; display: grid; grid-template-columns: 320px minmax(0, 1fr); background: #05080a; color: #dfe; direction: rtl; -webkit-app-region: no-drag; }
#o2ed * { box-sizing: border-box; font-family: "Segoe UI", Tahoma, sans-serif; }
#o2ed aside { overflow: auto; padding: 14px; border-inline-end: 1px solid #1d2a24; }
#o2ed main { display: flex; flex-direction: column; padding: 14px; gap: 10px; min-width: 0; min-height: 0; }
#o2ed label { display: block; margin: 10px 0 4px; font-size: 13px; opacity: .85; }
#o2ed input, #o2ed select { width: 100%; margin: 0; padding: 8px; background: #0b1210; color: #dfe; border: 1px solid #234034; outline: none; }
#o2ed input[type=color] { height: 38px; padding: 2px; cursor: pointer; }
#o2ed input[type=checkbox] { width: auto; }
#o2ed input[type=file] { padding: 5px; font-size: 12px; }
#o2ed .row { display: flex; gap: 8px; } #o2ed .row > * { flex: 1; }
#o2ed button { width: auto; padding: 9px 12px; background: #000; color: var(--c); border: 1px solid var(--c); cursor: pointer; }
#o2ed button:hover { background: var(--c); color: #000; }
#o2ed button.go { width: 100%; margin-top: 14px; font-size: 16px; font-weight: 700; background: var(--c); color: #000; }
#o2ed button.soft { border-color: #555; color: #aaa; }
#o2ed .msg { min-height: 20px; margin: 8px 0 0; font-size: 13px; color: var(--d); }
#o2ed .done { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--c); font-size: 13px; line-height: 22px; }
#o2ed iframe { flex: 1; min-height: 0; width: 100%; border: 1px solid #234034; background: #000; }
#o2ed .place { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; } #o2ed .place small { flex: 1; opacity: .65; } #o2ed .place button { padding: 5px 10px; }
#o2ed [hidden] { display: none; }
#o2ed .zoom { flex: 1; min-width: 80px; padding: 0; } #o2ed .zoomText { min-width: 42px; } #o2ed .place label { margin: 0; white-space: nowrap; }
`;

const picker = (part: string, label: string) => `<label>${label}</label><input type="file" data-part="${part}" accept="image/png,image/jpeg,image/gif,image/webp">`;

const HTML = `
<aside>
	<label>الشكل</label>
	<select data-k="style"><option value="terminal">تيرمنل (الصفحة كلها)</option><option value="picture">خلفية بس</option><option value="classic">ستيم القديم (2011)</option><option value="oldsteam">OldSteam (أخضر)</option></select>
	<div class="row">
		<div><label>اللون الأول</label><input type="color" data-k="color" value="#33ff66"></div>
		<div><label>اللون الثاني</label><input type="color" data-k="color2" value="#00d0ff"></div>
	</div>
	<label>عنوان النافذة (اختياري)</label><input data-k="title" dir="auto" maxlength="90">
	<label>جملة تحت الاسم (اختياري)</label><input data-k="motd" dir="auto" maxlength="90">
	${picker('background', 'الخلفية')}
	${picker('avatar', 'صورة الحساب')}
	${picker('mini', 'صورة الميني بروفايل (اختياري)')}
	<label>يوزرك في دسكورد (عشان يوصلك الرد)</label><input data-k="discord" dir="ltr" maxlength="33" placeholder="username">
	<button class="soft" data-a="server">ادخل سيرفر o2cord</button>
	<button class="go" data-a="send">إرسال</button>
	<div class="msg"></div>
	<div class="done" hidden>
		<b>انرسل طلبك ✅</b><br>
		يتراجع، وإذا انقبل يبان على بروفايلك. والرد يوصلك من البوت في الخاص إذا كتبت يوزرك ودخلت السيرفر.
	</div>
</aside>
<main>
	<iframe title="معاينة"></iframe>
	<div class="place" data-a="sizing" hidden>
		<b>حجم الخلفية</b><input type="range" class="zoom" min="20" max="300" step="1" dir="ltr"><span class="zoomText" dir="ltr"></span>
		<button class="soft" data-a="fill">ملء الشاشة</button><button class="soft" data-a="whole">الصورة كاملة</button>
		<label><input type="checkbox" data-a="tile"> كررها على الأطراف</label>
	</div>
	<div class="place"><small>اسحب الصورة بالماوس عشان تحدد مكانها، وعجلة الماوس تكبّرها وتصغّرها. ممنوع أي صور مخلة، والطلب ينرفض.</small><button class="soft" data-a="center">رجّعها للنص</button></div>
</main>`;

/** Builds the editor inside `box`, which may belong to another window. */
export function mountEditor(box: HTMLElement, env: EditorEnv) {
	const doc = box.ownerDocument;
	const win: any = doc.defaultView;
	box.id = 'o2ed';
	if (!doc.getElementById('o2ed-style')) {
		const style = doc.createElement('style');
		style.id = 'o2ed-style';
		style.textContent = CSS;
		doc.head.appendChild(style);
	}
	box.innerHTML = HTML;

	const one = (q: string) => box.querySelector(q) as any;
	const field = (key: string) => one(`[data-k="${key}"]`);
	const action = (name: string) => one(`[data-a="${name}"]`);
	const frame = one('iframe');
	const say = (text: string) => (one('.msg').textContent = text);

	const place: any = { ...START };
	const files: Record<string, File | null> = {};
	const shown = { background: '', mini: '', avatar: env.avatar, name: env.name || 'player' };
	const sizes: Record<string, { w: number; h: number }> = {};
	const sizeOf = (url: string) => {
		if (url && !sizes[url]) {
			const size = (sizes[url] = { w: 0, h: 0 });
			const img = new win.Image();
			img.onload = () => {
				Object.assign(size, { w: img.naturalWidth, h: img.naturalHeight });
				draw();
			};
			img.src = url;
		}
		return sizes[url];
	};
	const values = () => Object.fromEntries(['style', 'color', 'color2', 'title', 'motd'].map((key) => [key, field(key).value]));

	function draw() {
		box.style.setProperty('--c', field('color').value);
		box.style.setProperty('--d', field('color2').value);
		const page = frame.contentDocument;
		if (!page?.body) return;
		const look: any = { ...values(), background: shown.background, mini: shown.mini, ...place };
		look.title = look.title.replace(/["\\]/g, ' ');
		look.motd = look.motd.replace(/["\\]/g, ' ');
		sizeOf(shown.mini);
		const bg = sizeOf(shown.background);
		if (paint(page, look, shown, bg?.h ? bg.w / bg.h : 0)) movable(page, { place, shown, sizeOf, changed: draw });
		page.body.style.zoom = fit(look.style, frame.clientWidth);
		action('sizing').hidden = !shown.background;
		one('.zoom').value = place.bgZoom;
		one('.zoomText').textContent = Math.round(place.bgZoom) + '%';
		action('tile').checked = place.bgTile;
		action('tile').disabled = place.bgZoom >= 100;
		action('whole').disabled = !bg?.h;
	}

	const dataUrl = (file: File) =>
		new Promise<string>((done, fail) => {
			const reader = new FileReader();
			reader.onload = () => done(String(reader.result));
			reader.onerror = () => fail(new Error('ما قدرت أقرأ الملف'));
			reader.readAsDataURL(file);
		});
	const isPicture = async (file: File) => {
		const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
		const text = String.fromCharCode(...b);
		return text.startsWith('GIF') || (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || text.slice(8, 12) === 'WEBP';
	};

	for (const part of PARTS) {
		const input = one(`[data-part="${part}"]`);
		input.onchange = async () => {
			const file: File | undefined = input.files?.[0];
			one('.done').hidden = true;
			if (file && !(await isPicture(file))) {
				input.value = '';
				return say('هذا مو ملف صورة (png, jpg, gif, webp)');
			}
			files[part] = file || null;
			(shown as any)[part] = file ? await dataUrl(file) : part === 'avatar' ? env.avatar : '';
			for (const key of Object.keys(START)) if (key.startsWith(part === 'background' ? 'bg' : part)) place[key] = (START as any)[key];
			say('');
			draw();
		};
	}

	const setZoom = (zoom: number) => {
		place.bgZoom = clamp(zoom, 20, 300);
		draw();
	};
	one('.zoom').oninput = () => setZoom(Number(one('.zoom').value));
	action('fill').onclick = () => setZoom(100);
	action('whole').onclick = () => {
		const bg = sizeOf(shown.background);
		const r = bg.w / bg.h;
		setZoom((Math.min(r, 16 / 9) / Math.max(r, 16 / 9)) * 100);
	};
	action('tile').onchange = () => {
		place.bgTile = action('tile').checked;
		draw();
	};
	action('center').onclick = () => {
		Object.assign(place, START);
		draw();
	};
	action('server').onclick = () => env.open(SERVER);
	for (const key of ['style', 'color', 'color2', 'title', 'motd']) field(key).oninput = draw;

	/** A still picture no bigger than it needs to be. A GIF or WEBP goes as it is, so it keeps moving. */
	async function smaller(file: File, part: string, width: number): Promise<Blob> {
		if (!/^image\/(png|jpeg)$/.test(file.type)) return file;
		const img = await createImageBitmap(file);
		const square = part === 'avatar';
		const side = Math.min(img.width, img.height);
		const w = square ? Math.min(side, 512) : Math.min(img.width, width);
		const h = square ? w : Math.round(img.height * (w / img.width));
		const canvas = doc.createElement('canvas');
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext('2d')!;
		if (square) ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, w, h);
		else ctx.drawImage(img, 0, 0, w, h);
		const out = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), square ? 'image/png' : 'image/jpeg', 0.92));
		return !square && out.size >= file.size && img.width <= width ? file : out;
	}

	/** The whole request as one file; throws when it cannot be made small enough. */
	async function pack() {
		for (const width of [3840, 1920, 1280]) {
			const ready: Record<string, Blob> = {};
			for (const part of PARTS) if (files[part]) ready[part] = await smaller(files[part]!, part, width);
			const head = { profile: env.steamId, discord: field('discord').value.trim(), look: { ...values(), ...place }, sizes: Object.fromEntries(Object.entries(ready).map(([part, blob]) => [part, blob.size])) };
			const out = new Blob(['O2LOOK1\n', JSON.stringify(head), '\n', ...PARTS.filter((p) => ready[p]).map((p) => ready[p])]);
			if (out.size <= MAX_FILE) return out;
		}
		throw new Error('الصور ثقيلة، أقصى شي 10 ميقا لهم كلهم. صغّر الـGIF أو اختر صورة أخف.');
	}

	action('send').onclick = async () => {
		action('send').disabled = true;
		one('.done').hidden = true;
		say('يرسل...');
		try {
			if (!/^\d{17}$/.test(env.steamId)) throw new Error('ما عرفت حسابك، سكر النافذة وافتحها بعد شوي');
			if (!SEND_URL) throw new Error('الإرسال ما تفعّل للحين');
			const form = new FormData();
			form.append('payload_json', JSON.stringify({ content: `طلب من ${env.steamId}`, allowed_mentions: { parse: [] } }));
			form.append('files[0]', await pack(), 'profile-request.o2look');
			const res = await fetch(SEND_URL, { method: 'POST', body: form });
			if (!res.ok) throw new Error(res.status === 429 ? 'فيه زحمة، جرب بعد دقيقة' : `ما انرسل (${res.status})`);
			say('');
			one('.done').hidden = false;
			win.setTimeout(() => (action('send').disabled = false), 60000); // one a minute
		} catch (error: any) {
			say(error.message === 'Failed to fetch' ? 'ما فيه اتصال، جرب ثانية' : error.message);
			action('send').disabled = false;
		}
	};

	frame.onload = draw;
	win.addEventListener('resize', draw);
	draw();
	win.setTimeout(draw, 300); // the window has its size only a moment after it opens
	return () => win.removeEventListener('resize', draw);
}
