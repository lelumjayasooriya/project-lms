/**
 * Cloudinary uploads run *unsigned* from the browser. An API secret can never
 * be shipped to a client, so uploads are authorised by an upload preset that
 * you create in the Cloudinary console (Settings → Upload → Upload presets)
 * with signing mode set to "Unsigned".
 */

/**
 * Both values come from .env (see .env.example). Leaving them unset is
 * supported: `cloudinaryConfigured` goes false and every media field falls
 * back to paste-a-URL mode instead of uploads.
 */
const CLOUD_NAME: string = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? ''
const UPLOAD_PRESET: string = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? ''

export const cloudinaryConfigured = Boolean(CLOUD_NAME && UPLOAD_PRESET)

export interface UploadResult {
  url: string
  publicId: string
  duration?: number
  width?: number
  height?: number
}

type Kind = 'image' | 'video' | 'raw'

export async function uploadToCloudinary(
  file: File,
  kind: Kind = 'image',
  onProgress?: (percent: number) => void,
): Promise<UploadResult> {
  if (!cloudinaryConfigured) {
    throw new Error('File uploads are not configured on this deployment')
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${kind}/upload`
  const form = new FormData()
  form.append('file', file)
  form.append('upload_preset', UPLOAD_PRESET)

  // XHR rather than fetch: fetch cannot report upload progress.
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', endpoint)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const data = JSON.parse(xhr.responseText)
        resolve({
          url: data.secure_url,
          publicId: data.public_id,
          duration: data.duration,
          width: data.width,
          height: data.height,
        })
      } else {
        let detail = `Upload failed (${xhr.status})`
        try {
          detail = JSON.parse(xhr.responseText).error?.message ?? detail
        } catch {
          /* keep the status-code message */
        }
        reject(new Error(detail))
      }
    }

    xhr.onerror = () => reject(new Error('Network error while uploading'))
    xhr.send(form)
  })
}

/**
 * Rewrites a Cloudinary delivery URL to request a resized, auto-format,
 * auto-quality variant. Non-Cloudinary URLs pass through untouched.
 */
export function cldThumb(url: string | undefined, width = 640): string {
  if (!url) return ''
  if (!url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url
  return url.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`)
}

/** Normalises YouTube/Vimeo watch URLs into embeddable player URLs. */
export function toEmbedUrl(raw: string): string {
  if (!raw) return ''
  try {
    const url = new URL(raw)
    const host = url.hostname.replace(/^www\./, '')

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const id = url.searchParams.get('v')
      if (id) return `https://www.youtube.com/embed/${id}`
      if (url.pathname.startsWith('/embed/')) return raw
    }
    if (host === 'youtu.be') {
      return `https://www.youtube.com/embed${url.pathname}`
    }
    if (host === 'vimeo.com') {
      return `https://player.vimeo.com/video${url.pathname}`
    }
    return raw
  } catch {
    return raw
  }
}
