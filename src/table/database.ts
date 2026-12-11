/** A thin layer over IndexedDB, the browser's own storage. */
const NAME = "pool-practice"
const VERSION = 1
export type StoreName = "drills" | "attempts" | "images" | "layouts" | "settings"

let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of ["drills", "attempts", "images", "layouts"]) db.createObjectStore(store, { keyPath: "id" })
      db.createObjectStore("settings")
    }
    request.onsuccess = () => {
      // Let another tab upgrade the database instead of blocking it.
      request.result.onversionchange = () => {
        request.result.close()
        opening = null
      }
      resolve(request.result)
    }
    request.onerror = () => {
      opening = null
      reject(storageError(request.error))
    }
  })
  return opening
}

function storageError(cause: DOMException | null): Error {
  if (cause?.name === "QuotaExceededError") {
    return new Error("This device has run out of storage space for the app. Remove some pictures and try again.", { cause })
  }
  return new Error("The browser could not save or read data. Private browsing can cause this.", { cause })
}

/** Run one all-or-nothing change or read across the named stores. */
export async function transact<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (store: (name: StoreName) => IDBObjectStore) => IDBRequest<T> | undefined,
): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(stores, mode)
    const request = work((name) => transaction.objectStore(name))
    transaction.oncomplete = () => resolve(request?.result as T)
    transaction.onerror = () => reject(storageError(transaction.error))
    transaction.onabort = () => reject(storageError(transaction.error))
  })
}

export const readAll = (store: StoreName): Promise<unknown[]> =>
  transact<unknown[]>([store], "readonly", (s) => s(store).getAll())

export async function write(store: StoreName, value: unknown, key?: string): Promise<void> {
  await transact([store], "readwrite", (s) => s(store).put(value, key))
}

export async function remove(store: StoreName, key: string): Promise<void> {
  await transact([store], "readwrite", (s) => s(store).delete(key) as IDBRequest<unknown>)
}
