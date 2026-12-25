/**
 * o2steam Trade Plus
 *
 * On a trade offer page (steamcommunity.com/tradeoffer/new), adds a "Stacked view" button above the inventory.
 * It shows the open inventory as one tile per kind of item with the amount in a badge (1147 keys = one tile
 * showing 1147), and clicking a tile asks how many to put into the offer. Under it, a summary of what each
 * side of the offer holds, so it can be checked before sending. The offer itself stacks too: identical items
 * show as one slot with a count, and clicking the count takes some back out. The items are moved with Steam's own
 * MoveItemToTrade(), so the offer behaves exactly as if you had dragged them one by one. Nothing is sent: you
 * still press Make Offer yourself.
 *
 * It also stacks the items in the list of offers, and on an inventory page shows what the open game's items are
 * worth on the market, dearest first, with a price to list each at.
 */

const W = window as any;
const MAX_PER_SIDE = 256; // Steam's limit for one side of an offer

interface Stack {
	key: string;
	name: string;
	icon: string;
	border: string;
	background: string;
	elements: HTMLElement[]; // items of this kind still sitting in the inventory (not yet in the offer)
}

function isTradeOfferPage() {
	return location.hostname.endsWith('steamcommunity.com') && location.pathname.startsWith('/tradeoffer/');
}

function pageReady() {
	return !!(W.g_ActiveInventory && W.MoveItemToTrade && W.UserYou && document.getElementById('inventories'));
}

function itemKey(rgItem: any): string {
	return `${rgItem.classid}_${rgItem.instanceid ?? 0}`;
}

function collectStacks(): Stack[] {
	const inventory = W.g_ActiveInventory;
	// a game with several kinds of items (contexts) keeps one child inventory for each
	const parts: any[] = inventory?.rgChildInventories ? Object.values(inventory.rgChildInventories) : [inventory];
	// every item of a loaded inventory has its element, on pages never opened too
	const assets: any[] = parts.flatMap((part) => Object.values(part?.rgInventory ?? {}));
	const map = new Map<string, Stack>();

	for (const asset of assets) {
		const el: HTMLElement | undefined = asset?.element;
		const rgItem = (el as any)?.rgItem ?? asset;
		if (!el || !rgItem || !rgItem.classid || rgItem.is_currency) continue;
		// the offer's own slots are .itemHolder too, so that alone doesn't say it is still in the inventory
		if (!el.closest('.itemHolder') || el.closest('#your_slots, #their_slots')) continue;
		if (rgItem.tradable === 0) continue;

		const key = itemKey(rgItem);
		let stack = map.get(key);
		if (!stack) {
			const img = el.querySelector('img') as HTMLImageElement | null;
			stack = {
				key,
				name: String(rgItem.name ?? rgItem.description?.name ?? 'Item'),
				icon: img?.src.includes('economy/image') ? img.src : rgItem.icon_url ? `https://community.akamai.steamstatic.com/economy/image/${rgItem.icon_url}/96fx96f` : (img?.src ?? ''),
				border: el.style.borderColor,
				background: el.style.backgroundColor,
				elements: [],
			};
			map.set(key, stack);
		}
		stack.elements.push(el);
	}

	return [...map.values()].sort((a, b) => b.elements.length - a.elements.length);
}

// how many are already on the side this stack would go to (Steam's limit is per side)
function sideCount(stack: Stack): number {
	const theirs = !!(stack.elements[0] as any)?.rgItem?.is_their_item;
	return document.querySelectorAll(`#${theirs ? 'their' : 'your'}_slots .item`).length;
}

interface Kind {
	name: string;
	count: number;
	rgItem: any;
}

function sideSummary(slots: string): { total: number; kinds: Kind[] } {
	const kinds = new Map<string, Kind>();
	let total = 0;
	for (const el of Array.from(document.querySelectorAll(`#${slots} .item`)) as any[]) {
		const name = String(el.rgItem?.name ?? el.rgItem?.market_name ?? 'Item');
		const kind = kinds.get(name) ?? { name, count: 0, rgItem: el.rgItem };
		kind.count++;
		kinds.set(name, kind);
		total++;
	}
	return { total, kinds: [...kinds.values()].sort((a, b) => b.count - a.count) };
}

// ---- market prices ----------------------------------------------------------------------------------------
// Steam's own priceoverview, asked slowly (it blocks anyone who asks fast) and remembered for six hours.

const CURRENCIES: [number, string][] = [[1, 'USD'], [31, 'SAR'], [3, 'EUR'], [2, 'GBP'], [32, 'AED'], [38, 'KWD']];
const PRICE_AGE = 6 * 3600 * 1000;
const priceQueue: { key: string; url: string }[] = [];
let priceBusy = false;
let priceVersion = 0;

function currency(): number {
	try {
		const saved = Number(localStorage.getItem('o2price-currency'));
		if (saved) return saved;
	} catch {}
	return Number(W.g_rgWalletInfo?.wallet_currency) || 1;
}

function priceCache(): Record<string, { text: string; at: number }> {
	try { return JSON.parse(localStorage.getItem('o2price-cache') ?? '{}'); } catch { return {}; }
}

/** The lowest listing as Steam writes it, '' when there is none, undefined while it is still being asked. */
function priceOf(rgItem: any): string | undefined {
	const hash = rgItem?.market_hash_name;
	if (!hash || rgItem.marketable === 0 || !rgItem.appid) return '';
	const key = `${currency()}|${rgItem.appid}|${hash}`;
	const hit = priceCache()[key];
	if (hit && Date.now() - hit.at < PRICE_AGE) return hit.text;
	if (!priceQueue.some((q) => q.key === key)) {
		priceQueue.push({ key, url: `/market/priceoverview/?appid=${rgItem.appid}&currency=${currency()}&market_hash_name=${encodeURIComponent(hash)}` });
		askPrices();
	}
	return undefined;
}

