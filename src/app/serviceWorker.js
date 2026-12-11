/* Keeps a copy of the app on the device, so it opens without internet. The build fills in the two constants. */
const VERSION = "__VERSION__"
const FILES = __FILES__

// Other sites can share this address, so only touch caches for this folder.
const PREFIX = `pool-practice ${self.registration.scope} `
const CACHE = PREFIX + VERSION

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n)))),
  )
})

self.addEventListener("fetch", (e) => {
  const { request } = e
  // Club data and everything else from other addresses goes straight to the network.
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return
  const saved = (name) => caches.open(CACHE).then((cache) => cache.match(name, { ignoreSearch: true, ignoreVary: true }))
  if (request.mode === "navigate") {
    // The newest page when online, the saved one when not.
    e.respondWith(fetch(request).catch(async () => (await saved("./")) ?? Response.error()))
  } else {
    e.respondWith(saved(request).then((found) => found ?? fetch(request)))
  }
})
