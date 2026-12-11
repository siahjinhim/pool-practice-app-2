import { useEffect, useRef, useState } from "react"
import type { DrillImage } from "./model"
import { newId } from "../table/newId"
import { preparePicture } from "../table/preparePicture"
import type { DrillStore, ListedDrill } from "./store"

type Act = (work: () => Promise<void>) => Promise<boolean>

/** Extra reference pictures under the drawing. They never replace it. */
export function Pictures({ drill, store, act }: { drill: ListedDrill; store: DrillStore; act: Act }) {
  const file = useRef<HTMLInputElement>(null)
  const [images, setImages] = useState<DrillImage[]>([])
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let current = true
    store.listImages(drill.id).then(
      (found) => current && setImages(found.sort((a, b) => a.addedAt.localeCompare(b.addedAt))),
      () => current && setImages([]),
    )
    return () => {
      current = false
    }
  }, [store, drill.id, version])

  const change = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true)
    await act(work)
    setVersion((v) => v + 1)
    setBusy(false)
  }

  const add = (files: File[]): Promise<void> =>
    change(async () => {
      for (const chosen of files) {
        const { picture, width, height } = await preparePicture(chosen)
        await store.addImage({ id: newId(), drillId: drill.id, addedAt: new Date().toISOString(), width, height }, picture)
      }
    })

  if (!drill.mine && images.length === 0) return null
  return (
    <section className="pictures" aria-labelledby="pictures-title">
      <h2 id="pictures-title">Reference pictures</h2>
      {drill.mine && (
        <>
          <button type="button" disabled={busy} onClick={() => file.current?.click()}>
            {busy ? "Working…" : "Add a picture"}
          </button>
          <p className="hint">Pictures are shrunk, and location and camera details are removed.</p>
          <input
            ref={file}
            type="file"
            accept="image/*"
            multiple
            hidden
            aria-label="Picture to add"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ""
              if (files.length > 0) void add(files)
            }}
          />
        </>
      )}
      <div className="picture-grid">
        {images.map((image, i) => (
          <figure key={image.id}>
            <StoredPicture image={image} store={store} label={`Reference picture ${i + 1} for ${drill.name}`} />
            {drill.mine && (
              <button type="button" className="quiet" disabled={busy} onClick={() => void change(() => store.deleteImage(image))}>
                Remove picture {i + 1}
              </button>
            )}
          </figure>
        ))}
      </div>
    </section>
  )
}

function StoredPicture({ image, store, label }: { image: DrillImage; store: DrillStore; label: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    let made: string | null = null
    store.readImage(image).then(
      (blob) => {
        if (!current) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      },
      () => current && setFailed(true),
    )
    return () => {
      current = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [image, store])
  if (failed) return <p className="hint">This picture could not be loaded.</p>
  return url ? <img src={url} alt={label} width={image.width} height={image.height} /> : <p className="hint">Loading…</p>
}
