import classNames from '../utils/classNames'
import type { CommonProps } from '../@types/common'
import type { CSSProperties, Ref } from 'react'

export interface BadgeProps extends CommonProps {
    badgeStyle?: CSSProperties
    content?: string | number
    innerClass?: string
    maxCount?: number
    ref?: Ref<HTMLSpanElement>
}

const Badge = (props: BadgeProps) => {
    const {
        badgeStyle,
        children,
        className,
        content,
        innerClass,
        maxCount = 99,
        ref,
        ...rest
    } = props

    const dot = typeof content !== 'number' && typeof content !== 'string'

    const badgeClass = classNames(dot ? 'badge-dot' : 'badge', innerClass)

    const renderBadge = () => {
        if (children) {
            return (
                <span
                    ref={ref}
                    className={classNames(
                        'badge-wrapper relative flex',
                        className,
                    )}
                    {...rest}
                >
                    <span
                        className={classNames(badgeClass, 'badge-inner')}
                        style={badgeStyle}
                    >
                        {dot && (
                            <span
                                aria-hidden="true"
                                className="absolute inset-0 animate-ping rounded-full bg-error opacity-75 motion-reduce:animate-none"
                            />
                        )}
                        {typeof content === 'number' && content > maxCount
                            ? `${maxCount}+`
                            : content}
                    </span>
                    {children}
                </span>
            )
        }
        return (
            <span
                ref={ref}
                className={classNames(badgeClass, dot && 'relative', className)}
                style={badgeStyle}
                {...rest}
            >
                {dot && (
                    <span
                        aria-hidden="true"
                        className="absolute inset-0 animate-ping rounded-full bg-error opacity-75 motion-reduce:animate-none"
                    />
                )}
                {content}
            </span>
        )
    }

    return renderBadge()
}

export default Badge
