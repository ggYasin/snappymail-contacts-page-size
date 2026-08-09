((rl, ko) => {
	'use strict';

	const
		TEMPLATE_ID = 'PopupsContacts',
		ACTION = 'Contacts',
		DELETE_ACTION = 'ContactsDelete',
		CORE_PAGE_SIZE = 50,
		DEFAULT_PAGE_SIZE = 50,
		PAGE_SIZES = Object.freeze([25, 50, 100, 250, 500, 1000]),
		enhancedViews = new WeakSet();

	if (!rl || !ko) {
		console.warn('Contacts Page Size: SnappyMail frontend API is unavailable');
		return;
	}

	let warned = false;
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

	const paginatorItems = (currentPage, pageCount) => {
		pageCount = Math.max(1, Number(pageCount) || 1);
		currentPage = Math.min(pageCount, Math.max(1, Number(currentPage) || 1));

		if (pageCount < 2) {
			return [];
		}

		const pages = new Set([1, pageCount]);
		for (let page = currentPage - 2; page <= currentPage + 2; ++page) {
			if (0 < page && page <= pageCount) {
				pages.add(page);
			}
		}

		const result = [],
			language = document.documentElement.lang,
			sortedPages = Array.from(pages).sort((a, b) => a - b);
		let previous = 0;

		sortedPages.forEach(page => {
			if (previous && 1 < page - previous) {
				result.push({current: false, name: '…', title: '', value: 0});
			}
			const name = page.toLocaleString(language);
			result.push({
				current: page === currentPage,
				name: name,
				title: name,
				value: page
			});
			previous = page;
		});

		return result;
	};

	const enhanceView = view => {
		if (enhancedViews.has(view)) {
			return true;
		}

		const remote = rl.app?.Remote;
		if (
			TEMPLATE_ID !== view?.viewModelTemplateID
			|| 'function' !== typeof view.reloadContactList
			|| 'function' !== typeof view.contactsPage
			|| 'function' !== typeof view.contactsCount
			|| 'function' !== typeof view.search
			|| 'function' !== typeof view.modalVisible
			|| 'function' !== typeof remote?.request
		) {
			return false;
		}

		enhancedViews.add(view);
		view.contactsPageSize = ko.observable(DEFAULT_PAGE_SIZE);

		view.contactsPaginator?.dispose?.();
		view.contactsPaginator = ko.pureComputed(() => paginatorItems(
			view.contactsPage(),
			Math.ceil(view.contactsCount() / normalizePageSize(view.contactsPageSize()))
		));

		const coreReloadContactList = view.reloadContactList.bind(view);
		let previousSearch = view.search();

		view.reloadContactList = (dropPagePosition = false) => {
			const currentSearch = view.search(),
				resetPage = dropPagePosition || currentSearch !== previousSearch,
				coreRequest = remote.request;

			previousSearch = currentSearch;

			const adaptedRequest = function (action, callback, parameters, ...rest) {
				if (ACTION === action && parameters) {
					const pageSize = normalizePageSize(view.contactsPageSize()),
						page = Math.max(1, Number(view.contactsPage()) || 1);
					parameters = Object.assign({}, parameters, {
						Offset: (page - 1) * pageSize,
						Limit: pageSize
					});
				}
				return coreRequest.call(this, action, callback, parameters, ...rest);
			};

			remote.request = adaptedRequest;
			try {
				return coreReloadContactList(resetPage);
			} finally {
				if (adaptedRequest === remote.request) {
					remote.request = coreRequest;
				}
			}
		};

		// Core decides whether deletion emptied the last page using 50 rows. Adapt
		// the count seen by that callback so the decision matches the chosen size.
		if ('function' === typeof view.deleteCommand && view.deleteCommand.canExecute) {
			const coreDeleteCommand = view.deleteCommand;
			const adaptedDeleteCommand = (...args) => {
				const coreRequest = remote.request;

				const adaptedRequest = function (action, callback, parameters, ...rest) {
					if (DELETE_ACTION === action && 'function' === typeof callback) {
						const deletedCount = String(parameters?.uids || '')
							.split(',')
							.filter(Boolean).length,
							coreCallback = callback;

						callback = function (error, ...callbackArgs) {
							if (error || !deletedCount) {
								return coreCallback.call(this, error, ...callbackArgs);
							}

							const actualCount = Math.max(0, Number(view.contactsCount()) || 0),
								pageSize = normalizePageSize(view.contactsPageSize()),
								remainingCount = Math.max(0, actualCount - deletedCount),
								remainingPages = Math.max(1, Math.ceil(remainingCount / pageSize)),
								adaptedCount = remainingPages * CORE_PAGE_SIZE + deletedCount;

							view.contactsCount(adaptedCount);
							try {
								return coreCallback.call(this, error, ...callbackArgs);
							} finally {
								view.contactsCount(actualCount);
							}
						};
					}
					return coreRequest.call(this, action, callback, parameters, ...rest);
				};

				remote.request = adaptedRequest;
				try {
					return coreDeleteCommand(...args);
				} finally {
					if (adaptedRequest === remote.request) {
						remote.request = coreRequest;
					}
				}
			};

			adaptedDeleteCommand.canExecute = coreDeleteCommand.canExecute;
			view.deleteCommand = adaptedDeleteCommand;
		}

		view.contactsPageSize.subscribe(value => {
			const normalized = normalizePageSize(value);
			if (normalized !== value) {
				view.contactsPageSize(normalized);
				return;
			}
			view.modalVisible() && view.reloadContactList(true);
		});

		// Recover if deleting the final contact leaves the selected page empty.
		if ('function' === typeof view.contacts && 'function' === typeof view.contacts.loading) {
			let recoveryPending = false;
			const recoverEmptyPage = () => {
				if (
					!recoveryPending
					&& view.modalVisible()
					&& !view.contacts.loading()
					&& !view.contacts().length
					&& 1 < view.contactsPage()
				) {
					recoveryPending = true;
					view.contactsPage(view.contactsPage() - 1);
					view.reloadContactList();
				}
			};

			view.contacts.subscribe(contacts => {
				if (contacts.length) {
					recoveryPending = false;
				} else {
					setTimeout(recoverEmptyPage, 250);
				}
			});
			view.contacts.loading.subscribe(loading => !loading && recoverEmptyPage());
			view.modalVisible.subscribe(visible => visible || (recoveryPending = false));
		}

		return true;
	};

	const addSelector = view => {
		const footer = view.viewModelDom?.querySelector('.b-list-footer-toolbar'),
			pager = footer?.querySelector('.footer-pager');

		if (!footer || !pager || footer.querySelector('.contacts-page-size-select')) {
			return !!footer;
		}

		const select = document.createElement('select'),
			label = rl.i18n?.('CONTACTS_PAGE_SIZE/LABEL_PER_PAGE') || 'Contacts per page';

		select.className = 'contacts-page-size-select';
		select.title = label;
		select.setAttribute('aria-label', label);
		PAGE_SIZES.forEach(pageSize => select.add(new Option(pageSize, pageSize)));
		select.value = String(view.contactsPageSize());
		select.addEventListener('change', () => view.contactsPageSize(
			normalizePageSize(select.value)
		));

		footer.insertBefore(select, pager);
		return true;
	};

	addEventListener('rl-view-model.create', event => {
		if (TEMPLATE_ID === event.detail?.viewModelTemplateID) {
			enhanceView(event.detail);
		}
	});

	addEventListener('rl-view-model', event => {
		if (TEMPLATE_ID === event.detail?.viewModelTemplateID) {
			if (enhanceView(event.detail)) {
				addSelector(event.detail) || warn('the contacts footer was not found');
			} else {
				warn('the contacts view model is incompatible');
			}
		}
	});

})(window.rl, window.ko);
