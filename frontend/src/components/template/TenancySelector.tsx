import useSWR from 'swr'
import classNames from '@/utils/classNames'
import { apiGetAgency } from '@/services/LocationService'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import { APP_NAME } from '@/constants/app.constant'
import { useSessionUser } from '@/store/authStore'
import type { Placement } from '@floating-ui/react'
import type { ComponentProps } from 'react'

type TenancySelectorProps = ComponentProps<'div'> & {
    collapsed?: boolean
    placement?: Placement
}

const BRAND_LOGO_SRC = '/img/logo/logo-light-streamline.svg'

/**
 * The seamless sidebar shows the app's brand mark followed by the signed-in
 * user's agency name. The user belongs to exactly one agency, so the template's
 * mock tenant switcher is not used.
 */
const TenancySelector = ({ className, collapsed }: TenancySelectorProps) => {
    const { user } = useSessionUser()

    const { data: agency } = useSWR(AGENCY_SWR_KEY, apiGetAgency, {
        revalidateOnFocus: false,
        shouldRetryOnError: false,
    })

    const workspaceName =
        agency?.name?.trim() || user?.agency?.name?.trim() || APP_NAME

    return (
        <div className="sm:px-2">
            <div
                className={classNames(
                    'w-full rounded-lg h-10.5 shadow inset-ring-gray-200 dark:inset-ring-gray-900 dark:shadow-[inset_0px_-2px_1px_rgba(0,0,0,0.4),inset_0px_1px_1px_rgba(255,255,255,0.11)] border border-gray-200 dark:border-gray-800 flex items-center gap-2',
                    collapsed ? 'justify-center' : 'px-2',
                    className,
                )}
            >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary">
                    <img
                        src={BRAND_LOGO_SRC}
                        alt={APP_NAME}
                        className="h-8 w-8"
                    />
                </span>
                {!collapsed && (
                    <span className="heading-text font-semibold text-sm min-w-0 truncate">
                        {workspaceName}
                    </span>
                )}
            </div>
        </div>
    )
}

export default TenancySelector
