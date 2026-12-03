import classNames from '@/utils/classNames'
import Badge from '@/components/ui/Badge'
import { LiBell } from '@/icons'

const NotificationToggle = ({
    className,
    dot,
    ping = false,
    onClick,
}: {
    className?: string
    dot: boolean
    ping?: boolean
    onClick?: () => void
}) => {
    return (
        <div
            className={classNames(
                'relative inline-flex text-xl cursor-pointer',
                className,
            )}
            onClick={onClick}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    onClick?.()
                }
            }}
        >
            {ping && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -m-1 animate-ping rounded-full bg-primary/40 motion-reduce:animate-none"
                />
            )}
            <span className="relative z-10">
                {dot ? (
                    <Badge badgeStyle={{ top: '3px', right: '6px' }}>
                        <LiBell />
                    </Badge>
                ) : (
                    <LiBell />
                )}
            </span>
        </div>
    )
}

export default NotificationToggle
