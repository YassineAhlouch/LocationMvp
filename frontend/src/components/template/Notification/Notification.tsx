import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import classNames from 'classnames'
import Drawer from '@/components/ui/Drawer'
import Scroll from '@/components/ui/Scroll'
import Spinner from '@/components/ui/Spinner'
import Button from '@/components/ui/Button'
import Tabs from '@/components/ui/Tabs'
import ToastNotification from '@/components/ui/Notification'
import toast from '@/components/ui/toast'
import NotificationAvatar from './NotificationAvatar'
import NotificationToggle from './NotificationToggle'
import NotificationMessage from './NotificationMessage'
import EmptyState from '@/components/shared/EmptyState'
import Elements from '@/components/svg/Elements'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import {
    apiGetNotifications,
    apiGetNotificationUnreadCount,
    apiMarkAllNotificationsRead,
    apiMarkNotificationRead,
} from '@/services/LocationService'
import { useSessionUser } from '@/store/authStore'
import useResponsive from '@/utils/hooks/useResponsive'
import useTranslation from '@/utils/hooks/useTranslation'
import useInterval from '@/utils/hooks/useInterval'
import { useNavigate } from 'react-router'
import useSWR from 'swr'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import { LiCross } from '@/icons'
import {
    playNotificationSound,
    primeNotificationSound,
} from '@/utils/notificationSound'
import type { NotificationPlacement } from '@/components/ui/@types/placement'
import type { AppNotification } from '@/@types/location'

dayjs.extend(relativeTime)

const { TabList, TabNav, TabContent } = Tabs

type NotificationFilter = 'all' | 'unread' | 'alerts' | 'announcement' | 'payment'

const isCarAlert = (type: string) => type.startsWith('car_')

const NOTIFICATIONS_ROUTE = '/apps/notifications'
const DRAWER_PAGE_SIZE = 20
const NOTIFICATION_POLL_MS = 30000
const NOTIFICATION_TOAST_DURATION = 10000
const NOTIFICATION_BELL_PING_MS = 2500
const NOTIFICATION_TOAST_PLACEMENT: NotificationPlacement = 'bottom-end'
const notificationHeight = 'h-[calc(100vh-200px)]'

const notificationToastType = (type: string) => {
    if (type === 'payment') {
        return 'success' as const
    }
    if (isCarAlert(type)) {
        return 'warning' as const
    }
    return 'info' as const
}

/** The inbox is permission-gated server-side; don't poll what we can't read. */
const canViewNotifications = (permissions: string[]) =>
    permissions.includes('*') ||
    permissions.includes('notifications.*') ||
    permissions.includes('notifications.view')

const NotificationList = ({
    notifications,
    loading,
    onSelect,
}: {
    notifications: AppNotification[]
    loading: boolean
    onSelect: (item: AppNotification) => void
}) => {
    const { t } = useTranslation()

    if (loading) {
        return (
            <div
                className={classNames(
                    'flex items-center justify-center',
                    notificationHeight,
                )}
            >
                <Spinner size={40} />
            </div>
        )
    }

    if (notifications.length === 0) {
        return (
            <div
                className={classNames(
                    'flex items-center justify-center',
                    notificationHeight,
                )}
            >
                <div className="text-center">
                    <EmptyState
                        size={250}
                        variant="grid"
                        offset={20}
                        illustration={
                            <div className="rounded-full bg-white p-2 shadow-white-xl dark:bg-gray-800">
                                <Elements height={120} width={120} />
                            </div>
                        }
                    >
                        <div className="text-center">
                            <h3>
                                {t('notifications.empty', 'No notifications')}
                            </h3>
                            <p className="text-base">
                                {t(
                                    'notifications.emptyDescription',
                                    'You are all caught up.',
                                )}
                            </p>
                        </div>
                    </EmptyState>
                </div>
            </div>
        )
    }

    return (
        <div className="divide-y divide-gray-200 dark:divide-gray-700">
            {notifications.map((item) => (
                <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item)}
                    className={classNames(
                        'relative flex w-full p-4 text-start transition-colors',
                        item.read
                            ? 'hover:bg-gray-50 dark:hover:bg-gray-800'
                            : 'bg-gray-50 hover:bg-gray-100 dark:bg-gray-800/60 dark:hover:bg-gray-800',
                    )}
                >
                    <NotificationAvatar notification={item} />
                    <div className="mx-3 flex-1">
                        <NotificationMessage notification={item} compact />
                        <span className="mt-1 block text-xs text-gray-400 dark:text-gray-500">
                            {item.created_at
                                ? dayjs(item.created_at).fromNow()
                                : ''}
                        </span>
                    </div>
                    {!item.read && (
                        <span className="absolute end-4 top-4 h-2 w-2 rounded-full bg-primary" />
                    )}
                </button>
            ))}
        </div>
    )
}

