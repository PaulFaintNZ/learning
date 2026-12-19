import { alert, confirm } from 'devextreme/ui/dialog';

// DevExtreme dialogs render their message as HTML, so text that includes
// names typed by users is escaped; line breaks are kept.
const toHtml = (text: string): string => text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>');

/** Asks the user to confirm, in a DevExtreme dialog. Resolves true on Yes. */
export const confirmDialog = (message: string, title = 'Please confirm'): Promise<boolean> =>
    confirm(toHtml(message), title);

/** Tells the user something, in a DevExtreme dialog. */
export const alertDialog = (message: string, title = 'Vending Direct Learning'): Promise<void> =>
    alert(toHtml(message), title);