async function askPrices() {
	if (priceBusy) return;
	priceBusy = true;
	while (priceQueue.length) {
		const next = priceQueue[0];
		let wait = 3200;
		try {
			const response = await fetch(next.url);
			if (response.status === 429) {
				wait = 60000; // asked too much: leave it in the queue and come back
			} else {
				const data = await response.json().catch(() => null);
				const cache = priceCache();
				cache[next.key] = { text: String(data?.lowest_price ?? data?.median_price ?? ''), at: Date.now() };
				localStorage.setItem('o2price-cache', JSON.stringify(cache));
				priceQueue.shift();
				priceVersion++;
			}
		} catch {
			priceQueue.shift();
		}
		await new Promise((resolve) => setTimeout(resolve, wait));
	}
	priceBusy = false;
}

function priceNumber(text: string): number {
	const digits = text.replace(/[^\d.,]/g, '').replace(/^[.,]+|[.,]+$/g, '');
	const decimals = /[.,](\d{1,2})$/.exec(digits);
	const whole = (decimals ? digits.slice(0, decimals.index) : digits).replace(/[.,]/g, '');
	return Number(`${whole || 0}.${decimals?.[1] ?? 0}`);
}

// the total written the same way Steam writes one price
function money(amount: number, sample: string): string {
	return sample.replace(/\d[\d.,\s]*\d|\d/, amount.toFixed(2));
}

// TF2 metal is counted in scrap: 9 scrap = 1 refined
const SCRAP: Record<string, number> = { 'Scrap Metal': 1, 'Reclaimed Metal': 3, 'Refined Metal': 9 };

function tf2Totals(kinds: Kind[]): string {
	let keys = 0;
	let scrap = 0;
	for (const kind of kinds) {
		if (Number(kind.rgItem?.appid) !== 440) continue;
		if (kind.name === 'Mann Co. Supply Crate Key') keys += kind.count;
		scrap += (SCRAP[kind.name] ?? 0) * kind.count;
	}
	const parts: string[] = [];
	if (keys) parts.push(`${keys} ${keys === 1 ? 'key' : 'keys'}`);
	if (scrap) parts.push(`${Math.floor(scrap / 9)}.${String((scrap % 9) * 11).padStart(2, '0')} ref`);
	return parts.join(' + ');
}

function addToOffer(stack: Stack, amount: number, done: (added: number) => void) {
	const queue = stack.elements.slice(0, amount);
	let added = 0;
	const step = () => {
		const el = queue.shift();
		if (!el) return done(added);
		try { W.g_ActiveInventory.LoadItemImage(el); } catch {}
		try {
			W.MoveItemToTrade(el);
			added++;
		} catch {}
		setTimeout(step, 20);
	};
	step();
}

function injectStyles() {
	if (document.getElementById('o2stack-style')) return;
	const style = document.createElement('style');
	style.id = 'o2stack-style';
	style.textContent = `
		#o2stack-bar { clear: both; margin: 8px 0; display: flex; gap: 8px; align-items: center; }
		#o2stack-toggle { cursor: pointer; padding: 6px 14px; border-radius: 3px; background: var(--o2t-button, #2a475e); color: var(--o2t-text, #fff); border: 1px solid var(--o2t-line, transparent); font: inherit; font-size: 13px; }
		#o2stack-toggle.on { background: var(--o2t-accent, #66c0f4); color: var(--o2t-ink, #0b1d2a); }
		#o2stack-panel { display: none; flex-wrap: wrap; gap: 6px; padding: 8px; background: var(--o2t-well, rgba(0,0,0,.35)); border-radius: var(--o2t-radius, 4px); max-height: 420px; overflow-y: auto; margin-bottom: 8px; }
		#o2stack-panel.on { display: flex; }
		.o2stack-tile { position: relative; width: 72px; height: 72px; border: 2px solid #555; border-radius: var(--o2t-radius, 3px); cursor: pointer; box-sizing: border-box; background: var(--o2t-slot, #2b2b2b); }
		.o2stack-tile img { width: 100%; height: 100%; object-fit: contain; }
		.o2stack-tile:hover { outline: 2px solid var(--o2t-accent, #66c0f4); }
		.o2stack-badge { position: absolute; top: 2px; left: 2px; background: rgba(35, 87, 126, .95); color: #fff; font-size: 12px; font-weight: 700; padding: 0 5px; border-radius: 3px; line-height: 17px; box-shadow: 0 0 0 1px rgba(0,0,0,.4); }
		#o2stack-picker { position: fixed; z-index: 99999; background: var(--o2t-panel, #1b2838); border: 1px solid var(--o2t-accent, #66c0f4); border-radius: var(--o2t-radius, 4px); padding: 10px; color: var(--o2t-text, #fff); width: 210px; box-shadow: 0 4px 18px rgba(0,0,0,.6); font-size: 13px; }
		#o2stack-picker input { width: 70px; background: var(--o2t-well, #0e1722); color: var(--o2t-text, #fff); border: 1px solid var(--o2t-line, #3a4a5c); padding: 3px 5px; }
		#o2stack-picker button { cursor: pointer; margin: 6px 4px 0 0; padding: 4px 10px; border: 0; border-radius: var(--o2t-radius, 3px); background: var(--o2t-button, #2a475e); color: var(--o2t-text, #fff); }
		#o2stack-picker button.primary { background: var(--o2t-accent, #66c0f4); color: var(--o2t-ink, #0b1d2a); }
		#o2stack-empty { color: #aaa; padding: 12px; }
		#your_slots .trade_slot.o2stack-dup, #their_slots .trade_slot.o2stack-dup { display: none !important; }
		.trade_slot > .o2stack-count { z-index: 20; cursor: pointer; font-size: 13px; line-height: 19px; }
		.trade_slot { position: relative; }
		#o2stack-search { flex: 1; min-width: 60px; padding: 5px 8px; background: var(--o2t-well, #0e1722); color: var(--o2t-text, #fff); border: 1px solid var(--o2t-line, #3a4a5c); }
		#o2stack-currency { padding: 4px; background: var(--o2t-well, #0e1722); color: var(--o2t-text, #fff); border: 1px solid var(--o2t-line, #3a4a5c); }
		.o2stack-total { margin-top: 4px; font-weight: 700; }
		.o2stack-small { cursor: pointer; margin-top: 5px; padding: 2px 8px; border: 1px solid var(--o2t-line, transparent); background: var(--o2t-button, #2a475e); color: var(--o2t-text, #fff); font-size: 11px; }
		.tradeoffer_item_list > .trade_item.o2stack-dup { display: none !important; }
		#o2t-desc { max-width: 300px; padding: 8px 10px; font-size: 12px; line-height: 17px; white-space: pre-line; background: #1b2838; color: #c7d5e0; }
		#o2t-desc .o2t-desc-name { font-size: 14px; font-weight: 700; }
		#o2t-desc .o2t-desc-type { opacity: .7; margin-bottom: 4px; }
		#o2stack-sum { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 8px; font-size: 12px; color: var(--o2t-text, #c7d5e0); }
		#o2stack-sum > div { background: var(--o2t-well, rgba(0,0,0,.35)); border: 1px solid var(--o2t-line, transparent); border-radius: var(--o2t-radius, 4px); padding: 6px 8px; max-height: 150px; overflow-y: auto; }
		#o2stack-sum b { display: block; margin-bottom: 3px; color: var(--o2t-accent, #66c0f4); }
	`;
	document.head.appendChild(style);
}

