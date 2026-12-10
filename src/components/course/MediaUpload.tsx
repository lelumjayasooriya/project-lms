import { useRef, useState } from 'react'
import { cloudinaryConfigured, uploadToCloudinary } from '../../lib/cloudinary'
import { cn } from '../../lib/utils'
import { Button, Input } from '../ui'
import { Icon } from '../ui/Icon'

/**
 * Dual-mode media field: upload a file to Cloudinary, or paste a URL. Pasting
 * always works, so the builder stays usable even before an unsigned upload
 * preset exists.
 */
export function MediaUpload({
  value,
  onChange,
  kind = 'image',
  label,
  hint,
}: {
  value: string
  onChange: (url: string) => void
  kind?: 'image' | 'video' | 'file'
  label: string
  hint?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'upload' | 'url'>('upload')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError('')
    setProgress(0)
    try {
      const result = await uploadToCloudinary(file, kind === 'file' ? 'raw' : kind, setProgress)
      onChange(result.url)
    } catch (e) {
      // Operator detail (usually a missing unsigned upload preset) goes to the
      // console; the instructor just needs a way forward.
      console.error('Media upload failed:', e)
      setError('Upload failed — paste a link instead, or try again later.')
    } finally {
      setProgress(null)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-ink">{label}</span>
        <div className="flex gap-1 rounded-lg bg-paper-sunk p-0.5">
          {(['upload', 'url'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition-colors',
                mode === m ? 'bg-white text-ink shadow-sm' : 'text-zinc-500 hover:text-ink',
              )}
            >
              {m === 'url' ? 'Paste link' : 'Upload'}
            </button>
          ))}
        </div>
      </div>

      {value && (
        <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-paper-sunk">
          {kind === 'image' ? (
            <img src={value} alt="" className="aspect-video w-full object-cover" />
          ) : kind === 'file' ? (
            <a
              href={value}
              target="_blank"
              rel="noreferrer noopener"
              className="block truncate py-3 pl-4 pr-12 text-sm font-semibold text-brand hover:underline"
            >
              {value}
            </a>
          ) : value.includes('res.cloudinary.com') ? (
            <video src={value} controls className="aspect-video w-full bg-black" />
          ) : (
            <div className="flex aspect-video w-full items-center justify-center bg-ink text-sm text-zinc-400">
              <span className="max-w-full truncate px-4">{value}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Remove media"
            className="absolute right-2 top-2 rounded-full bg-ink/80 p-1.5 text-white transition-colors hover:bg-brand"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      {mode === 'url' ? (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            kind === 'video'
              ? 'https://www.youtube.com/watch?v=… or any video URL'
              : kind === 'file'
                ? 'https://…'
                : 'https://…/image.jpg'
          }
        />
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept={kind === 'file' ? undefined : `${kind}/*`}
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />

          {progress !== null ? (
            <div className="rounded-xl border border-zinc-200 p-3">
              <div className="h-2 overflow-hidden rounded-full bg-paper-sunk">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-zinc-500">Uploading… {progress}%</p>
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => inputRef.current?.click()}
            >
              <Icon name={kind === 'image' ? 'image' : kind === 'file' ? 'file' : 'play'} size={15} />
              Choose {kind === 'image' ? 'an image' : kind === 'file' ? 'a file' : 'a video'}
            </Button>
          )}
        </>
      )}

      {!cloudinaryConfigured && mode === 'upload' && (
        <p className="text-xs text-zinc-500">File uploads are not available — paste a link instead.</p>
      )}
      {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-xs font-medium text-brand">{error}</p>}
    </div>
  )
}
