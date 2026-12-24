/* Whether the reader brought the focus somewhere with Tab. It also comes back by itself when a popover closes. */

let tabbed = false
window.addEventListener('keydown', (e) => { tabbed = e.key === 'Tab' }, true)
export const byTab = () => tabbed