function closePicker() {
	document.getElementById('o2stack-picker')?.remove();
}

function openPicker(anchor: HTMLElement, options: { name: string; info: string; max: number; action: string; note?: string; run: (amount: number) => void }) {
	closePicker();
	const { max } = options;

	const box = document.createElement('div');
	box.id = 'o2stack-picker';
	const rect = anchor.getBoundingClientRect();
	box.style.left = `${Math.min(rect.left, window.innerWidth - 230)}px`;
	box.style.top = `${Math.min(rect.bottom + 4, window.innerHeight - 150)}px`;
	box.innerHTML = `<div style="margin-bottom:6px"><b></b><br><span style="opacity:.7"></span></div>
		<input type="number" min="1" max="${max}" value="1"> <span style="opacity:.7">of ${max}</span><br>
		<button data-act="all">All</button><button class="primary" data-act="ok"></button><button data-act="cancel">Cancel</button>
		<div id="o2stack-note" style="margin-top:6px;opacity:.7;font-size:11px"></div>`;
	(box.querySelector('b') as HTMLElement).textContent = options.name;
	(box.querySelector('span') as HTMLElement).textContent = options.info;
	(box.querySelector('[data-act=ok]') as HTMLElement).textContent = options.action;
	(box.querySelector('#o2stack-note') as HTMLElement).textContent = options.note ?? '';
	const input = box.querySelector('input') as HTMLInputElement;

	box.addEventListener('click', (e) => {
		const act = (e.target as HTMLElement).dataset?.act;
		if (!act) return;
		if (act === 'cancel') return closePicker();
		if (act === 'all') input.value = String(max);
		const amount = Math.max(1, Math.min(max, parseInt(input.value, 10) || 1));
		closePicker();
		options.run(amount);
	});
	input.addEventListener('keydown', (e) => {
		if (e.key === 'Enter') (box.querySelector('[data-act=ok]') as HTMLElement).click();
		if (e.key === 'Escape') closePicker();
	});

	document.body.appendChild(box);
	input.focus();
	input.select();
}

function openAddPicker(stack: Stack, anchor: HTMLElement, onAdded: () => void) {
	const room = Math.max(0, MAX_PER_SIDE - sideCount(stack));
	const max = Math.min(stack.elements.length, room || stack.elements.length);
	openPicker(anchor, {
		name: stack.name,
		info: `${stack.elements.length} available`,
		max,
		action: 'Add',
		note: room < stack.elements.length ? `Steam allows ${MAX_PER_SIDE} items per side, so up to ${max} fit.` : '',
		run: (amount) => addToOffer(stack, amount, () => onAdded()),
	});
	// the price of one, filled in when Steam answers
	const line = document.querySelector('#o2stack-picker span');
	const rgItem = (stack.elements[0] as any)?.rgItem;
	const show = () => {
		if (!line?.isConnected) return true;
		const price = priceOf(rgItem);
		if (price === undefined) return false;
		if (price) line.textContent = `${stack.elements.length} available · ${price} each`;
		return true;
	};
	if (!show()) {
		const timer = setInterval(() => { if (show()) clearInterval(timer); }, 800);
	}
}

function takeFromOffer(elements: HTMLElement[], done: () => void) {
	const queue = [...elements];
	const step = () => {
		const el = queue.pop();
		if (!el) return done();
		try { W.MoveItemToInventory(el); } catch {}
		setTimeout(step, 20);
	};
	step();
}

