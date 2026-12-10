import { useEffect, useRef, type RefObject } from 'react'
import type { Lecture } from '../../lib/types'
import { toEmbedUrl } from '../../lib/cloudinary'
import { Icon } from '../ui/Icon'

/**
 * Renders whichever media a lecture carries. Only uploaded video can report
 * playback ending, so `onEnded` fires for `video` lectures alone — every other
 * kind relies on the manual "mark as complete" control.
 */
export function MediaPlayer({
  lecture,
  onEnded,
  autoPlay,
  videoRef: outerRef,
}: {
  lecture: Lecture
  onEnded?: () => void
  autoPlay?: boolean
  /** Lets the player read and seek the position of an uploaded video. */
  videoRef?: RefObject<HTMLVideoElement | null>
}) {
  const ownRef = useRef<HTMLVideoElement>(null)
  const videoRef = outerRef ?? ownRef
  const positionKey = `lumen-position-${lecture.id}`

  useEffect(() => {
    // Reload so switching lectures swaps the source rather than resuming.
    videoRef.current?.load()
  }, [lecture.id, videoRef])

  if (lecture.kind === 'video' && lecture.contentUrl) {
    return (
      <video
        ref={videoRef}
        key={lecture.id}
        src={lecture.contentUrl}
        controls
        playsInline
        autoPlay={autoPlay}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const saved = Number(localStorage.getItem(positionKey))
          if (saved) e.currentTarget.currentTime = saved
        }}
        onTimeUpdate={(e) =>
          localStorage.setItem(positionKey, String(Math.floor(e.currentTarget.currentTime)))
        }
        onEnded={() => {
          localStorage.removeItem(positionKey)
          onEnded?.()
        }}
        poster={lecture.imageUrl}
        className="size-full bg-black"
      >
        Your browser does not support embedded video.
      </video>
    )
  }

  if (lecture.kind === 'embed' && lecture.contentUrl) {
    return (
      <iframe
        key={lecture.id}
        src={toEmbedUrl(lecture.contentUrl)}
        title={lecture.title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="size-full border-0 bg-black"
      />
    )
  }

  if (lecture.kind === 'article') {
    return (
      <div className="size-full overflow-y-auto bg-white">
        <article className="mx-auto max-w-2xl px-6 py-10">
          {lecture.imageUrl && (
            <img
              src={lecture.imageUrl}
              alt=""
              loading="lazy"
              className="mb-6 w-full rounded-xl object-cover"
            />
          )}
          <h1 className="text-2xl font-bold text-ink">{lecture.title}</h1>
          <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-zinc-700">
            {(lecture.body ?? lecture.description ?? 'No content yet.')
              .split('\n')
              .filter((p) => p.trim())
              .map((para, i) => (
                <p key={i}>{para}</p>
              ))}
          </div>
        </article>
      </div>
    )
  }

  return (
    <div className="flex size-full flex-col items-center justify-center gap-4 bg-ink px-6 text-center text-white">
      <Icon name="link" size={36} className="text-brand" />
      <div>
        <h2 className="text-lg font-bold">{lecture.title}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {lecture.description || 'This lecture is a set of downloadable resources.'}
        </p>
      </div>
      {lecture.contentUrl && (
        <a
          href={lecture.contentUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-brand-dark"
        >
          Open resource
        </a>
      )}
    </div>
  )
}
