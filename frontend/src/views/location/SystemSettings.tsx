import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { mutate } from 'swr'
import useTranslation from '@/utils/hooks/useTranslation'
import Button from '@/components/ui/Button'
import Select from '@/components/ui/Select'
import Spinner from '@/components/ui/Spinner'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { useSessionUser } from '@/store/authStore'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import { PERIOD_PRESETS } from '@/components/shared/PeriodPicker'
import {
    apiGetAgency,
    apiUpdateAgencyDefaultPeriod,
} from '@/services/LocationService'
import { isVerbGranted } from './PermissionChecklist'
import SettingsLayout from './SettingsLayout'
import type { PeriodPreset } from '@/@types/location'

/**
 * Workspace-wide preferences that are not tied to a single module. Today this
 * is the period every date filter opens on; staff can still change it per
 * screen, so this only seeds the initial window.
 */
const SystemSettings = () => {
    const { user } = useSessionUser()
    const { t } = useTranslation()
    const canManage = isVerbGranted(
        user?.role?.permissions ?? [],
        'settings',
        'manage',
    )

    const [defaultPeriod, setDefaultPeriod] = useState<PeriodPreset>('month')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        let active = true

        apiGetAgency()
            .then((agency) => {
                if (active) {
                    setDefaultPeriod(agency.default_period)
                }
            })
            .catch(() => {
                toast.push(
                    <Notification
                        type="danger"
                        title={t(
                            'settings.system.loadFailed',
                            'Could not load system settings',
                        )}
                    />,
                )
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

        return () => {
            active = false
        }
    }, [t])

    const periodOptions = useMemo(
        () =>
            PERIOD_PRESETS.map((preset) => ({
                value: preset.key,
                label: t(preset.labelKey, preset.defaultLabel),
            })),
        [t],
    )

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setSaving(true)

        try {
            const agency = await apiUpdateAgencyDefaultPeriod(defaultPeriod)

            setDefaultPeriod(agency.default_period)
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t('settings.system.saved', 'System settings saved')}
                />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.system.saveFailed',
                        'Could not save system settings',
                    )}
                />,
            )
        } finally {
            setSaving(false)
        }
    }

    if (!canManage) {
        return (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 p-4 text-center">
                <h5 className="dark:text-gray-100">
                    {t(
                        'settings.system.accessRestricted',
                        'Access restricted',
                    )}
                </h5>
                <p className="text-sm text-gray-400 dark:text-gray-500">
                    {t(
                        'settings.system.accessRestrictedDescription',
                        'Only administrators can change system settings.',
                    )}
                </p>
            </div>
        )
    }

    return (
        <SettingsLayout>
            <div className="space-y-4">
                <div>
                    <h4>{t('settings.system.title', 'System settings')}</h4>
                    <p className="max-w-2xl text-xs text-gray-500 dark:text-gray-400">
                        {t(
                            'settings.system.description',
                            'Preferences that apply across the whole workspace.',
                        )}
                    </p>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Spinner />
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="max-w-4xl rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                    >
                        <div>
                            <label
                                htmlFor="system-default-period"
                                className="mb-1 block text-sm font-medium"
                            >
                                {t(
                                    'settings.system.defaultPeriod',
                                    'Default filter period',
                                )}
                            </label>
                            <p className="mb-2 max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                {t(
                                    'settings.system.defaultPeriodHint',
                                    'The date filter starts on this period across the dashboard, reports and reservations. Staff can still change it from the filter.',
                                )}
                            </p>
                            <Select
                                id="system-default-period"
                                className="max-w-xs"
                                options={periodOptions}
                                value={
                                    periodOptions.find(
                                        (option) =>
                                            option.value === defaultPeriod,
                                    ) ?? null
                                }
                                isSearchable={false}
                                onChange={(option) =>
                                    setDefaultPeriod(option.value)
                                }
                            />
                        </div>

                        <div className="mt-4 flex justify-end">
                            <Button
                                type="submit"
                                variant="solid"
                                loading={saving}
                            >
                                {t(
                                    'settings.system.save',
                                    'Save settings',
                                )}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </SettingsLayout>
    )
}

export default SystemSettings
