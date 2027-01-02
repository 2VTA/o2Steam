// @ts-nocheck
// Made from o2steam-panel/src/mock.js; change that one.
import { lookCss, miniCss } from '../webkit/looks';

// a small copy of the parts of Steam's profile page and mini profile that the look draws on
const STEAM = `
html, body { margin: 0; height: 100%; overflow: hidden; }
body { cursor: grab; user-select: none; background: #1b2838; color: #c6d4df; font: 13px "Segoe UI", Tahoma, sans-serif; display: grid; grid-template-columns: 1fr 300px;
	gap: 14px; padding: 14px; box-sizing: border-box; }
* { box-sizing: border-box; }
.label { direction: rtl; margin: 0 0 6px; font-size: 12px; color: #fff; text-shadow: 0 1px 3px #000; }
.profile_page { display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.profile_header_content, .profile_customization, .profile_rightcol, .miniprofile_container { background: rgba(0,0,0,.5); padding: 14px; }
.profile_header_content { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
.playerAvatarAutoSizeInner img, .playersection_avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
.playerAvatarAutoSizeInner { width: 96px; height: 96px; }
.actual_persona_name { font-size: 24px; color: #fff; }
.header_real_name { margin-top: 4px; }
.persona_level { margin-inline-start: auto; font-size: 20px; color: #fff; display: flex; gap: 8px; align-items: center; }
.friendPlayerLevel { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; border: 2px solid #9b9b9b; border-radius: 50%; font-size: 13px; }
.profile_header_bg, .profile_header, .profile_content { display: block; }
.profile_content_inner { flex: 1; display: grid; grid-template-columns: 1fr 190px; gap: 10px; min-height: 0; }
.profile_leftcol { display: flex; flex-direction: column; gap: 10px; }
.profile_header_centered_col { display: block; }
.profile_header_summary { margin-top: 6px; font-size: 12px; opacity: .85; }
.profile_header_badgeinfo { margin-inline-start: auto; display: flex; flex-direction: column; gap: 8px; min-width: 150px; }
.profile_header_badge { display: flex; gap: 8px; align-items: center; padding: 6px; background: rgba(0,0,0,.3); }
.profile_header_actions { display: block; }
.profile_header_actions a { display: block; color: #c6d4df; text-decoration: none; padding: 2px 0; }
.recent_game_header, .commentthread_header { font-size: 15px; color: #fff; padding-bottom: 6px; }
.showcase_content_bg { padding: 8px; background: rgba(0,0,0,.3); }
html.o2classic body { display: block; overflow: hidden; padding: 0; }
html.o2classic .side { width: 300px; margin: 14px auto; }
html.o2classic .profile_count_link { display: flex !important; justify-content: space-between; }
.profile_customization_header { font-size: 15px; color: #fff; padding-bottom: 6px; }
.profile_count_link { margin-bottom: 10px; display: flex; gap: 8px; align-items: baseline; }
.profile_count_link_total { font-size: 18px; color: #fff; }
.side { display: flex; flex-direction: column; justify-content: flex-start; }
.miniprofile_container { padding: 0; }
.miniprofile_playersection { display: flex; gap: 10px; padding: 14px; }
.playersection_avatar { width: 62px; height: 62px; }
.persona { display: block; font-size: 17px; color: #6dcff6; }
.friend_status_online { display: block; color: #6dcff6; }
.miniprofile_detailssection { padding: 10px 14px 14px; }
.miniprofile_featuredcontainer { display: flex; gap: 10px; align-items: center; margin-top: 8px; }
.badge_icon { width: 32px; height: 32px; border: 1px dashed currentColor; opacity: .6; }
.description .name { color: #fff; } .description .xp { font-size: 11px; opacity: .7; }
`;

const PAGE = `
<style id="steam"></style><style id="look"></style><style id="mini"></style>
<div class="profile_page" dir="ltr">
	<div class="profile_header_bg"><div class="profile_header"><div class="profile_header_content">
		<div class="playerAvatar"><div class="playerAvatarAutoSizeInner"><img data-avatar alt=""></div></div>
		<div class="profile_header_centered_col">
			<div class="profile_header_centered_persona"><div class="persona_name"><span class="actual_persona_name" data-name></span></div><div class="header_real_name">Saudi Arabia</div></div>
			<div class="profile_header_summary">Short text about me. Games, music and a bit of coffee.</div>
		</div>
		<div class="profile_header_badgeinfo">
			<div class="persona_level">Level <span class="friendPlayerLevel"><span class="friendPlayerLevelNum">71</span></span></div>
			<div class="profile_header_badge"><div class="badge_icon"></div><div class="description"><div class="name">Years of Service</div><div class="xp">650 XP</div></div></div>
			<div class="profile_header_actions"><a href="#"><span>Edit Profile</span></a></div>
		</div>
	</div></div></div>
	<div class="profile_content"><div class="profile_content_inner">
		<div class="profile_leftcol">
			<div class="profile_customization"><div class="profile_customization_header">Favorite Game</div><div class="showcase_content_bg">Team Fortress 2<br>1,407 hours on record</div></div>
			<div class="profile_customization recent_games"><div class="recent_game_header">Recent Activity</div><div class="showcase_content_bg">4.1 hours past 2 weeks</div></div>
		</div>
		<div class="profile_rightcol">
			<div class="profile_count_link"><span class="count_link_label">Badges</span><span class="profile_count_link_total">100</span></div>
			<div class="profile_count_link"><span class="count_link_label">Games</span><span class="profile_count_link_total">494</span></div>
			<div class="profile_count_link"><span class="count_link_label">Friends</span><span class="profile_count_link_total">63</span></div>
		</div>
	</div></div>
</div>
<div class="side">
	<p class="label">الميني بروفايل</p>
	<div class="miniprofile_container o2mini o2mini-preview" dir="ltr">
		<div class="miniprofile_playersection"><div class="playersection_avatar"><img data-avatar alt=""></div>
			<div class="player_content"><span class="persona online" data-name></span><span class="friend_status_online">Online</span></div></div>
		<div class="miniprofile_detailssection">
			<div class="miniprofile_featuredcontainer"><div class="badge_icon"></div><div class="description"><div class="name">Favorite badge</div><div class="xp">200 XP</div></div></div>
			<div class="miniprofile_featuredcontainer"><span class="friendPlayerLevel"><span class="friendPlayerLevelNum">71</span></span><div class="description"><div class="name">Steam Level</div></div></div>
		</div>
	</div>
</div>`;

