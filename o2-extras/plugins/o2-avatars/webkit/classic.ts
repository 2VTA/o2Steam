/** The 'classic' look: the profile page laid out like the 2011 Steam profile. */
export const CLASSIC_CSS = `
html.o2classic .profile_page, html.o2classic .profile_page * {
    font-family: Arial, Helvetica, sans-serif !important; text-shadow: none !important; letter-spacing: normal !important; }
html.o2classic:not(.o2look-pic) body, html.o2classic:not(.o2look-pic) .profile_page {
    background: linear-gradient(#474645 0, #3b3a39 220px, #383736 100%) #383736 !important; }
html.o2classic .profile_background_holder_content, html.o2classic .profile_animated_background,
html.o2classic .profile_avatar_frame, html.o2classic .profile_avatar_frame * { display: none !important; }
html.o2classic .profile_page *:not(.friendPlayerLevel) { border-radius: 0 !important; box-shadow: none !important; }
html.o2classic .profile_header_bg, html.o2classic .profile_content,
html.o2classic .profile_content_inner { background: none !important; }
html.o2classic .profile_content::before { display: none !important; }

html.o2classic .profile_header, html.o2classic .profile_content_inner {
    width: 948px !important; max-width: 948px !important; margin: 0 auto !important; box-sizing: border-box;
    background: linear-gradient(90deg, #262626 0 680px, #222 680px) !important; }
html.o2classic .profile_header { margin-top: 18px !important; padding: 0 !important; height: auto !important; }

html.o2classic .profile_header_content { display: grid !important; grid-template-columns: 176px minmax(0, 1fr) 262px;
    grid-template-rows: auto 1fr; height: auto !important; min-height: 0; padding: 10px 0 12px 12px !important; column-gap: 12px; margin: 0 !important; width: auto !important; }
html.o2classic .profile_header_centered_col { display: contents !important; }
html.o2classic .profile_header_centered_persona { grid-column: 1 / 3; grid-row: 1; margin: 0 !important; height: auto !important;
    padding: 2px 8px 8px 0; border-bottom: 1px solid #4a4a4a; position: relative; margin-bottom: 10px !important; }
html.o2classic .profile_header_centered_persona::before { content: 'Steam Profile'; display: block; color: #8b8b8b; font-size: 15px; line-height: 18px; }
html.o2classic .persona_name, html.o2classic .actual_persona_name { color: #e4e4e4 !important; font-size: 24px !important; line-height: 28px !important; }
html.o2classic .profile_header .playerAvatar { grid-column: 1; grid-row: 2; position: relative !important; top: 0 !important; left: 0 !important; width: 168px !important; height: 168px !important;
    padding: 3px !important; margin: 0 !important; background: #626262 !important; }
html.o2classic .profile_header .playerAvatarAutoSizeInner, html.o2classic .profile_header .playerAvatarAutoSizeInner img {
    width: 168px !important; height: 168px !important; }
html.o2classic .profile_header_summary { grid-column: 2; grid-row: 2; color: #bdbdbd !important; font-size: 13px !important; line-height: 18px !important; margin: 0 !important;
    height: auto !important; overflow: hidden; align-self: stretch; padding: 8px 10px !important; background: rgba(0, 0, 0, 0.18); border: 1px solid #3a3a3a; box-sizing: border-box; }
html.o2classic .profile_header_summary.mobile { display: none !important; }

html.o2classic .profile_header_badgeinfo { grid-column: 3; grid-row: 1 / 3; width: auto !important; min-width: 0; margin: 0 !important; padding: 0 8px;
    display: flex; flex-direction: column; gap: 10px; text-align: left !important; }
html.o2classic .persona_level { font-size: 16px !important; text-align: left !important; }
html.o2classic .profile_header_badge { background: #1c1c1c !important; border: 1px solid #333; margin: 0 !important; }
html.o2classic .profile_header_actions { display: flex !important; flex-direction: column; align-items: stretch; background: #1d1d1d;
    border: 1px solid #3a3a3a; margin: 0 !important; padding-bottom: 6px; text-align: left !important; }
html.o2classic .profile_header_actions::before { content: 'Actions'; display: block; background: #555; color: #eee; font: bold 12px/22px Arial; padding: 0 8px; margin-bottom: 4px; }
html.o2classic .profile_header_actions > a, html.o2classic .profile_header_actions > span {
    background: none !important; border: 0 !important; margin: 0 !important; padding: 0 8px !important; text-align: left !important; }
html.o2classic .profile_header_actions span { background: none !important; color: #6ca9d8 !important; font: bold 11px/21px Arial !important; padding: 0 !important; }
html.o2classic .profile_header_actions a:hover span { color: #fff !important; }

html.o2classic .profile_content_inner { display: flex !important; align-items: flex-start; padding: 0 0 20px !important; }
html.o2classic .profile_leftcol { order: 1; width: 668px !important; margin: 0 0 0 12px !important; float: none !important; }
html.o2classic .profile_rightcol { order: 2; width: 252px !important; margin: 0 8px 0 8px !important; float: none !important; }
html.o2classic .profile_customization, html.o2classic .profile_customization_block,
html.o2classic .profile_comment_area, html.o2classic .recent_games { background: none !important; padding-left: 0 !important; padding-right: 0 !important; margin-bottom: 14px !important; }
html.o2classic .profile_customization_header, html.o2classic .recent_game_header, html.o2classic .commentthread_header {
    background: none !important; color: #8b8b8b !important; font-size: 12px !important; border-bottom: 1px solid #4a4a4a; padding: 0 0 3px !important; }
html.o2classic .showcase_content_bg, html.o2classic .recent_game_content, html.o2classic .game_info,
html.o2classic .game_info_stats, html.o2classic .showcase_stats_row .showcase_stat { background: #222 !important; }
html.o2classic .commentthread_comment { background: none !important; border-bottom: 1px solid #383838; margin-left: 0 !important; }
html.o2classic .profile_rightcol { background: none !important; }

html.o2classic .profile_rightcol .profile_in_game, html.o2classic .profile_item_links,
html.o2classic .profile_badges, html.o2classic .profile_count_link_preview_ctn, html.o2classic .profile_awards {
    background: #1d1d1d !important; border: 1px solid #3a3a3a; margin: 0 0 8px !important; padding: 0 8px 6px !important; }
html.o2classic .profile_rightcol .profile_in_game { padding-top: 6px !important; }
html.o2classic .profile_count_link { display: block; background: #555 !important; margin: 0 -8px 4px !important; padding: 0 8px !important; }
html.o2classic .profile_item_links .profile_count_link { background: none !important; margin: 0 -8px !important; }
html.o2classic .profile_count_link .count_link_label, html.o2classic .profile_count_link_total { color: #ddd !important; font: bold 12px/22px Arial !important; }
html.o2classic .profile_item_links .count_link_label, html.o2classic .profile_item_links .profile_count_link_total { color: #6ca9d8 !important; font-size: 11px !important; }
html.o2classic .economyitem_hover, html.o2classic .economyitem_hover_content, html.o2classic .clienthoverpage_content { background: #3e4637 !important; background-image: none !important; }
html.o2classic .economyitem_hover { border: 1px solid #2f3629 !important; }
html.o2classic .economyitem_hover .item_desc_description, html.o2classic .economyitem_hover .item_desc_descriptors { color: #d8ded3 !important; }
html.o2classic .profile_header_bg_texture { background: none !important; padding: 0 !important; }
html.o2classic .profile_header .playerAvatarAutoSizeInner { position: relative !important; }
html.o2classic .profile_header .playerAvatarAutoSizeInner img { position: absolute !important; top: 0 !important; left: 0 !important; }
`;
