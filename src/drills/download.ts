/** Offer a file to the user. */
export function download(name: string, file: Blob): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const datedName = (what: string): string => `${what}-${new Date().toISOString().slice(0, 10)}.json`