// Identical items in the offer show as one slot carrying the count. Steam's slots are only hidden, never
// emptied, so the offer itself is untouched. With the stacked view off everything is shown again.
function stackOffer(on: boolean, onChanged: () => void) {
	for (const side of ['your_slots', 'their_slots']) {
		const slots = Array.from(document.querySelectorAll<HTMLElement>(`#${side} .trade_slot`));
		const groups = new Map<string, { slot: HTMLElement; item: HTMLElement }[]>();
		const spare = new Set<HTMLElement>();
		const counted = new Map<HTMLElement, { slot: HTMLElement; item: HTMLElement }[]>();
		for (const slot of slots) {
			const item = slot.querySelector<HTMLElement>('.slot_inner .item');
			const rgItem = (item as any)?.rgItem;
			// stackable items already carry their own amount
			if (!on || !item || !rgItem?.classid || rgItem.is_stackable) continue;
			const key = itemKey(rgItem);
			const group = groups.get(key);
			if (group) {
				group.push({ slot, item });
				spare.add(slot);
			} else {
				const first = [{ slot, item }];
				groups.set(key, first);
				counted.set(slot, first);
			}
		}
		for (const slot of slots) {
			slot.classList.toggle('o2stack-dup', spare.has(slot));
			const group = counted.get(slot);
			let badge = slot.querySelector<HTMLElement>(':scope > .o2stack-count');
			if (!group || group.length < 2) {
				badge?.remove();
				continue;
			}
			if (!badge) {
				const made = document.createElement('div');
				made.className = 'o2stack-badge o2stack-count';
				made.title = 'Click to take some back';
				// Steam would otherwise start dragging the item underneath
				made.addEventListener('mousedown', (e) => e.stopPropagation());
				made.addEventListener('click', (e) => {
					e.stopPropagation();
					e.preventDefault();
					const items: HTMLElement[] = (made as any).o2items ?? [];
					if (!items.length) return;
					openPicker(made, {
						name: String((items[0] as any).rgItem?.name ?? 'Item'),
						info: `${items.length} in the offer`,
						max: items.length,
						action: 'Remove',
						run: (amount) => takeFromOffer(items.slice(-amount), onChanged),
					});
				});
				slot.appendChild(made);
				badge = made;
			}
			(badge as any).o2items = group.map((entry) => entry.item);
			if (badge.textContent !== String(group.length)) badge.textContent = String(group.length);
		}
	}
}

function mount() {
	if (document.getElementById('o2stack-bar')) return;
	injectStyles();

	const inventories = document.getElementById('inventories') as HTMLElement;
	const bar = document.createElement('div');
	bar.id = 'o2stack-bar';
	const toggle = document.createElement('button');
	toggle.id = 'o2stack-toggle';
	toggle.textContent = 'Stacked view';
	toggle.type = 'button';
	bar.appendChild(toggle);
	const search = document.createElement('input');
	search.id = 'o2stack-search';
	search.placeholder = 'Search stacks';
	bar.appendChild(search);
	const money_ = document.createElement('select');
	money_.id = 'o2stack-currency';
	money_.title = 'Currency of the prices';
	for (const [id, code] of CURRENCIES) money_.add(new Option(code, String(id)));
	money_.value = String(currency());
	bar.appendChild(money_);
	const panel = document.createElement('div');
	panel.id = 'o2stack-panel';
	inventories.parentElement!.insertBefore(bar, inventories);
	inventories.parentElement!.insertBefore(panel, inventories);

	const summary = document.createElement('div');
	summary.id = 'o2stack-sum';
	inventories.parentElement!.insertBefore(summary, inventories);

	let lastSummary = '';
	const renderSummary = () => {
		const sides = [['You give', 'your_slots', sideSummary('your_slots')], ['You get', 'their_slots', sideSummary('their_slots')]] as const;
		const signature = `${priceVersion}|${currency()}|${JSON.stringify(sides.map(([, , side]) => side.kinds.map((k) => [k.name, k.count])))}`;
		if (signature === lastSummary) return;
		lastSummary = signature;
		summary.textContent = '';
		const add = (parent: HTMLElement, tag: string, text: string, className = '') => {
			const el = document.createElement(tag);
			el.textContent = text;
			el.className = className;
			parent.appendChild(el);
			return el;
		};
		for (const [title, slots, side] of sides) {
			const box = add(summary, 'div', '');
			add(box, 'b', `${title}: ${side.total} ${side.total === 1 ? 'item' : 'items'}`);
			let value = 0;
			let sample = '';
			let waiting = 0;
			let unpriced = 0;
			for (const kind of side.kinds) {
				const price = priceOf(kind.rgItem);
				if (price === undefined) waiting += kind.count;
				else if (price === '') unpriced += kind.count;
				else {
					value += priceNumber(price) * kind.count;
					sample = price;
				}
				add(box, 'div', `${kind.count} × ${kind.name}${price ? ` · ${price}` : ''}`);
			}
			const metal = tf2Totals(side.kinds);
			if (metal) add(box, 'div', metal, 'o2stack-total');
			if (side.total) {
				const notes = [waiting ? `${waiting} still loading` : '', unpriced ? `${unpriced} with no price` : ''].filter(Boolean).join(', ');
				add(box, 'div', `Value: ${sample ? `≈ ${money(value, sample)}` : '—'}${notes ? ` (${notes})` : ''}`, 'o2stack-total');
				add(box, 'button', 'Remove all', 'o2stack-small').addEventListener('click', (e) => {
					e.preventDefault();
					takeFromOffer(Array.from(document.querySelectorAll<HTMLElement>(`#${slots} .item`)), () => restack());
				});
			}
		}
	};

	const restack = () => {
		stackOffer(panel.classList.contains('on'), () => restack());
		renderSummary();
	};

	const filterTiles = () => {
		const query = search.value.trim().toLowerCase();
		for (const tile of Array.from(panel.querySelectorAll<HTMLElement>('.o2stack-tile'))) {
			tile.style.display = (tile.title.toLowerCase().includes(query)) ? '' : 'none';
		}
	};
	search.addEventListener('input', filterTiles);
	// Enter would otherwise do whatever the page does with it
	search.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
	money_.addEventListener('change', () => {
		try { localStorage.setItem('o2price-currency', money_.value); } catch {}
		priceQueue.length = 0;
		renderSummary();
	});

	let lastSignature = '';
	const render = (force = false) => {
		if (!panel.classList.contains('on')) return;
		const stacks = collectStacks();
		const signature = `${W.g_ActiveInventory?.appid ?? ''}_${W.g_ActiveInventory?.contextid ?? ''}|${stacks.map((s) => `${s.key}:${s.elements.length}`).join(',')}`;
		if (!force && signature === lastSignature) return;
		lastSignature = signature;

		panel.textContent = '';
		if (!stacks.length) {
			const empty = document.createElement('div');
			empty.id = 'o2stack-empty';
			empty.textContent = 'Nothing tradable to show here (the inventory may still be loading).';
			panel.appendChild(empty);
			return;
		}
		for (const stack of stacks) {
			const tile = document.createElement('div');
			tile.className = 'o2stack-tile';
			tile.title = `${stack.name} (${stack.elements.length})`;
			if (stack.border) tile.style.borderColor = stack.border;
			if (stack.background) tile.style.backgroundColor = stack.background;
			const img = document.createElement('img');
			img.src = stack.icon;
			tile.appendChild(img);
			if (stack.elements.length > 1) {
				const badge = document.createElement('div');
				badge.className = 'o2stack-badge';
				badge.textContent = String(stack.elements.length);
				tile.appendChild(badge);
			}
			tile.addEventListener('click', () => openAddPicker(stack, tile, () => { render(true); restack(); }));
			panel.appendChild(tile);
		}
		filterTiles();
	};

	const show = (on: boolean) => {
		panel.classList.toggle('on', on);
		toggle.classList.toggle('on', on);
		toggle.textContent = on ? 'Stacked view: on' : 'Stacked view';
		closePicker();
		restack();
		if (!on) return;

		render(true);
	};
	// on unless it was switched off last time
	toggle.addEventListener('click', () => {
		const on = !panel.classList.contains('on');
		try { localStorage.setItem('o2stack-off', on ? '' : '1'); } catch {}
		show(on);
	});
	let off = false;
	try { off = localStorage.getItem('o2stack-off') === '1'; } catch {}
	show(!off);
	// restack as soon as Steam moves something, so the separate copies don't flash up first
	for (const id of ['your_slots', 'their_slots']) {
		const holder = document.getElementById(id);
		if (holder) new MutationObserver(() => restack()).observe(holder, { childList: true, subtree: true });
	}

	// the trade changes and the inventory switches without us being told, so just look again now and then
	setInterval(() => { render(false); restack(); }, 1000);
}

