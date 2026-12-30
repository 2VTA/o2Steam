/**
 * o2steam Profile Looks
 *
 * A profile in the o2steam registry is drawn in its owner's look for everyone who has o2steam: their own
 * background, and optionally the whole page as a terminal. The pictures live in the o2Steam repo.
 */

import { CLASSIC_CSS } from './classic';
import { OLDSTEAM_CSS } from './oldsteam';

export interface Look {
	style: 'terminal' | 'picture' | 'classic' | 'oldsteam';
	/** Borders, buttons and labels. */
	color: string;
	/** The name, numbers, links and headings; the title bar fades into it. */
	color2: string;
	background: string;
	/** Picture of the little hover card (mini profile); the background when empty. */
	mini: string;
	/** Which part of the background shows (0-100 across and down) and its zoom (20-300): 100 fills the screen,
	 *  less makes the picture smaller than the screen, so a small or tall picture is not stretched and blurred. */
	bgX: number;
	bgY: number;
	bgZoom: number;
	/** Below 100: repeat the picture to fill the rest of the screen (else it stays black there). */
	bgTile: boolean;
	/** The same for the picture of the mini profile. */
	miniX: number;
	miniY: number;
	miniZoom: number;
	title: string;
	motd: string;
}

export const LOOKS_URL = 'https://raw.githubusercontent.com/2VTA/o2Steam/main/registry/profiles.json';
const OWN = 'https://raw.githubusercontent.com/2VTA/o2Steam/';

const text = (value: unknown) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, ' ').slice(0, 90) : '');

const hex = (value: unknown, other: string) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : other);

const num = (value: unknown, min: number, max: number, other: number) =>
	typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : other;

export function cleanLooks(json: any): Record<string, Look> {
	const out: Record<string, Look> = {};
	for (const [id, raw] of Object.entries<any>(json?.profiles ?? {})) {
		if (!/^\d{17}$/.test(id) || !raw) continue;
		const picture = (url: unknown) => (typeof url === 'string' && url.startsWith(OWN) && /^[A-Za-z0-9:/._?=-]+$/.test(url) ? url : '');
		out[id] = {
			style: raw.style === 'picture' || raw.style === 'classic' || raw.style === 'oldsteam' ? raw.style : 'terminal',
			color: hex(raw.color, '#33ff66'),
			color2: hex(raw.color2, hex(raw.color, '#33ff66')),
			background: picture(raw.background),
			mini: picture(raw.mini),
			bgX: num(raw.bgX, 0, 100, 50),
			bgY: num(raw.bgY, 0, 100, 50),
			bgZoom: num(raw.bgZoom, 20, 300, 100),
			bgTile: raw.bgTile !== false,
			miniX: num(raw.miniX, 0, 100, 50),
			miniY: num(raw.miniY, 0, 100, 50),
			miniZoom: num(raw.miniZoom, 100, 300, 100),
			title: text(raw.title),
			motd: text(raw.motd),
		};
	}
	return out;
}

