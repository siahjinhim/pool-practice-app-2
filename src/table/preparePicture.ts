/** The longest side of a saved picture, in pixels. */
const LONGEST_SIDE = 1600
const LARGEST_FILE = 60 * 1024 * 1024

export type PreparedPicture = { picture: Blob; width: number; height: number }

/** Open a photo the right way up. Throws a readable error for anything that is not a usable picture. */
async function openPicture(file: Blob): Promise<HTMLCanvasElement> {
  if (file.size > LARGEST_FILE) throw new Error("That picture is larger than 60 MB. Choose a smaller one.")
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  } catch (cause) {
    throw new Error("That file could not be opened as a picture. Try a JPEG or PNG.", { cause })
  }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext("2d")
  if (!context) throw new Error("This browser could not open the picture.")
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

/**
 * Shrink a picture and draw it afresh. Only the pixels are kept, so location,
 * camera details and other hidden data are gone.
 */
export async function preparePicture(file: Blob): Promise<PreparedPicture> {
  const canvas = await openPicture(file)
  const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82))
  if (!picture) throw new Error("This browser could not save the picture.")
  return { picture, width: canvas.width, height: canvas.height }
}
