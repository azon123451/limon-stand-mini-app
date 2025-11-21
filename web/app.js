const tg = window.Telegram && window.Telegram.WebApp;

const state = {
	catalog: null,
	cart: []
};

function money(v) {
	return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(v);
}

function findCartLineKey(productId, flavor) {
	return `${productId}::${flavor || ''}`;
}

function upsertCart(product, flavor) {
	const key = findCartLineKey(product.id, flavor);
	const existing = state.cart.find(i => i.key === key);
	if (existing) {
		existing.qty += 1;
	} else {
		state.cart.push({
			key,
			productId: product.id,
			title: product.title,
			price: product.price,
			flavor: flavor || null,
			qty: 1
		});
	}
	updateMainButton();
}

function cartTotals() {
	let qty = 0, sum = 0;
	for (const line of state.cart) {
		qty += line.qty;
		sum += line.qty * line.price;
	}
	return { qty, sum };
}

function updateMainButton() {
	if (!tg) return;
	const { qty, sum } = cartTotals();
	if (qty > 0) {
		tg.MainButton.setText(`Оформить (${qty}) · ${money(sum)}`);
		tg.MainButton.show();
	} else {
		tg.MainButton.hide();
	}
}

function openModal(nodeBuilder) {
	const modal = document.getElementById('modal');
	const body = document.getElementById('modal-body');
	body.innerHTML = '';
	body.appendChild(nodeBuilder());
	modal.classList.remove('hidden');
}
function closeModal() {
	document.getElementById('modal').classList.add('hidden');
}

function flavorSelector(product, onConfirm) {
	let selected = null;
	const container = document.createElement('div');
	container.innerHTML = `
		<h3 style="margin:4px 0 6px">${product.title}</h3>
		<div class="muted" style="font-size:13px">${money(product.price)}</div>
		<div class="flavors" id="flavor-list"></div>
		<button class="btn" id="confirm" disabled>Добавить в корзину</button>
	`;
	const list = container.querySelector('#flavor-list');
	for (const f of product.flavors) {
		const chip = document.createElement('div');
		chip.className = 'chip';
		chip.textContent = f;
		chip.onclick = () => {
			selected = f;
			for (const c of list.children) c.classList.remove('selected');
			chip.classList.add('selected');
			container.querySelector('#confirm').disabled = false;
		};
		list.appendChild(chip);
	}
	container.querySelector('#confirm').onclick = () => {
		onConfirm(selected);
		closeModal();
	};
	return container;
}

function productDetail(product) {
	const hasFlavors = Array.isArray(product.flavors) && product.flavors.length > 0;
	const wrapper = document.createElement('div');
	wrapper.className = 'product-detail';
	wrapper.innerHTML = `
		<img src="${product.image}" alt="">
		<div>
		  <h3 style="margin:4px 0 6px">${product.title}</h3>
		  <div class="muted" style="font-size:13px">${money(product.price)}</div>
		</div>
		<div id="flavor-slot"></div>
		<button class="btn" id="add">${hasFlavors ? 'Выбрать вкус' : 'Добавить в корзину'}</button>
	`;
	const flavorSlot = wrapper.querySelector('#flavor-slot');
	let pickedFlavor = null;
	if (hasFlavors) {
		const stub = document.createElement('div');
		stub.className = 'muted';
		stub.textContent = 'Выберите вкус при добавлении';
		flavorSlot.appendChild(stub);
	}
	wrapper.querySelector('#add').onclick = () => {
		if (hasFlavors) {
			openModal(() => flavorSelector(product, (flavor) => {
				pickedFlavor = flavor;
				upsertCart(product, pickedFlavor);
			}));
		} else {
			upsertCart(product, null);
			closeModal();
		}
	};
	return wrapper;
}

function renderProductCard(product) {
	const hasFlavors = Array.isArray(product.flavors) && product.flavors.length > 0;
	const el = document.createElement('div');
	el.className = 'product';
	el.innerHTML = `
		<img class="product-media" src="${product.image}" alt="">
		<div class="product-body">
			<h3 class="product-title">${product.title}</h3>
			<div class="product-price">${money(product.price)}</div>
			<div class="product-actions">
				<button class="btn">${hasFlavors ? 'Выбрать вкус' : 'Добавить'}</button>
			</div>
		</div>
	`;
	const openDetail = () => openModal(() => productDetail(product));
	el.querySelector('.product-media').onclick = openDetail;
	el.querySelector('.product-title').onclick = openDetail;
	el.querySelector('.btn').onclick = () => {
		if (hasFlavors) {
			openModal(() => flavorSelector(product, (flavor) => upsertCart(product, flavor)));
		} else {
			upsertCart(product, null);
		}
	};
	return el;
}

function renderCatalog() {
	const root = document.getElementById('categories');
	root.innerHTML = '';
	for (const cat of state.catalog.categories) {
		const block = document.createElement('section');
		block.className = 'category';
		const title = document.createElement('h2');
		title.className = 'category-title';
		title.textContent = cat.title;
		const grid = document.createElement('div');
		grid.className = 'products';
		for (const p of cat.products) {
			grid.appendChild(renderProductCard(p));
		}
		block.appendChild(title);
		block.appendChild(grid);
		root.appendChild(block);
	}
}

async function bootstrap() {
	document.getElementById('modal-close').onclick = closeModal;
	if (tg) {
		tg.MainButton.onClick(() => {
			const payload = {
				cart: state.cart,
				totals: cartTotals()
			};
			tg.sendData(JSON.stringify(payload));
		});
	}
	const res = await fetch('/static/catalog.json');
	state.catalog = await res.json();
	renderCatalog();
	updateMainButton();
}

bootstrap().catch(err => {
	console.error(err);
	alert('Ошибка загрузки магазина');
});


