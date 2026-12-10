import { useEffect, useState } from 'react'
import useTranslation from '@/utils/hooks/useTranslation'
import Spinner from '@/components/ui/Spinner'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { useSessionUser } from '@/store/authStore'
import { apiGetAgencies } from '@/services/LocationService'
import { isVerbGranted } from './PermissionChecklist'
import SettingsLayout from './SettingsLayout'
import type { Agency } from '@/@types/location'

/**
 * Read-only view of the invoice/contract layout assigned to this agency.
 * The template is chosen on the platform (parent) dashboard when managing the
 * agency; agency users cannot change it.
 */
const InvoiceTemplateSettings = () => {
    const { user } = useSessionUser()
    const { t } = useTranslation()
    const canManage = isVerbGranted(
        user?.role?.permissions ?? [],
        'settings',
        'manage',
    )

    const [agencies, setAgencies] = useState<Agency[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!canManage) {
            setLoading(false)
            return
        }
        let active = true
        setLoading(true)
        apiGetAgencies()
            .then((agencyList) => {
                if (active) {
                    setAgencies(agencyList)
                }
            })
            .catch(() => {
                if (active) {
                    toast.push(
                        <Notification
                            type="danger"
                            title={t(
                                'settings.invoiceTemplates.loadFailed',
                                'Could not load invoice templates',
                            )}
                        />,
                    )
                }
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })
        return () => {
            active = false
        }
    }, [canManage, t])

    if (!canManage) {
        return (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 p-4 text-center">
                <h5 className="dark:text-gray-100">
                    {t(
                        'settings.invoiceTemplates.accessRestricted',
                        'Access restricted',
                    )}
                </h5>
                <p className="text-sm text-gray-400 dark:text-gray-500">
                    {t(
                        'settings.invoiceTemplates.accessRestrictedDescription',
                        'Only administrators can view invoice template settings.',
                    )}
                </p>
            </div>
        )
    }

    return (
        <SettingsLayout>
            <div className="space-y-4">
                <div>
                    <h4>
                        {t(
                            'settings.invoiceTemplates.title',
                            'Invoice templates',
                        )}
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                        {t(
                            'settings.invoiceTemplates.description',
                            'The contract layout assigned to your agency. It is managed by the platform and cannot be changed here.',
                        )}
                    </p>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Spinner />
                    </div>
                ) : agencies.length === 0 ? (
                    <p className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
                        {t(
                            'settings.invoiceTemplates.noAgencies',
                            'No agencies to configure.',
                        )}
                    </p>
                ) : (
                    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800">
                                <tr>
                                    <th className="px-4 py-3 text-left font-semibold">
                                        {t(
                                            'settings.invoiceTemplates.agency',
                                            'Agency',
                                        )}
                                    </th>
                                    <th className="px-4 py-3 text-left font-semibold">
                                        {t(
                                            'settings.invoiceTemplates.template',
                                            'Invoice template',
                                        )}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {agencies.map((agency) => (
                                    <tr
                                        key={agency.id}
                                        className="border-t border-gray-200 dark:border-gray-700"
                                    >
                                        <td className="px-4 py-3">
                                            <div className="font-medium">
                                                {agency.name}
                                            </div>
                                            {agency.city ? (
                                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                                    {agency.city}
                                                </div>
                                            ) : null}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200">
                                                {agency.invoice_template?.name ??
                                                    t(
                                                        'settings.invoiceTemplates.notAssigned',
                                                        'Not assigned',
                                                    )}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </SettingsLayout>
    )
}

export default InvoiceTemplateSettings
