const MAX_PIXELS = 4_000_000
export const MAX_FILES = 4
/** Muss unter der Grenze in supabase/functions/scan-stock/handler.ts bleiben. */
const MAX_BASE64 = 12_000_000

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Verkleinert Fotos vor dem Hochladen. Dabei gehen auch Ort und andere Angaben zur Aufnahme verloren. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (image.width * image.height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/jpeg', 0.85),
  )
}

/** Fehlertexte sind für die Anzeige gedacht. */
export async function prepareFiles(files: File[]): Promise<{ mimeType: string; data: string }[]> {
  if (files.length > MAX_FILES) throw new Error(`Wähle höchstens ${MAX_FILES} Dateien auf einmal.`)
  const prepared = []
  for (const file of files) {
    const isPdf = file.type === 'application/pdf'
    const blob = isPdf
      ? file
      : await shrink(file).catch(() => {
          throw new Error(`„${file.name}“ lässt sich nicht öffnen. Nimm ein Foto als JPEG oder PNG.`)
        })
    prepared.push({ mimeType: isPdf ? 'application/pdf' : 'image/jpeg', data: await toBase64(blob) })
  }
  if (prepared.reduce((sum, file) => sum + file.data.length, 0) > MAX_BASE64) {
    throw new Error('Die Dateien sind zusammen zu groß. Wähle weniger auf einmal.')
  }
  return prepared
}
