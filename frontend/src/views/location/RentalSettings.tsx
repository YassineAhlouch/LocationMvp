import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { mutate } from 'swr'
import useTranslation from '@/utils/hooks/useTranslation'
import Container from '@/components/shared/Container'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Spinner from '@/components/ui/Spinner'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { useSessionUser } from '@/store/authStore'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import {
    apiGetAgency,
    apiUpdateAgencyRentalSettings,
} from '@/services/LocationService'
import { currencyCode } from './shared'
import { isVerbGranted } from './PermissionChecklist'
import type { Agency } from '@/@types/location'

type RentalSettingsForm = {
    taxRate: string
    deposit: string
    franchise: string
    maxMileage: string
    pricePerAdditionalKm: string
}

const emptyForm: RentalSettingsForm = {
    taxRate: '',
    deposit: '',
    franchise: '',
    maxMileage: '',
    pricePerAdditionalKm: '',
}

const fromAgency = (agency: Agency): RentalSettingsForm => ({
    taxRate:
        agency.default_tax_rate == null
            ? ''
            : String(Math.round(agency.default_tax_rate * 10000) / 100),
    deposit:
        agency.default_deposit_amount == null
            ? ''
            : String(agency.default_deposit_amount),
    franchise:
        agency.default_franchise_amount == null
            ? ''
            : String(agency.default_franchise_amount),
    maxMileage:
        agency.default_max_mileage == null
            ? ''
            : String(agency.default_max_mileage),
    pricePerAdditionalKm:
        agency.default_price_per_additional_km == null
            ? ''
            : String(agency.default_price_per_additional_km),
})

const nullableNumber = (value: string): number | null => {
    const trimmed = value.trim()

    return trimmed === '' ? null : Number(trimmed)
}

/**
 * Agency-wide defaults copied into every new booking. Values already saved on
 * a reservation are snapshots, so editing this screen never changes them.
 */
const RentalSettings = () => {
    const { user } = useSessionUser()
    const { t } = useTranslation()
    const canManage = isVerbGranted(
        user?.role?.permissions ?? [],
        'settings',
        'manage',
    )

    const [form, setForm] = useState<RentalSettingsForm>(emptyForm)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        let active = true

        apiGetAgency()
            .then((agency) => {
                if (active) {
                    setForm(fromAgency(agency))
                }
            })
            .catch(() => {
                toast.push(
                    <Notification
                        type="danger"
                        title={t(
                            'settings.rental.loadFailed',
                            'Could not load rental settings',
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

    const update = (field: keyof RentalSettingsForm, value: string) => {
        setForm((current) => ({ ...current, [field]: value }))
    }

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        setSaving(true)

        try {
            const taxRate = nullableNumber(form.taxRate)
            const agency = await apiUpdateAgencyRentalSettings({
                default_tax_rate: taxRate === null ? null : taxRate / 100,
                default_deposit_amount: nullableNumber(form.deposit),
                default_franchise_amount: nullableNumber(form.franchise),
                default_max_mileage: nullableNumber(form.maxMileage),
                default_price_per_additional_km: nullableNumber(
                    form.pricePerAdditionalKm,
                ),
            })

            setForm(fromAgency(agency))
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.rental.saved',
                        'Rental settings saved',
                    )}
                />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.saveFailed',
                        'Could not save rental settings',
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
                        'settings.rental.accessRestricted',
                        'Access restricted',
                    )}
                </h5>
                <p className="text-sm text-gray-400 dark:text-gray-500">
                    {t(
                        'settings.rental.accessRestrictedDescription',
                        'Only administrators can change rental defaults.',
                    )}
                </p>
            </div>
        )
    }

    return (
        <Container className="">
            <div className="space-y-4">
                <div>
                    <h4>{t('settings.rental.title', 'Rental settings')}</h4>
                    <p className="max-w-2xl text-xs text-gray-500 dark:text-gray-400">
                        {t(
                            'settings.rental.description',
                            'Defaults copied into every new reservation. Existing reservations keep the values they were saved with.',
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
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <label className="block text-sm">
                                <span className="mb-1 block font-medium">
                                    {t(
                                        'settings.rental.taxRate',
                                        'Tax (%)',
                                    )}
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.01"
                                    placeholder="20"
                                    value={form.taxRate}
                                    onChange={(event) =>
                                        update('taxRate', event.target.value)
                                    }
                                />
                                <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                                    {t(
                                        'settings.rental.taxRateHint',
                                        'Leave empty to use the platform default.',
                                    )}
                                </span>
                            </label>

                            <label className="block text-sm">
                                <span className="mb-1 block font-medium">
                                    {t(
                                        'settings.rental.deposit',
                                        'Caution ({{currency}})',
                                        { currency: currencyCode() },
                                    )}
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0"
                                    value={form.deposit}
                                    onChange={(event) =>
                                        update('deposit', event.target.value)
                                    }
                                />
                            </label>

                            <label className="block text-sm">
                                <span className="mb-1 block font-medium">
                                    {t(
                                        'settings.rental.franchise',
                                        'Franchise ({{currency}})',
                                        { currency: currencyCode() },
                                    )}
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0"
                                    value={form.franchise}
                                    onChange={(event) =>
                                        update('franchise', event.target.value)
                                    }
                                />
                            </label>

                            <label className="block text-sm">
                                <span className="mb-1 block font-medium">
                                    {t(
                                        'settings.rental.maxMileage',
                                        'Maximum mileage (km)',
                                    )}
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={form.maxMileage}
                                    onChange={(event) =>
                                        update('maxMileage', event.target.value)
                                    }
                                />
                            </label>

                            <label className="block text-sm">
                                <span className="mb-1 block font-medium">
                                    {t(
                                        'settings.rental.pricePerAdditionalKm',
                                        'Additional kilometer price ({{currency}}/km)',
                                        { currency: currencyCode() },
                                    )}
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0"
                                    value={form.pricePerAdditionalKm}
                                    onChange={(event) =>
                                        update(
                                            'pricePerAdditionalKm',
                                            event.target.value,
                                        )
                                    }
                                />
                            </label>
                        </div>

                        <div className="mt-4 flex justify-end">
                            <Button type="submit" variant="solid" loading={saving}>
                                {t('settings.rental.save', 'Save settings')}
                            </Button>
                        </div>
                    </form>
                )}
            </div>
        </Container>
    )
}

export default RentalSettings
