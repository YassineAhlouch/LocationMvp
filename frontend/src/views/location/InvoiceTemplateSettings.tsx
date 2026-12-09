import { useEffect, useMemo, useState } from 'react'
import useTranslation from '@/utils/hooks/useTranslation'
import Select from '@/components/ui/Select'
import Spinner from '@/components/ui/Spinner'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { useSessionUser } from '@/store/authStore'
import {
    apiGetAgencies,
    apiGetInvoiceTemplates,
    apiUpdateAgencyTemplate,
} from '@/services/LocationService'
import { isVerbGranted } from './PermissionChecklist'
import SettingsLayout from './SettingsLayout'
import type { Agency, InvoiceTemplate } from '@/@types/location'

/**
 * Administration screen that assigns one invoice/contract layout to each
 * agency. This is the only place a template is chosen: an agency user never
 * switches it from the invoice page, they always print what they were given.
 */
const InvoiceTemplateSettings = () => {
    const { user } = useSessionUser()
    const { t } = useTranslation()
    const canManage = isVerbGranted(
        user?.role?.permissions ?? [],
        'settings',
        'manage',
    )

    const [templates, setTemplates] = useState<InvoiceTemplate[]>([])
    const [agencies, setAgencies] = useState<Agency[]>([])
    const [loading, setLoading] = useState(true)
    const [savingId, setSavingId] = useState<number | null>(null)

    useEffect(() => {
        if (!canManage) {
            setLoading(false)
            return
        }
        let active = true
        setLoading(true)
        Promise.all([apiGetInvoiceTemplates(), apiGetAgencies()])
            .then(([templateList, agencyList]) => {
                if (!active) {
                    return
                }
                setTemplates(templateList)
                setAgencies(agencyList)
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

    const templateOptions = useMemo(
        () => templates.map((template) => ({ value: template.id, label: template.name })),
        [templates],
    )

    const handleChange = async (agency: Agency, templateId: number) => {
        if (agency.invoice_template?.id === templateId) {
            return
        }
        setSavingId(agency.id)
        try {
            const updated = await apiUpdateAgencyTemplate(agency.id, templateId)
            setAgencies((current) =>
                current.map((item) => (item.id === updated.id ? updated : item)),
            )
            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.invoiceTemplates.updated',
                        'Invoice template updated',
                    )}
                />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.invoiceTemplates.updateFailed',
                        'Could not update invoice template',
                    )}
                />,
            )
        } finally {
            setSavingId(null)
        }
    }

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
                        'Only administrators can assign invoice templates.',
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
                    <p className="max-w-2xl text-xs text-gray-500 dark:text-gray-400">
                        {t(
                            'settings.invoiceTemplates.description',
                            'Assign one contract layout to each agency. Agencies cannot switch it themselves.',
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
                    <div className="max-w-4xl rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                        <div className="hidden grid-cols-[minmax(0,1fr)_16rem] gap-4 pb-3 text-xs font-semibold tracking-wide text-gray-400 uppercase sm:grid dark:text-gray-500">
                            <span>
                                {t(
                                    'settings.invoiceTemplates.agency',
                                    'Agency',
                                )}
                            </span>
                            <span>
                                {t(
                                    'settings.invoiceTemplates.template',
                                    'Invoice template',
                                )}
                            </span>
                        </div>

                        <div className="divide-y divide-gray-200 dark:divide-gray-700">
                            {agencies.map((agency) => (
                                <div
                                    key={agency.id}
                                    className="grid grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center sm:gap-4"
                                >
                                    <div>
                                        <div className="text-sm font-medium">
                                            {agency.name}
                                        </div>
                                        {agency.city ? (
                                            <div className="text-xs text-gray-500 dark:text-gray-400">
                                                {agency.city}
                                            </div>
                                        ) : null}
                                    </div>
                                    <Select
                                        options={templateOptions}
                                        value={
                                            templateOptions.find(
                                                (option) =>
                                                    option.value ===
                                                    agency.invoice_template?.id,
                                            ) ?? null
                                        }
                                        placeholder={t(
                                            'settings.invoiceTemplates.template',
                                            'Invoice template',
                                        )}
                                        isSearchable={false}
                                        isDisabled={savingId === agency.id}
                                        onChange={(option) =>
                                            handleChange(agency, option.value)
                                        }
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </SettingsLayout>
    )
}

export default InvoiceTemplateSettings
