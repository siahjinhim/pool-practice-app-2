/** A thin layer over IndexedDB, the browser's own storage. */
const NAME = "pool-practice"
const VERSION = 1
export type StoreName = "drills" | "attempts" | "images" | "layouts"

let opening: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const fail = (cause: DOMException | null): void => {
      opening = null
      reject(storageError(cause))
    }
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(NAME, VERSION)
    } catch (cause) {
      // Some browsers refuse at once when site data is blocked.
      fail(cause instanceof DOMException ? cause : null)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of ["drills", "attempts", "images", "layouts"]) db.createObjectStore(store, { keyPath: "id" })
    }
    request.onsuccess = () => {
      // A phone may close the connection while the app is in the background. Open a new one next time.
      request.result.onclose = () => {
        opening = null
      }
      // Let another tab upgrade the database instead of blocking it.
      request.result.onversionchange = () => {
        request.result.close()
        opening = null
      }
      resolve(request.result)
    }
    request.onerror = () => fail(request.error)
  })
  return opening
}

function storageError(cause: DOMException | null): Error {
  if (cause?.name === "QuotaExceededError") {
    return new Error("This device has run out of storage space for the app. Remove some pictures and try again.", { cause })
  }
  return new Error("The browser could not save or read data. Private browsing or blocked site data can cause this.", { cause })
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

export async function write(store: StoreName, value: unknown): Promise<void> {
  await transact([store], "readwrite", (s) => s(store).put(value))
}

export async function remove(store: StoreName, key: string): Promise<void> {
  await transact([store], "readwrite", (s) => s(store).delete(key) as IDBRequest<unknown>)
}
