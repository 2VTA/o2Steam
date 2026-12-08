/**
 * o2steam Profile Tools - Steam client part
 *
 * The tools themselves live on the Steam pages (see ../webkit). This panel opens those pages inside Steam.
 */

const W = window as any;

const open = (url: string) => W.SteamClient.URL.ExecuteSteamURL(`steam://openurl/${url}`);

export default async function PluginMain() {
	const h = W.SP_REACT.createElement;
	const { DialogButton } = W.MILLENNIUM_API;
	const row = (label: string, note: string, url: string) =>
		h(
			'div',
			{ style: { marginBottom: 14 } },
			h(DialogButton, { onClick: () => open(url) }, label),
			h('div', { style: { opacity: 0.75, marginTop: 6 } }, note),
		);

	return {
		title: 'o2steam Profile Tools',
		icon: h('span', null, 'o2'),
		content: h(
			'div',
			{ style: { fontSize: 13, lineHeight: '19px', padding: '8px 4px' } },
			row('Upload artwork', 'At the top of the page pick the type: showcase quality, guide or workshop.', 'https://steamcommunity.com/sharedfiles/edititem/767/3/'),
			row('Comment on friends', 'Write the comment, press "Select friends", tick them, then send.', 'https://steamcommunity.com/my/friends/'),
		),
	};
}