/** `ratio` is the background's width / height, needed only to make it smaller than the screen. */
export function lookCss(look: Look, ratio = 0): string {
	const c = look.color;
	const d = look.color2;
	let css = '';
	if (look.background) {
		const at = `${look.bgX}% ${look.bgY}%`;
		const small = look.bgZoom < 100 && ratio > 0;
		// "cover" is the larger of the screen's width and the width it takes to fill the screen's height
		const size = small ? `calc(max(100vw, ${(100 * ratio).toFixed(3)}vh) * ${look.bgZoom / 100}) auto` : 'cover';
		const layers = `url("${look.background}") ${at} / ${size} ${small && look.bgTile ? 'repeat' : 'no-repeat'}`;
		// zoomed in, the picture is its own layer behind the page, so that it can be scaled around the chosen spot
		css +=
			look.bgZoom > 100
				? `
html.o2look { background: #000 !important; }
html.o2look::before { content: '' !important; display: block !important; position: fixed !important; inset: 0 !important; width: auto !important;
	height: auto !important; z-index: -1 !important; opacity: 1 !important; pointer-events: none !important; animation: none !important;
	background: ${layers} !important; transform: scale(${look.bgZoom / 100}) !important; transform-origin: ${at} !important; }
`
				: `
html.o2look { background: ${layers} fixed #000 !important; }
`;
		css += `
html.o2look body, html.o2look .responsive_page_frame, html.o2look .responsive_page_content,
html.o2look .responsive_page_template_content, html.o2look .responsive_page_content_overlay, html.o2look .profile_page, html.o2look .no_header { background: transparent !important; }
html.o2look .profile_background_holder_content, html.o2look .profile_animated_background { display: none !important; }
/* nothing is drawn over the picture: no scanlines, neither ours nor the viewer's theme's */
html.o2look-pic::after, html.o2look-pic body::before { display: none !important; }
`;
	}
	if (look.style === 'classic') return css + CLASSIC_CSS;
	if (look.style === 'oldsteam') return css + OLDSTEAM_CSS;
	if (look.style !== 'terminal') return css;

	// the panels of a profile page; everything inside them is see-through
	const panel = (list: string) => list.split(',').map((s) => `html.o2term ${s.trim()}`).join(', ');
	css += `
html.o2term:not(.o2look-pic), html.o2term:not(.o2look-pic) body { background-color: #000 !important; }
html.o2term .profile_page, html.o2term .profile_page *:not([class*="icon"]):not([class*="Icon"]) {
	font-family: "Cascadia Mono", Consolas, "Courier New", monospace !important; text-shadow: none !important; }
html.o2term:not(.o2look-pic)::after { content: ''; position: fixed; inset: 0; z-index: 2147483000; pointer-events: none;
	background: repeating-linear-gradient(0deg, rgba(0,0,0,.20) 0 1px, transparent 1px 3px); }

${panel('.profile_header_bg, .profile_header_bg_texture, .profile_header, .profile_content, .profile_content_inner, .showcase_content_bg, .showcase_stats_row, .showcase_content_bg .stat, .recent_game, .recent_game_content, .game_info_achievements, .profile_customization_block, .commentthread_comment, .commentthread_entry, .commentthread_header, .profile_comment_area, .profile_count_link_preview_ctn, .profile_in_game')} {
	background: transparent !important; box-shadow: none !important; }
${panel('.profile_header_content, .profile_customization, .profile_rightcol, .profile_comment_area')} {
	background: rgba(2, 10, 4, .84) !important; border: 1px solid ${c} !important; border-radius: 0 !important;
	box-shadow: 0 0 18px ${d}55 !important; }
${panel('.profile_header_content')} { position: relative; padding: 46px 16px 16px !important; }
${panel('.profile_rightcol')} { padding: 12px !important; }
${panel('.profile_comment_area')} { padding: 8px 12px !important; }
html.o2term .profile_header_content::before { content: attr(data-o2title); position: absolute; top: 0; left: 0; right: 0;
	padding: 6px 12px; font-size: 13px; color: #000; background: linear-gradient(90deg, ${c}, ${d}); white-space: pre; overflow: hidden; }
html.o2term .profile_header_content[data-o2motd]::after { content: attr(data-o2motd); display: block; clear: both;
	padding-top: 12px; color: ${c}; font-size: 13px; }

${panel('.actual_persona_name, .persona_name, .profile_customization_header, .profile_count_link .count_link_label, .profile_count_link .profile_count_link_total, .profile_in_game_header, .profile_in_game_name, .profile_recentgame_header, .profile_ban_status, .profile_summary, .header_real_name, .persona_level, .friendPlayerLevelNum, a, .ellipsis, .whiteLink')} {
	color: ${c} !important; }
${panel('.actual_persona_name, .persona_name, .profile_customization_header, .profile_count_link .profile_count_link_total, .profile_in_game_header, .profile_in_game_name, .persona_level, .friendPlayerLevelNum, .profile_header_content a')} {
	color: ${d} !important; }
html.o2term .actual_persona_name::before { content: '> '; }
html.o2term .actual_persona_name::after { content: '\\2588'; margin-left: 4px; animation: o2blink 1s steps(1) infinite; }
@keyframes o2blink { 50% { opacity: 0; } }
html.o2term .profile_customization_header { background: transparent !important; border-bottom: 1px dashed ${d}88 !important; border-radius: 0 !important; }
html.o2term .profile_customization_header::before { content: '$ '; opacity: .7; }
html.o2term .profile_count_link .count_link_label::before { content: './'; opacity: .6; }
html.o2term .friendPlayerLevel { border-color: ${d} !important; }

html.o2term .profile_page img:not(.emoticon), html.o2term .playerAvatar, html.o2term .playerAvatarAutoSizeInner,
html.o2term .friendPlayerLevel, html.o2term .favorite_badge, html.o2term .btn_profile_action { border-radius: 0 !important; }
html.o2term .profile_header .playerAvatarAutoSizeInner { border: 2px solid ${c}; background: #000 !important; }
html.o2term .profile_header .profile_avatar_frame { display: none !important; }
html.o2term .profile_header .playerAvatar { background: #000 !important; }
html.o2term .friendPlayerLevel { background: #000 !important; border: 1px solid ${c} !important; }
html.o2term .favorite_badge { background: transparent !important; border: 1px dashed ${c}88; }
html.o2term .btn_profile_action, html.o2term .profile_header_actions .btn_medium, html.o2term .commentthread_entry_submitlink button {
	background: #000 !important; border: 1px solid ${c} !important; box-shadow: none !important; }
html.o2term .btn_profile_action span, html.o2term .profile_header_actions .btn_medium span { background: transparent !important; color: ${c} !important; }
html.o2term .profile_header_actions .btn_medium:hover, html.o2term .btn_profile_action:hover { background: ${c} !important; }
html.o2term .profile_header_actions .btn_medium:hover span, html.o2term .btn_profile_action:hover span { color: #000 !important; }
html.o2term textarea, html.o2term .commentthread_textarea { background: #000 !important; border: 1px solid ${c}88 !important; color: ${c} !important; }
html.o2term ::selection { background: ${c}; color: #000; }
`;
	return css;
}

