import notify from 'devextreme/ui/notify';

/** Shows a toast at the top centre of the page, like the rest of the app. */
export const notifyTop = (
    message: string,
    type: 'success' | 'error' | 'warning' | 'info' = 'info',
    time = 2500,
) => notify({ message, type, time, width: 400 }, { position: 'top center', direction: 'down-stack' });
