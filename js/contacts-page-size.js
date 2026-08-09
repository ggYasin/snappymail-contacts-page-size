((rl) => {
	'use strict';

	const
		TEMPLATE_ID = 'PopupsContacts',
		ACTION = 'Contacts',
		DELETE_ACTION = 'ContactsDelete',
		CORE_PAGE_SIZE = 50,
		DEFAULT_PAGE_SIZE = 50,
		PAGE_SIZES = Object.freeze([25, 50, 100, 250, 500, 1000]),
		preparedViews = new WeakSet();

	if (!rl || 'function' !== typeof rl.fetchJSON) {
		console.warn('Contacts Page Size: SnappyMail JSON transport is unavailable');
		return;
	}

	let selectedPageSize = DEFAULT_PAGE_SIZE,
		actualContactsCount = 0,
		contactsView = null,
		warned = false;

	const warn = message => {
		if (!warned) {
			warned = true;
			console.warn(`Contacts Page Size: ${message}; using SnappyMail defaults`);
		}
	};

	const normalizePageSize = value => {
		value = Number(value);
		return PAGE_SIZES.includes(value) ? value : DEFAULT_PAGE_SIZE;
	};

	// Remote/User/Fetch adds Action before it calls this transport. Adapt the
	// final request payload here so every core path (open, reopen, search and page
	// click) uses the selected size without replacing a view-model method.
	const coreFetchJSON = rl.fetchJSON;
	rl.fetchJSON = function (url, fetchOptions, parameters) {
		const action = parameters?.Action;

		if (ACTION === action) {
			const requestPageSize = selectedPageSize,
				coreOffset = Math.max(0, Number(parameters.Offset) || 0),
				pageIndex = Math.floor(coreOffset / CORE_PAGE_SIZE),
				adaptedParameters = Object.assign({}, parameters, {
					Offset: pageIndex * requestPageSize,
					Limit: requestPageSize
				});

			return coreFetchJSON.call(this, url, fetchOptions, adaptedParameters)
				.then(data => {
					if (ACTION === data?.Action && data.Result) {
						actualContactsCount = Math.max(0, Number(data.Result.Count) || 0);
						data = Object.assign({}, data, {
							Result: Object.assign({}, data.Result, {
								// Core divides Count by 50. Supply an equivalent count
								// that represents the correct number of selected-size pages.
								Count: Math.ceil(actualContactsCount / requestPageSize)
									* CORE_PAGE_SIZE
							})
						});
					}
					return data;
				});
		}

		if (DELETE_ACTION === action) {
			const deletedCount = String(parameters?.uids || '')
				.split(',')
				.filter(Boolean).length;

			return coreFetchJSON.call(this, url, fetchOptions, parameters)
				.then(data => {
					if (data?.Result && deletedCount && contactsView) {
						actualContactsCount = Math.max(0, actualContactsCount - deletedCount);
						const remainingPages = Math.max(1,
							Math.ceil(actualContactsCount / selectedPageSize));
						// Core subtracts deletedCount before dividing by 50.
						contactsView.contactsCount(
							remainingPages * CORE_PAGE_SIZE + deletedCount
						);
					}
					return data;
				});
		}

		return coreFetchJSON.call(this, url, fetchOptions, parameters);
	};

	const prepareView = view => {
		if (preparedViews.has(view)) {
			return true;
		}
		if (
			TEMPLATE_ID !== view?.viewModelTemplateID
			|| 'function' !== typeof view.reloadContactList
			|| 'function' !== typeof view.contactsPage
			|| 'function' !== typeof view.contactsCount
			|| 'function' !== typeof view.search
		) {
			return false;
		}

		preparedViews.add(view);
		contactsView = view;

		let previousSearch = view.search();
		view.search.subscribe(value => {
			if (value !== previousSearch) {
				previousSearch = value;
				if (1 !== view.contactsPage()) {
					// Core's own subscription has already requested the old page;
					// this second request aborts it and correctly starts at page 1.
					view.contactsPage(1);
					view.reloadContactList(true);
				}
			}
		});

		return true;
	};

	const addSelector = view => {
		const footer = view.viewModelDom?.querySelector('.b-list-footer-toolbar'),
			pager = footer?.querySelector('.footer-pager');

		if (!footer || !pager) {
			return false;
		}

		let select = footer.querySelector('.contacts-page-size-select');
		if (!select) {
			const label = rl.i18n?.('CONTACTS_PAGE_SIZE/LABEL_PER_PAGE')
				|| 'Contacts per page';

			select = document.createElement('select');
			select.className = 'contacts-page-size-select';
			select.title = label;
			select.setAttribute('aria-label', label);
			PAGE_SIZES.forEach(pageSize => select.add(new Option(pageSize, pageSize)));
			select.addEventListener('change', () => {
				selectedPageSize = normalizePageSize(select.value);
				select.value = String(selectedPageSize);
				view.contactsPage(1);
				view.reloadContactList(true);
			});
			footer.insertBefore(select, pager);
		}

		select.value = String(selectedPageSize);
		return true;
	};

	addEventListener('rl-view-model', event => {
		if (TEMPLATE_ID === event.detail?.viewModelTemplateID) {
			if (prepareView(event.detail)) {
				addSelector(event.detail) || warn('the contacts footer was not found');
			} else {
				warn('the contacts view model is incompatible');
			}
		}
	});

})(window.rl);