const Notification = ({ className }: { className?: string }) => {
    const [activeTab, setActiveTab] = useState<NotificationFilter>('all')
    const [isOpen, setIsOpen] = useState(false)
    const [bellPinging, setBellPinging] = useState(false)
    const seenNotificationIds = useRef<Set<string> | null>(null)
    const latestSeenAt = useRef<string | null>(null)
    const bellPingTimeout = useRef<number | null>(null)

    const navigate = useNavigate()
    const { t } = useTranslation()
    const { larger } = useResponsive()
    const { user } = useSessionUser()

    const canView = canViewNotifications(user?.role?.permissions ?? [])

    const pingBell = useCallback(() => {
        setBellPinging(true)

        if (bellPingTimeout.current !== null) {
            window.clearTimeout(bellPingTimeout.current)
        }

        bellPingTimeout.current = window.setTimeout(() => {
            setBellPinging(false)
            bellPingTimeout.current = null
        }, NOTIFICATION_BELL_PING_MS)
    }, [])

    useEffect(() => {
        return () => {
            if (bellPingTimeout.current !== null) {
                window.clearTimeout(bellPingTimeout.current)
            }
        }
    }, [])

    useEffect(() => {
        if (!canView) {
            return
        }

        return primeNotificationSound()
    }, [canView])

    const { data: countData, mutate: mutateCount } = useSWR(
        canView ? '/v1/notifications/unread-count' : null,
        apiGetNotificationUnreadCount,
        {
            revalidateOnFocus: true,
            revalidateOnReconnect: true,
        },
    )

    const {
        data: listData,
        isLoading,
        mutate: mutateList,
    } = useSWR(
        canView ? ['/v1/notifications/inbox', DRAWER_PAGE_SIZE] : null,
        () => apiGetNotifications({ per_page: DRAWER_PAGE_SIZE }),
        {
            revalidateOnFocus: true,
            revalidateOnReconnect: true,
        },
    )

    // Keep the badge and inbox fresh so new notifications can be announced.
    useInterval(
        () => {
            mutateCount()
            mutateList()
        },
        canView ? NOTIFICATION_POLL_MS : null,
    )

    const unreadCount = countData?.unread_count ?? 0
    const hasUnread = unreadCount > 0
    const notifications = useMemo(() => listData?.data ?? [], [listData])

    /**
     * Announce only notifications created after the first inbox load. Comparing
     * by timestamp avoids treating older unread rows as new when a page fills
     * up after some notifications are marked read.
     */
    useEffect(() => {
        if (!canView || !listData) {
            return
        }

        const latestCreatedAt = notifications.reduce<string | null>(
            (latest, item) =>
                item.created_at && (!latest || item.created_at > latest)
                    ? item.created_at
                    : latest,
            null,
        )
        const seen = seenNotificationIds.current

        if (!seen) {
            seenNotificationIds.current = new Set(
                notifications.map((item) => item.id),
            )
            latestSeenAt.current = latestCreatedAt
            return
        }

        const newIds = new Set(
            notifications
                .map((item) => item.id)
                .filter((id) => !seen.has(id)),
        )
        newIds.forEach((id) => seen.add(id))

        const baseline = latestSeenAt.current
        const newItems = notifications.filter(
            (item) =>
                newIds.has(item.id) &&
                !item.read &&
                item.created_at &&
                (!baseline || item.created_at > baseline),
        )

        if (latestCreatedAt && (!baseline || latestCreatedAt > baseline)) {
            latestSeenAt.current = latestCreatedAt
        }

        if (newItems.length === 0) {
            return
        }

        void playNotificationSound()
        pingBell()

        if (isOpen) {
            return
        }

        const latest = newItems[0]

        toast.push(
            <ToastNotification
                type={notificationToastType(latest.type)}
                title={
                    newItems.length > 1
                        ? t(
                              'notifications.newNotifications',
                              '{{count}} new notifications',
                              { count: newItems.length },
                          )
                        : t(
                              'notifications.newNotification',
                              'New notification',
                          )
                }
                duration={NOTIFICATION_TOAST_DURATION}
                closable
                customIcon={<NotificationAvatar notification={latest} />}
            >
                <NotificationMessage notification={latest} compact />
            </ToastNotification>,
            {
                placement: NOTIFICATION_TOAST_PLACEMENT,
                offsetX: 24,
                offsetY: 24,
            },
        )
    }, [canView, isOpen, listData, notifications, pingBell, t])

    const filteredNotifications = useMemo(() => {
        switch (activeTab) {
            case 'unread':
                return notifications.filter((item) => !item.read)
            case 'alerts':
                return notifications.filter((item) => isCarAlert(item.type))
            case 'announcement':
            case 'payment':
                return notifications.filter((item) => item.type === activeTab)
            default:
                return notifications
        }
    }, [notifications, activeTab])

    const onDrawerOpen = () => {
        setIsOpen(true)
        mutateList()
        mutateCount()
    }

    const onDrawerClose = () => {
        setIsOpen(false)
    }

    /**
     * A fleet alert is actionable: open the car's expense tab where the
     * renewal is recorded. Read-state is still updated first so the badge
     * reconciles; navigation errors leave nothing behind.
     */
    const handleSelect = async (item: AppNotification) => {
        if (item.data.car_id) {
            setIsOpen(false)
            navigate(`${APPS_PREFIX_PATH}/vehicules/${item.data.car_id}/expenses`)
        }
        if (item.read) {
            return
        }
        try {
            await apiMarkNotificationRead(item.id)
            mutateList()
            mutateCount()
        } catch {
            // Leave the row unread; the next poll reconciles the badge.
        }
    }

    const onMarkAllAsRead = async () => {
        if (unreadCount === 0) {
            return
        }
        try {
            await apiMarkAllNotificationsRead()
            mutateList()
            mutateCount({ unread_count: 0 }, false)
        } catch {
            mutateCount()
        }
    }

    const handleViewAll = () => {
        setIsOpen(false)
        navigate(NOTIFICATIONS_ROUTE)
    }

    const tabs: { value: NotificationFilter; label: string }[] = [
        { value: 'all', label: t('notifications.tabs.all', 'All') },
        { value: 'unread', label: t('notifications.tabs.unread', 'Unread') },
        {
            value: 'alerts',
            label: t('notifications.tabs.alerts', 'Alerts'),
        },
        {
            value: 'announcement',
            label: t('notifications.tabs.announcements', 'Announcements'),
        },
        {
            value: 'payment',
            label: t('notifications.tabs.payments', 'Payments'),
        },
    ]

    return (
        <>
            <NotificationToggle
                dot={hasUnread}
                ping={bellPinging}
                className={className}
                onClick={onDrawerOpen}
            />
            <Drawer
                isOpen={isOpen}
                onClose={onDrawerClose}
                width={larger.lg ? 520 : 370}
                closable={false}
                shouldCloseOnOverlayClick
                shouldCloseOnEsc
                bodyClass="p-0"
                footer={
                    <div className="flex w-full justify-end gap-2">
                        <Button
                            onClick={onMarkAllAsRead}
                            disabled={!hasUnread}
                        >
                            {t('notifications.markAllRead', 'Mark all read')}
                        </Button>
                        <Button variant="solid" onClick={handleViewAll}>
                            {t('notifications.viewAll', 'View all')}
                        </Button>
                    </div>
                }
            >
                <div className="flex items-center justify-between px-4 py-4">
                    <h5>{t('notifications.title', 'Notifications')}</h5>
                    <Button
                        size="sm"
                        variant="subtle"
                        icon={<LiCross className="text-xl" />}
                        onClick={onDrawerClose}
                    />
                </div>
                <div className="flex items-center justify-between">
                    <Tabs
                        value={activeTab}
                        onChange={(val) =>
                            setActiveTab(val as NotificationFilter)
                        }
                        className="flex-1"
                    >
                        <TabList className="px-2">
                            {tabs.map((tab) => (
                                <TabNav key={tab.value} value={tab.value}>
                                    {tab.label}
                                </TabNav>
                            ))}
                        </TabList>
                    </Tabs>
                </div>
                <Scroll
                    scrollbars="vertical"
                    className={classNames(
                        'overflow-y-auto',
                        notificationHeight,
                    )}
                >
                    <Tabs value={activeTab}>
                        {tabs.map((tab) => (
                            <TabContent key={tab.value} value={tab.value}>
                                <NotificationList
                                    notifications={filteredNotifications}
                                    loading={isLoading}
                                    onSelect={handleSelect}
                                />
                            </TabContent>
                        ))}
                    </Tabs>
                </Scroll>
            </Drawer>
        </>
    )
}

export default Notification