/**
 * The same look on the mini profile, the card that opens when you point at someone: on web pages it is
 * `.miniprofile_container`, in Steam itself `.miniProfile` (hashed name kept too). The card carries the classes
 * `o2mini o2mini-<steamid>`; `html` and the doubled class make these rules win over the viewer's theme.
 */
export function miniCss(id: string, look: Look): string {
	const c = look.color;
	const d = look.color2;
	const picture = look.mini || look.background;
	const terminal = look.style === 'terminal';
	if (!picture && !terminal) return '';

	const root = `html .o2mini.o2mini-${id}`;
	const both = (list: string) => list.split(',').map((s) => `${root} ${s.trim()}`).join(', ');
	const card = `${root}.miniprofile_container, ${root}:not(.miniprofile_container) > div`;
	const at = `${look.miniX}% ${look.miniY}%`;
	const layers = picture ? `linear-gradient(rgba(0,0,0,.10), rgba(0,0,0,.55)), url("${picture}") ${at} / cover no-repeat` : '';
	const zoomed = !!picture && look.miniZoom > 100;
	const behind = !picture ? '#02080f' : zoomed ? '#000' : `${layers} #000`;

	let css = `
${card} { background: ${behind} !important; position: relative;${terminal ? ` border: 1px solid ${c} !important; box-shadow: 0 0 14px ${d}55 !important;` : ''} }
${zoomed ? `${card} { isolation: isolate; overflow: hidden !important; }
${root}.miniprofile_container::before, ${root}:not(.miniprofile_container) > div::before { content: '' !important; display: block !important;
	position: absolute !important; inset: 0 !important; width: auto !important; height: auto !important; z-index: -1 !important; pointer-events: none !important;
	background: ${layers} !important; transform: scale(${look.miniZoom / 100}) !important; transform-origin: ${at} !important; }` : ''}
${both('.miniprofile_nameplatecontainer, ._84ZaP76AcBk-, .miniProfileBackground, ._5YE4gQ-Aa54-, .miniProfileBackgroundBlur, .muiMo43G1Mg-, .miniProfileVideoBackgroundContainer')} { display: none !important; }
${both('*')} { text-shadow: 0 1px 3px #000, 0 0 2px #000 !important; }
${both('.miniprofile_playersection, .miniprofile_detailssection, .miniprofile_gamesection, .W9WrG6H-58k-, .miniProfileHeader, .UGtn0gSxtMk-, .miniProfileBottom, .IdfuZLuribQ-, .miniProfileGameContainer')} {
	background: transparent !important; backdrop-filter: none !important; }
`;
	if (!terminal) return css;

	css += `
${both('*:not([class*="icon"]):not([class*="Icon"])')} { font-family: "Cascadia Mono", Consolas, "Courier New", monospace !important; }
${both('.persona, .description .name, .yjHG9mbKfm4-, .W9WrG6H-58k- *')} { color: ${d} !important; }
${both('[class*="friend_status"], .game_state, .game_name, .Ggu8D-7EzqA-, .hTquQzAOTec- *')} { color: ${c} !important; }
${both('.description .xp')} { color: ${d} !important; }
${both('.friendPlayerLevel')} { background: #000 !important; border: 1px solid ${c} !important; border-radius: 0 !important; color: ${d} !important; }
${both('.friendPlayerLevelNum')} { color: ${d} !important; }
${both('.playersection_avatar img')} { border: 2px solid ${c}; border-radius: 0 !important; }
${both('.playersection_avatar_frame')} { display: none !important; }
`;
	return css;
}

// width / height of the backgrounds already measured
const ratios: Record<string, number> = {};
let drawn: Look | null = null;

/** Draws `look` on the profile page that is open. Safe to call again. */
export function applyLook(look: Look) {
	const root = document.documentElement;
	let style = document.getElementById('o2look-style');
	if (!style) {
		style = document.createElement('style');
		style.id = 'o2look-style';
		(document.head || root).appendChild(style);
	}
	drawn = look;
	const url = look.background;
	style.textContent = lookCss(look, ratios[url] || 0);
	if (url && look.bgZoom < 100 && !ratios[url]) {
		const image = new Image();
		image.onload = () => {
			if (!image.naturalHeight) return;
			ratios[url] = image.naturalWidth / image.naturalHeight;
			if (drawn === look) style!.textContent = lookCss(look, ratios[url]);
		};
		image.src = url;
	}
	root.classList.add('o2look');
	root.classList.toggle('o2term', look.style === 'terminal');
	root.classList.toggle('o2classic', look.style === 'classic' || look.style === 'oldsteam'); // oldsteam = the classic layout, painted green
	root.classList.toggle('o2oldsteam', look.style === 'oldsteam');
	root.classList.toggle('o2look-pic', !!look.background);

	const header = document.querySelector<HTMLElement>('.profile_header_content');
	if (header && look.style === 'terminal') {
		const name = document.querySelector('.actual_persona_name')?.textContent?.trim() || 'user';
		header.dataset.o2title = `● ● ●   ${look.title || `${name}@o2steam: ~/profile`}`;
		if (look.motd) header.dataset.o2motd = `$ echo "${look.motd}"`;
	}
}
