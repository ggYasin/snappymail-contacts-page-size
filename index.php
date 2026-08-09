<?php

/**
 * Contacts Page Size — SnappyMail plugin
 *
 * Adds a per-page selector to SnappyMail's contacts popup. The selected value
 * controls the existing Contacts JSON request for the lifetime of the current
 * browser page; no account setting or server-side preference is stored.
 *
 * @author  Yasin Fadaee
 * @license MIT
 */
class ContactsPageSizePlugin extends \RainLoop\Plugins\AbstractPlugin
{
	const
		NAME        = 'Contacts Page Size',
		AUTHOR      = 'Yasin Fadaee',
		URL         = 'https://github.com/ggYasin/snappymail-contacts-page-size',
		VERSION     = '1.2',
		RELEASE     = '2026-08-09',
		REQUIRED    = '2.27.0',
		CATEGORY    = 'Contacts',
		LICENSE     = 'MIT',
		DESCRIPTION = 'Choose how many contacts are shown on each page of the contacts popup';

	public function Init() : void
	{
		$this->UseLangs(true);
		$this->addJs('js/contacts-page-size.js');
		$this->addCss('style.css');
	}
}