const clamp = (value, min, max) => Math.round(Math.min(max, Math.max(min, value)) * 10) / 10;

/** Draws `look` (colours, style, pictures, places, title, motd) in `doc`. True when the page was only now built. */
function paint(doc, look, shown, ratio) {
	const fresh = !doc.getElementById('steam');
	if (fresh) {
		doc.body.innerHTML = PAGE;
		doc.getElementById('steam').textContent = STEAM;
	}
	doc.getElementById('look').textContent = lookCss(look, ratio || 0);
	doc.getElementById('mini').textContent = miniCss('preview', look);
	doc.documentElement.className = ['o2look', look.style === 'terminal' ? 'o2term' : look.style === 'classic' ? 'o2classic' : look.style === 'oldsteam' ? 'o2classic o2oldsteam' : '', look.background ? 'o2look-pic' : ''].join(' ').trim();
	const header = doc.querySelector('.profile_header_content');
	header.dataset.o2title = '● ● ●   ' + (look.title || `${shown.name}@o2steam: ~/profile`);
	if (look.motd) header.dataset.o2motd = `$ echo "${look.motd}"`;
	else delete header.dataset.o2motd;
	doc.querySelectorAll('[data-name]').forEach((el) => (el.textContent = shown.name));
	doc.querySelectorAll('img[data-avatar]').forEach((el) => {
		if (shown.avatar) el.src = shown.avatar;
		else el.removeAttribute('src');
	});
	return fresh;
}

/** How much to shrink the page so nothing drops off the bottom of a frame this wide. */
const fit = (style, width) => Math.min(1, width / (style === 'classic' || style === 'oldsteam' ? 980 : 690));

/** Drag a picture to move it, and roll the wheel over it to size it. */
function movable(doc, { place, shown, sizeOf, changed }) {
	let drag = null, queued = false;
	const redraw = () => {
		if (queued) return;
		queued = true;
		doc.defaultView.requestAnimationFrame(() => { queued = false; changed(); });
	};
	const target = (e) => {
		const card = e.target.closest?.('.miniprofile_container');
		const url = card ? shown.mini || shown.background : shown.background;
		return url ? { part: card ? 'mini' : 'bg', card, url } : null;
	};
	doc.addEventListener('pointerdown', (e) => {
		const hit = e.button === 0 && target(e);
		if (!hit) return;
		e.preventDefault();
		drag = { ...hit, x: e.clientX, y: e.clientY };
		doc.documentElement.setPointerCapture(e.pointerId);
	});
	doc.addEventListener('pointermove', (e) => {
		const img = drag && sizeOf(drag.url);
		if (!img?.w) return;
		const box = drag.card
			? drag.card.getBoundingClientRect()
			: { width: doc.documentElement.clientWidth, height: doc.documentElement.clientHeight };
		const scale = Math.max(box.width / img.w, box.height / img.h) * (place[drag.part + 'Zoom'] / 100);
		// how many pixels the picture is bigger (or, made small, smaller) than the frame: with none it has nowhere to go
		for (const [axis, moved, room] of [['X', e.clientX - drag.x, img.w * scale - box.width], ['Y', e.clientY - drag.y, img.h * scale - box.height]]) {
			if (Math.abs(room) > 1) place[drag.part + axis] = clamp(place[drag.part + axis] - (moved / room) * 100, 0, 100);
		}
		drag.x = e.clientX;
		drag.y = e.clientY;
		redraw();
	});
	doc.addEventListener('pointerup', () => (drag = null));
	doc.addEventListener('pointercancel', () => (drag = null));
	doc.addEventListener('wheel', (e) => {
		const hit = target(e);
		if (!hit) return;
		e.preventDefault();
		place[hit.part + 'Zoom'] = clamp(place[hit.part + 'Zoom'] - Math.sign(e.deltaY) * 5, hit.part === 'bg' ? 20 : 100, 300);
		redraw();
	}, { passive: false });
}

export { paint, fit, movable, clamp };
