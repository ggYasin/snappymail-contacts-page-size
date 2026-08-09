# SnappyMail Contacts Page Size

A [SnappyMail](https://snappymail.eu/) plugin that lets users **choose how many
contacts are shown on each page of the contacts popup.**

SnappyMail normally requests 50 contacts at a time, and that number is hardcoded
in the frontend rather than exposed in Admin settings. This plugin adds a compact
page-size selector beside the existing paginator, without modifying SnappyMail core
files.

## How it works

When SnappyMail creates the contacts popup (`dialog#V-PopupsContacts`), the plugin:

1. **Adds a page-size selector** beside the pagination links, with choices for 25,
   50, 100, 250, 500, or 1000 contacts.
2. **Updates the paginator** using the selected size and the total contact count.
3. **Adjusts the existing `Contacts` request** so its `Offset` and `Limit` match the
   selected page and page size.

No new endpoint is introduced. SnappyMail's existing backend already accepts
`Offset` and `Limit`; the plugin only changes the values sent by the contacts popup.

For example, page 2 with 250 contacts per page sends:

```json
{
  "Offset": 250,
  "Limit": 250,
  "Search": "",
  "Action": "Contacts"
}
```

Changing the size or starting a new search returns the list to page 1.

## Requirements

- SnappyMail **2.27.0+**
- Contacts enabled and backed by a configured database in **Admin → Contacts**
- A modern browser supported by SnappyMail

The plugin targets the contacts popup used both from the address-book button and
from the compose window's contact picker.

## Installation

```bash
cd /path/to/snappymail/plugins        # the dir that contains e.g. mailbox-detect/
git clone https://github.com/ggYasin/snappymail-contacts-page-size.git contacts-page-size
```

Or download and drop the folder in as `contacts-page-size/`. Then:

1. **Admin → Extensions** → enable **Contacts Page Size**.
2. Refresh SnappyMail in the browser.
3. Open **Contacts** and use the page-size selector beside the paginator.

The plugin folder may need to be owned by the web-server user (match the other
plugins).

## Page sizes

| Value | Notes |
| ---: | --- |
| **25** | Smaller responses and less browser work. |
| **50** | Default; matches SnappyMail's native behavior. |
| **100** | A practical larger view for most address books. |
| **250** | Fewer pages, with a larger response and DOM. |
| **500** | Intended for fast servers and modern client devices. |
| **1000** | Maximum; useful for large directories but potentially expensive. |

The selection lasts for the current SnappyMail page only. Closing and reopening
Contacts keeps it, while refreshing the browser resets it to **50**. Nothing is
stored in the user's account, browser storage, or Admin configuration.

## Notes & limitations

- **Large pages cost more.** A page of 500 or 1000 contacts increases database work,
  JSON response size, browser memory use, and the number of rendered DOM elements.
- **Popup list only.** This changes pagination in the contacts popup; it does not
  change recipient autocomplete's separate suggestions limit.
- **No core modifications.** The plugin uses SnappyMail's frontend view-model hook
  and existing JSON endpoint, so upgrades do not overwrite it.
- **Internal UI dependency.** The plugin depends on the `PopupsContacts` view model
  and its public runtime properties. If a future SnappyMail release changes that
  interface, the plugin logs a warning and leaves the native 50-item behavior intact.
- **Search starts at page 1.** This also avoids empty results when searching while a
  later contacts page is selected.

## Troubleshooting

- If the selector is missing, confirm the plugin is enabled and force-refresh the
  browser so SnappyMail reloads its compiled plugin assets.
- In browser developer tools, filter Network requests for `Action: Contacts` and
  check that `Limit` matches the selected value.
- Check the browser console for messages beginning with `Contacts Page Size:` if a
  SnappyMail upgrade changes the contacts view.

## License

MIT © Yasin Fadaee — see [LICENSE](LICENSE).