// The trade window in the colours of whichever o2steam theme is on (OldSteam, Retro Terminal, VHS, NEVKO). With no such
// theme Steam's own look is left alone.
const THEME_VARS = ['--GreenBG', '--o2-fg', '--vhs-bg', '--main-background'];
const WINDOW_CSS = `
body.o2t-themed {
	--o2t-page: var(--o2-bg, var(--vhs-bg, var(--DarkGreenBG, var(--main-background))));
	--o2t-panel: var(--o2-panel, var(--vhs-panel, var(--GreenBG, color-mix(in srgb, var(--o2-fg, var(--text-light-color)) 8%, var(--o2-bg, var(--main-background))))));
	--o2t-well: var(--o2t-page);
	--o2t-slot: var(--o2t-panel);
	--o2t-button: var(--o2t-panel);
	--o2t-line: var(--o2-dim, var(--vhs-line, var(--BorderBright, color-mix(in srgb, var(--text-muted-color, #81878f) 45%, transparent))));
	--o2t-text: var(--o2-text, var(--o2-fg, var(--vhs-ink, var(--OffWhite, var(--text-light-color, #dfe3e6)))));
	--o2t-accent: var(--o2-fg, var(--vhs-acc, var(--Maize, var(--status-online, #57b8f7))));
	--o2t-ink: var(--o2t-page);
	--o2t-radius: 0px; }
body.o2t-themed:not(.o2t-offers) { background: var(--o2t-page) !important; background-image: none !important; color: var(--o2t-text); }
body.o2t-themed #o2t-desc { background: var(--o2t-panel); color: var(--o2t-text); }
body.o2t-offers.o2t-themed :is(.profile_small_header_bg, .profile_small_header_texture, .profile_content, .maincontent) { background: var(--o2t-panel) !important; background-image: none !important; }
body.o2t-offers.o2t-themed :is(.tradeoffer_items_ctn, .tradeoffer_message .quote, .tradeoffer_privacy_box, .tradeoffer_welcome_ctn, a.right_controls_large_block, .rightcol_controls_secondary_link_ctn, .right_controls_secondary_link) { background: var(--o2t-well) !important; background-image: none !important; border-color: var(--o2t-line) !important; border-radius: 0 !important; color: var(--o2t-text) !important; }
body.o2t-offers.o2t-themed .tradeoffer_message .quote_arrow { display: none; }
body.o2t-offers.o2t-themed .tradeoffer_item_list .trade_item { background-color: var(--o2t-slot) !important; }
body.o2t-offers.o2t-themed .tradeoffer_items_banner:not(.accepted):not(.in_escrow) { background: var(--o2t-line) !important; color: var(--o2t-ink) !important; }
body.o2t-offers.o2t-themed .tradeoffer_rule { background: var(--o2t-line) !important; border: 0 !important; }
body.o2t-offers.o2t-themed :is(.tradeoffer_header, .tradeoffer_items_header, .right_controls_large_block div.title) { color: var(--o2t-accent) !important; }
body.o2t-themed :is(.trade_box, .trade_box_contents, .trade_partner_header, .log_bg, .log_chat_entry_area) { background: var(--o2t-panel) !important; background-image: none !important; border-color: var(--o2t-line) !important; border-radius: 0 !important; }
body.o2t-themed .trade_box_bgheader { display: none; }
body.o2t-themed .trade_rule { background: var(--o2t-line) !important; height: 1px !important; margin: 14px 0 !important; }
body.o2t-themed .offerheader { color: var(--o2t-text) !important; opacity: .7; }
body.o2t-themed .inventory_user_tab { background: var(--o2t-panel) !important; background-image: none !important; border: 1px solid var(--o2t-line) !important; border-radius: 0 !important; color: var(--o2t-text) !important; }
body.o2t-themed .inventory_user_tab.active { background: var(--o2t-well) !important; color: var(--o2t-accent) !important; }
body.o2t-themed :is(div.appselect, div.appselect_options, #trade_inventory_unavailable, .filter_search_box, textarea#trade_offer_note, #chat_text_entry, td.chat_entry_cell div, .filter_ctn input) { background-color: var(--o2t-well) !important; border-color: var(--o2t-line) !important; border-radius: 0 !important; color: var(--o2t-text) !important; }
body.o2t-themed :is(#inventories, .inventory_ctn, .inventory_page, .trade_item_box) { background: var(--o2t-well) !important; background-image: none !important; }
/* outline, not border: the grid is exactly four slots wide */
body.o2t-themed .itemHolder { background: var(--o2t-slot) !important; background-image: none !important; border: 0 !important; outline: 1px solid var(--o2t-line); outline-offset: -1px; }
body.o2t-themed :is(.trade_partner_headline, .trade_partner_info_block, .trade_box h2, .pagecontrol_element) { color: var(--o2t-accent) !important; }
body.o2t-themed .trade_partner_info_block { background: var(--o2t-well) !important; }
body.o2t-themed :is(.pagebtn, .filter_tag_button, div#chat_send_btn, .btn_grey_grey) { background: var(--o2t-panel) !important; background-image: none !important; border: 1px solid var(--o2t-line) !important; border-radius: 0 !important; color: var(--o2t-text) !important; }
body.o2t-themed .trade_confirmbtn { background: var(--o2t-well) !important; background-image: none !important; border: 1px solid var(--o2t-line); }
body.o2t-themed .trade_confirmbtn .cap { display: none; }
body.o2t-themed .trade_confirmbtn.active { background: var(--o2t-accent) !important; color: var(--o2t-ink) !important; }
body.o2t-themed .trade_confirmbtn.active * { color: var(--o2t-ink) !important; }
`;

