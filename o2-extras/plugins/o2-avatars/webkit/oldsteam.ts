import { CLASSIC_CSS } from './classic';

/**
 * The 'oldsteam' look: the 2011 profile layout of 'classic', painted like the OldSteam theme
 * (olive green, light/dark bevels, maize headings) so a profile fits that theme.
 */
const COLOURS: [RegExp, string][] = [
	[/#474645/g, '#4c5844'], [/#3b3a39/g, '#46503f'], [/#383736/g, '#3e4637'], // page
	[/#262626/g, '#4c5844'], [/#222\b/g, '#3e4637'], // the big panels
	[/#1c1c1c/g, '#3e4637'], [/#1d1d1d/g, '#46503f'], // small boxes
	[/#4a4a4a/g, '#808080'], [/#3a3a3a/g, '#2f3629'], [/#383838/g, '#5a6a50'], [/#333\b/g, '#2f3629'], // lines
	[/#626262/g, '#5a6a50'], [/#555\b/g, '#5a6a50'], // avatar frame, bars
	[/#8b8b8b/g, '#c4b550'], // headings: maize
	[/#e4e4e4/g, '#d8ded3'], [/#eee\b/g, '#d8ded3'], [/#ddd\b/g, '#d8ded3'], [/#9a9a9a/g, '#a9b59f'], // text
	[/#6ca9d8/g, '#d8ded3'], [/#fff\b/g, '#c4b550'], // links, hover
];

const BASE = COLOURS.reduce((css, [from, to]) => css.replace(from, to), CLASSIC_CSS);

export const OLDSTEAM_CSS = `${BASE}
html.o2oldsteam .profile_header, html.o2oldsteam .profile_content_inner {
    background: #4c5844 !important; border: 2px solid; border-color: #808080 #2a2f25 #2a2f25 #808080 !important; }
html.o2oldsteam .profile_header .playerAvatar { border: 2px solid; border-color: #2a2f25 #808080 #808080 #2a2f25 !important; }
html.o2oldsteam .profile_header_badge, html.o2oldsteam .profile_header_actions, html.o2oldsteam .profile_rightcol .profile_in_game,
html.o2oldsteam .profile_item_links, html.o2oldsteam .profile_badges, html.o2oldsteam .profile_count_link_preview_ctn, html.o2oldsteam .profile_awards,
html.o2oldsteam .showcase_content_bg, html.o2oldsteam .recent_game_content {
    border: 2px solid !important; border-color: #808080 #2a2f25 #2a2f25 #808080 !important; }
html.o2oldsteam .profile_header_actions::before { background: #3e4637; color: #c4b550; }
html.o2oldsteam .profile_count_link { background: #3e4637 !important; }
html.o2oldsteam .persona_name, html.o2oldsteam .actual_persona_name { color: #c4b550 !important; }
html.o2oldsteam .profile_header_actions a:hover span, html.o2oldsteam .profile_item_links a:hover span { color: #c4b550 !important; }
html.o2oldsteam, html.o2oldsteam .profile_page, html.o2oldsteam .profile_page * { font-family: Tahoma, "Segoe UI", Arial, sans-serif !important; }
`;
