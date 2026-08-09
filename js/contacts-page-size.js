((rl, ko) => {
	'use strict';

	const
		TEMPLATE_ID = 'PopupsContacts',
		ACTION = 'Contacts',
		DELETE_ACTION = 'ContactsDelete',
		CORE_PAGE_SIZE = 50,
		DEFAULT_PAGE_SIZE = 50,
		PAGE_SIZES = Object.freeze([25, 50, 100, 250, 500, 1000]);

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

	const template = document.getElementById(TEMPLATE_ID),
		footer = template?.content?.querySelector('.b-list-footer-toolbar');

	if (!footer) {
		warn(`${TEMPLATE_ID} template was not found`);
		return;
	}

	if (!footer.querySelector('.contacts-page-size-control')) {
		const control = document.createElement('label');
		control.className = 'contacts-page-size-control';
		control.innerHTML = `
			<span data-i18n="CONTACTS_PAGE_SIZE/LABEL_PER_PAGE"></span>
			<select data-bind="options: contactsPageSizeOptions, value: contactsPageSize"
				data-i18n="[aria-label]CONTACTS_PAGE_SIZE/LABEL_PER_PAGE"></select>`;
		footer.prepend(control);
	}

	addEventListener('rl-view-model.create', event => {
		const view = event.detail;
		if (TEMPLATE_ID !== view?.viewModelTemplateID) {
			return;
		}

		if (
			'function' !== typeof view.reloadContactList
			|| 'function' !== typeof view.contactsPage
			|| 'function' !== typeof view.contactsCount
			|| 'function' !== typeof view.search
			|| 'function' !== typeof view.contacts
			|| 'function' !== typeof rl.app?.Remote?.request
		) {
			warn('the contacts view model is incompatible');
			return;
		}

		view.contactsPageSizeOptions = PAGE_SIZES;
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
				remote = rl.app.Remote,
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

		// Core decides whether deletion emptied the last page using its hardcoded
		// page size. Briefly adapt the count seen by that callback so its existing
		// page-decrement behavior remains correct for every selectable size.
		if ('function' === typeof view.deleteCommand && view.deleteCommand.canExecute) {
			const coreDeleteCommand = view.deleteCommand;
			const adaptedDeleteCommand = (...args) => {
				const remote = rl.app.Remote,
					coreRequest = remote.request;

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

		// The core deletion calculation still assumes 50 rows. If the final row on
		// a larger page is deleted, recover from the now-empty page automatically.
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
	});

})(window.rl, window.ko);
