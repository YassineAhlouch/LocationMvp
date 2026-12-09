import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import Container from '@/components/shared/Container'
import useTranslation from '@/utils/hooks/useTranslation'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'

type SettingsNavItem = {
    path: string
    labelKey: string
    defaultLabel: string
}

type SettingsNavGroup = {
    titleKey: string
    defaultTitle: string
    items: SettingsNavItem[]
}

/**
 * Settings are split in two families: workspace-wide "System" preferences and
 * "Reservations" defaults. The sidebar is the single entry point to every
 * settings page, grouped the same way on all of them.
 */
const SETTINGS_NAV: SettingsNavGroup[] = [
    {
        titleKey: 'settings.sidebar.system',
        defaultTitle: 'System',
        items: [
            {
                path: `${APPS_PREFIX_PATH}/parametres/systeme`,
                labelKey: 'nav.gestion.parametresSysteme',
                defaultLabel: 'System settings',
            },
            {
                path: `${APPS_PREFIX_PATH}/parametres/devise`,
                labelKey: 'nav.gestion.parametresDevise',
                defaultLabel: 'Currency',
            },
            {
                path: `${APPS_PREFIX_PATH}/parametres/factures`,
                labelKey: 'nav.gestion.parametresFactures',
                defaultLabel: 'Invoice templates',
            },
        ],
    },
    {
        titleKey: 'settings.sidebar.reservations',
        defaultTitle: 'Reservations',
        items: [
            {
                path: `${APPS_PREFIX_PATH}/parametres/location`,
                labelKey: 'nav.gestion.parametresLocation',
                defaultLabel: 'Rental settings',
            },
        ],
    },
]

const isActivePath = (pathname: string, path: string) => {
    const normalized = pathname.replace(/\/$/, '')

    return normalized === path || normalized.startsWith(`${path}/`)
}

const SettingsNavLink = ({
    item,
    pathname,
}: {
    item: SettingsNavItem
    pathname: string
}) => {
    const { t } = useTranslation()
    const active = isActivePath(pathname, item.path)

    return (
        <Link
            to={item.path}
            className={`flex items-center whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                    ? 'bg-primary-subtle text-primary'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100'
            }`}
        >
            {t(item.labelKey, item.defaultLabel)}
        </Link>
    )
}

const SettingsSidebar = () => {
    const { t } = useTranslation()
    const { pathname } = useLocation()

    return (
        <nav
            aria-label={t('settings.sidebar.label', 'Settings sections')}
            className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-0"
        >
            {SETTINGS_NAV.map((group) => (
                <div key={group.titleKey} className="shrink-0 lg:shrink">
                    <div className="mb-1 hidden px-3 text-xs font-semibold tracking-wide text-gray-400 uppercase dark:text-gray-500 lg:block">
                        {t(group.titleKey, group.defaultTitle)}
                    </div>
                    <div className="flex gap-1 lg:flex-col">
                        {group.items.map((item) => (
                            <SettingsNavLink
                                key={item.path}
                                item={item}
                                pathname={pathname}
                            />
                        ))}
                    </div>
                </div>
            ))}
        </nav>
    )
}

/**
 * Shared settings shell. Every settings page renders inside it so the small
 * section sidebar stays in the same place while the content changes.
 */
const SettingsLayout = ({ children }: { children: ReactNode }) => (
    <Container>
        <div className="lg:flex lg:gap-8">
            <aside className="mb-4 shrink-0 lg:mb-0 lg:w-56">
                <div className="rounded-xl border border-gray-200 p-2 dark:border-gray-700 lg:sticky lg:top-24 lg:p-3">
                    <SettingsSidebar />
                </div>
            </aside>
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    </Container>
)

export default SettingsLayout
