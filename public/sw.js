/* Only here so phones can show the area alert as a notification. It caches nothing. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then(async ([page]) => {
    if (!page) return self.clients.openWindow(url)
    await page.focus()
    return page.navigate(url)
  }))
})