// the theme's own sheet can arrive after this script, and can be switched while the window is open
function followTheme() {
	if (!document.getElementById('o2t-window')) {
		const style = document.createElement('style');
		style.id = 'o2t-window';
		style.textContent = WINDOW_CSS;
		document.head.appendChild(style);
	}
	const computed = getComputedStyle(document.body);
	document.body.classList.toggle('o2t-themed', THEME_VARS.some((name) => computed.getPropertyValue(name).trim() !== ''));
}

// ---- item description ------------------------------------------------------------------------------------
// Steam draws the pop-up of an item with a separate piece of code that can fail to arrive in the trade window,
// leaving an empty strip. When that box stays empty, the description is written here from the item itself.

// Steam's descriptions can carry markup; only the words are wanted, and nothing in them may run
const plainText = (html: unknown) => new DOMParser().parseFromString(String(html ?? '').replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent ?? '';
let hoverTurn = 0;

function drawDescription(rgItem: any) {
	const turn = ++hoverTurn;
	document.getElementById('o2t-desc')?.remove();
	const draw = () => {
		if (turn !== hoverTurn || !rgItem) return;
		const box = document.querySelector<HTMLElement>('#hover .hover_box');
		const content = document.getElementById('hover_content');
		if (!box || (content && content.offsetHeight > 20)) return;
		const card = document.createElement('div');
		card.id = 'o2t-desc';
		const line = (text: string, className = '', color = '') => {
			const value = text.trim();
			if (!value) return;
			const el = document.createElement('div');
			el.className = className;
			el.textContent = value;
			if (/^[0-9a-f]{6}$/i.test(color)) el.style.color = `#${color}`;
			card.appendChild(el);
		};
		line(String(rgItem.name ?? rgItem.market_name ?? ''), 'o2t-desc-name', rgItem.name_color);
		line(String(rgItem.type ?? ''), 'o2t-desc-type');
		for (const list of [rgItem.descriptions, rgItem.owner_descriptions]) {
			for (const entry of Array.isArray(list) ? list : Object.values(list ?? {})) {
				const d = entry as any;
				line(plainText(d?.value), '', d?.color);
			}
		}
		const price = priceOf(rgItem);
		if (price) line(`Market: ${price}`, 'o2t-desc-name');
		box.appendChild(card);
	};
	if (typeof W.UpdateReactItemInfo !== 'function') draw();
	else setTimeout(draw, 400);
}

function watchDescriptions() {
	if (W.__o2desc || typeof W.RenderHover !== 'function') return;
	W.__o2desc = true;
	const original = W.RenderHover;
	W.RenderHover = function (this: unknown, rgItem: any, ...rest: unknown[]) {
		const result = original.call(this, rgItem, ...rest);
		try { drawDescription(rgItem); } catch {}
		return result;
	};
	console.log(`[o2 trade] descriptions watched, steam renderer=${typeof W.UpdateReactItemInfo}`);
}

// ---- the list of sent and received offers ------------------------------------------------------------------

function isOffersPage() {
	return location.hostname.endsWith('steamcommunity.com') && /^\/(id|profiles)\/[^/]+\/tradeoffers/.test(location.pathname);
}

/** Identical items in one side of a listed offer become one tile with the count. */
function stackLists() {
	let off = false;
	try { off = localStorage.getItem('o2stack-off') === '1'; } catch {}
	for (const list of Array.from(document.querySelectorAll('.tradeoffer_item_list'))) {
		const groups = new Map<string, HTMLElement[]>();
		for (const item of Array.from(list.querySelectorAll<HTMLElement>(':scope > .trade_item'))) {
			const id = item.getAttribute('data-economy-item');
			// money carries its own amount
			if (off || !id || item.querySelector('.item_currency_amount')) continue;
			const key = `${id}|${item.classList.contains('missing')}`;
			const group = groups.get(key);
			if (group) group.push(item);
			else groups.set(key, [item]);
		}
		for (const [first, ...others] of groups.values()) {
			for (const other of others) other.classList.add('o2stack-dup');
			if (!others.length || first.querySelector(':scope > .o2stack-count')) continue;
			const badge = document.createElement('div');
			badge.className = 'o2stack-badge o2stack-count';
			badge.textContent = String(others.length + 1);
			first.appendChild(badge);
		}
	}
}

// ---- the value of an inventory -----------------------------------------------------------------------------
// On an inventory page: every marketable item of the open game with Steam's lowest listing, dearest first, and
// what to list one at. Only a suggestion: selling is still done with Steam's own Sell button.

function isInventoryPage() {
	return location.hostname.endsWith('steamcommunity.com') && /^\/(id|profiles)\/[^/]+\/inventory/.test(location.pathname);
}

interface Owned {
	rgItem: any;
	name: string;
	count: number;
}

async function loadOwned(owner: string, appid: number, context: string): Promise<Owned[]> {
	const kinds = new Map<string, Owned>();
	let start = '';
	// 2000 at a time; the limit on pages only stops a reply that never ends
	for (let page = 0; page < 20; page++) {
		const response = await fetch(`/inventory/${owner}/${appid}/${context}?l=english&count=2000${start ? `&start_assetid=${start}` : ''}`);
		if (!response.ok) throw new Error(response.status === 429 ? 'Steam says too many requests, try again in a few minutes' : `Steam answered ${response.status} (is the inventory private?)`);
		const data = await response.json();
		const descriptions = new Map<string, any>((data?.descriptions ?? []).map((d: any) => [`${d.classid}_${d.instanceid ?? 0}`, d]));
		for (const asset of data?.assets ?? []) {
			const d = descriptions.get(`${asset.classid}_${asset.instanceid ?? 0}`);
			if (!d?.marketable || !d.market_hash_name) continue;
			const kind = kinds.get(d.market_hash_name) ?? { rgItem: { ...d, appid }, name: String(d.market_name ?? d.name), count: 0 };
			kind.count += Number(asset.amount) || 1;
			kinds.set(d.market_hash_name, kind);
		}
		if (!data?.more_items) break;
		start = String(data.last_assetid);
	}
	return [...kinds.values()].sort((a, b) => b.count - a.count);
}

// The seller's part, worked out by Steam's own script on the page: Steam and the game each take a percentage but never less
// than a smallest amount, which is most of the price of a cheap item. The amounts are in hundredths (0.12 SR = 12).
const SMALLEST: Record<number, number> = { 31: 4, 32: 4 };

function sellAdvice(lowest: string): string {
	if (typeof W.GetItemPriceFromTotal !== 'function') return '';
	const own = W.g_rgWalletInfo;
	const wallet = Number(own?.wallet_currency) === currency() && own?.wallet_market_minimum ? own : { wallet_market_minimum: SMALLEST[currency()] ?? 1 };
	const smallest = Number(wallet.wallet_market_minimum) || 1;
	const list = Math.max(Math.round(priceNumber(lowest) * 100) - (Number(wallet.wallet_currency_increment) || 1), smallest * 3);
	return `list at ${money(list / 100, lowest)} → you get ≈ ${money(W.GetItemPriceFromTotal(list, wallet) / 100, lowest)}`;
}

const VALUE_CSS = `
#o2val { margin: 8px 0; font-size: 13px;
	--v-bg: var(--o2-bg, var(--vhs-panel, var(--GreenBG, var(--main-background, #1b2838))));
	--v-text: var(--o2-fg, var(--vhs-ink, var(--OffWhite, #dfe3e6)));
	--v-accent: var(--o2-fg, var(--vhs-acc, var(--Maize, #66c0f4)));
	color: var(--v-text); }
#o2val button, #o2val select { cursor: pointer; padding: 6px 12px; margin-right: 8px; background: var(--v-bg); color: var(--v-text); border: 1px solid color-mix(in srgb, var(--v-text) 35%, transparent); font: inherit; }
#o2val-box { display: none; margin-top: 8px; background: var(--v-bg); border: 1px solid color-mix(in srgb, var(--v-text) 35%, transparent); }
#o2val-box.on { display: block; }
#o2val-head { padding: 8px 10px; font-weight: 700; color: var(--v-accent); }
#o2val-rows { max-height: 360px; overflow-y: auto; }
.o2val-row { display: flex; gap: 10px; padding: 5px 10px; border-top: 1px solid color-mix(in srgb, var(--v-text) 14%, transparent); }
.o2val-row span:first-child { flex: 1; min-width: 0; }
.o2val-row small { display: block; opacity: .65; }
`;

function mountValue() {
	if (document.getElementById('o2val')) return true;
	const place = document.getElementById('inventories');
	if (!place || !W.g_ActiveInventory) return false;
	const style = document.createElement('style');
	style.textContent = VALUE_CSS;
	document.head.appendChild(style);

	const make = (tag: string, id: string, parent: HTMLElement, text = '') => {
		const el = document.createElement(tag);
		el.id = id;
		el.textContent = text;
		parent.appendChild(el);
		return el;
	};
	const root = document.createElement('div');
	root.id = 'o2val';
	place.parentElement!.insertBefore(root, place);
	const button = make('button', 'o2val-toggle', root, 'Inventory value') as HTMLButtonElement;
	button.type = 'button';
	const select = make('select', 'o2val-currency', root) as HTMLSelectElement;
	for (const [id, code] of CURRENCIES) select.add(new Option(code, String(id)));
	select.value = String(currency());
	const box = make('div', 'o2val-box', root);
	const head = make('div', 'o2val-head', box);
	const rows = make('div', 'o2val-rows', box);

	let owned: Owned[] = [];
	let shown = ''; // which game is listed
	let drawn = '';

	const draw = () => {
		if (!box.classList.contains('on') || !owned.length) return;
		const priced = owned.map((kind) => ({ kind, price: priceOf(kind.rgItem) }));
		const signature = `${shown}|${priceVersion}|${currency()}`;
		if (signature === drawn) return;
		drawn = signature;
		const worth = (p?: string) => (p ? priceNumber(p) : -1);
		priced.sort((a, b) => worth(b.price) * b.kind.count - worth(a.price) * a.kind.count);
		let total = 0;
		let sample = '';
		let waiting = 0;
		for (const { kind, price } of priced) {
			if (price === undefined) waiting++;
			else if (price) {
				total += priceNumber(price) * kind.count;
				sample = price;
			}
		}
		const items = owned.reduce((sum, kind) => sum + kind.count, 0);
		head.textContent = `${sample ? `≈ ${money(total, sample)}` : '—'} · ${items} marketable items, ${owned.length} kinds${waiting ? ` · still asking about ${waiting}` : ''}`;
		rows.textContent = '';
		for (const { kind, price } of priced) {
			const row = make('div', '', rows);
			row.className = 'o2val-row';
			const name = make('span', '', row, `${kind.count} × ${kind.name}`);
			if (price) make('small', '', name, sellAdvice(price));
			make('span', '', row, price === undefined ? '…' : price ? money(priceNumber(price) * kind.count, price) : 'no price');
		}
	};

	const load = async () => {
		const inventory = W.g_ActiveInventory;
		const owner = String(inventory?.m_owner?.strSteamId ?? inventory?.owner?.strSteamId ?? W.g_ActiveUser?.strSteamId ?? '');
		const appid = Number(inventory?.appid ?? inventory?.m_appid);
		const context = String(inventory?.contextid ?? inventory?.m_contextid ?? '');
		// "0" is Steam's tab for all of a game's contexts at once; games keep their items in 2, Steam itself in 6
		const real = context && context !== '0' ? context : appid === 753 ? '6' : '2';
		const key = `${owner}|${appid}|${real}`;
		if (!owner || !appid || key === shown) return;
		shown = key;
		drawn = '';
		owned = [];
		priceQueue.length = 0;
		rows.textContent = '';
		head.textContent = 'Reading the inventory…';
		try {
			const found = await loadOwned(owner, appid, real);
			if (shown !== key) return;
			owned = found;
			if (!owned.length) head.textContent = 'Nothing here can be sold on the market.';
			draw();
		} catch (e: any) {
			head.textContent = String(e?.message ?? e);
			shown = '';
			box.dataset.failed = '1';
		}
	};

	button.addEventListener('click', () => {
		const on = !box.classList.contains('on');
		box.classList.toggle('on', on);
		delete box.dataset.failed;
		if (!on) {
			priceQueue.length = 0;
			drawn = '';
		} else {
			void load();
			draw();
		}
	});
	select.addEventListener('change', () => {
		try { localStorage.setItem('o2price-currency', select.value); } catch {}
		priceQueue.length = 0;
		draw();
	});
	setInterval(() => {
		if (!box.classList.contains('on') || box.dataset.failed) return;
		void load(); // the open game may have been changed
		draw();
	}, 1500);
	return true;
}

export default async function WebkitMain() {
	const offers = isOffersPage();
	const owned = isInventoryPage();
	if (!offers && !owned && !isTradeOfferPage()) return;
	// it can arrive twice in a window that also loads plugins the usual way
	if (W.__o2trade) return;
	W.__o2trade = true;
	console.log('[o2 trade] loaded');
	if (owned) {
		const wait = setInterval(() => { if (mountValue()) clearInterval(wait); }, 700);
		return;
	}
	if (offers) document.body.classList.add('o2t-offers');
	injectStyles();
	followTheme();
	setInterval(followTheme, 1500);
	watchDescriptions();
	if (offers) {
		stackLists();
		setInterval(() => { stackLists(); watchDescriptions(); }, 1500);
		return;
	}
	let tries = 0;
	// a big inventory can take minutes to arrive, so this never gives up; it only says once that it is still waiting
	const wait = setInterval(() => {
		if (!pageReady()) {
			if (++tries === 60) console.log(`[o2 trade] still waiting: inventory=${!!W.g_ActiveInventory} move=${!!W.MoveItemToTrade} user=${!!W.UserYou} box=${!!document.getElementById('inventories')}`);
			return;
		}
		clearInterval(wait);
		watchDescriptions();
		mount();
		console.log('[o2 trade] ready');
	}, 500);
}
