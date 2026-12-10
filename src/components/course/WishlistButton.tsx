import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { cn } from '../../lib/utils'
import { setWishlisted } from '../../services/users'
import { Icon } from '../ui/Icon'

/** Saves a course for later. Only students have a wishlist, so nobody else sees it. */
export function WishlistButton({ courseId, className }: { courseId: string; className?: string }) {
  const { user } = useAuth()
  const { toast } = useToast()
  if (user?.role !== 'student') return null

  const saved = user.wishlist?.includes(courseId) ?? false

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? 'Remove from wishlist' : 'Add to wishlist'}
      onClick={() =>
        setWishlisted(user.id, courseId, !saved).catch(() =>
          toast('Could not update your wishlist.', 'error'),
        )
      }
      className={cn(
        'rounded-full bg-white/95 p-2 shadow-soft transition-colors hover:text-brand',
        saved ? 'text-brand' : 'text-ink-muted',
        className,
      )}
    >
      <Icon name="heart" size={16} filled={saved} />
    </button>
  )
}
