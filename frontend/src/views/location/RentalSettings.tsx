import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { mutate } from 'swr'
import useTranslation from '@/utils/hooks/useTranslation'
import Container from '@/components/shared/Container'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Radio from '@/components/ui/Radio'
import Switcher from '@/components/ui/Switcher'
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
    showTaxRate: boolean
    showDeposit: boolean
    showFranchise: boolean
    showMaxMileage: boolean
    showPricePerAdditionalKm: boolean
    colorReservationRows: boolean
    digitalSignatureEnabled: boolean
}

const emptyForm: RentalSettingsForm = {
    taxRate: '',
    deposit: '',
    franchise: '',
    maxMileage: '',
    pricePerAdditionalKm: '',
    showTaxRate: true,
    showDeposit: true,
    showFranchise: true,
    showMaxMileage: true,
    showPricePerAdditionalKm: true,
    colorReservationRows: false,
    digitalSignatureEnabled: false,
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
    showTaxRate: agency.show_tax_rate,
    showDeposit: agency.show_deposit_amount,
    showFranchise: agency.show_franchise_amount,
    showMaxMileage: agency.show_max_mileage,
    showPricePerAdditionalKm: agency.show_price_per_additional_km,
    colorReservationRows: agency.color_reservation_rows,
    digitalSignatureEnabled: agency.digital_signature_enabled,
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

    const update = <K extends keyof RentalSettingsForm>(
        field: K,
        value: RentalSettingsForm[K],
    ) => {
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
                show_tax_rate: form.showTaxRate,
                show_deposit_amount: form.showDeposit,
                show_franchise_amount: form.showFranchise,
                show_max_mileage: form.showMaxMileage,
                show_price_per_additional_km: form.showPricePerAdditionalKm,
                color_reservation_rows: form.colorReservationRows,
                digital_signature_enabled: form.digitalSignatureEnabled,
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

    /**
     * Per-field control: whether the booking form exposes this default for
     * manual overrides. The saved value is still applied when hidden.
     */
    const visibilityPicker = (
        name: string,
        visible: boolean,
        onChange: (visible: boolean) => void,
    ) => (
        <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-xs text-gray-500 dark:text-gray-400">
                {t(
                    'settings.rental.showInReservation',
                    'Show in reservation form',
                )}
            </span>
            <Radio.Group
                name={name}
                value={visible ? 'show' : 'hide'}
                onChange={(next) => onChange(next === 'show')}
            >
                <Radio value="show">{t('settings.rental.show', 'Show')}</Radio>
                <Radio value="hide">{t('settings.rental.hide', 'Hide')}</Radio>
            </Radio.Group>
        </div>
    )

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
                            <div className="block text-sm">
                                <label
                                    htmlFor="rental-tax-rate"
                                    className="mb-1 block font-medium"
                                >
                                    {t(
                                        'settings.rental.taxRate',
                                        'Tax (%)',
                                    )}
                                </label>
                                <Input
                                    id="rental-tax-rate"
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
                                {visibilityPicker(
                                    'show_tax_rate',
                                    form.showTaxRate,
                                    (visible) => update('showTaxRate', visible),
                                )}
                            </div>

                            <div className="block text-sm">
                                <label
                                    htmlFor="rental-deposit"
                                    className="mb-1 block font-medium"
                                >
                                    {t(
                                        'settings.rental.deposit',
                                        'Caution ({{currency}})',
                                        { currency: currencyCode() },
                                    )}
                                </label>
                                <Input
                                    id="rental-deposit"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0"
                                    value={form.deposit}
                                    onChange={(event) =>
                                        update('deposit', event.target.value)
                                    }
                                />
                                {visibilityPicker(
                                    'show_deposit_amount',
                                    form.showDeposit,
                                    (visible) => update('showDeposit', visible),
                                )}
                            </div>

                            <div className="block text-sm">
                                <label
                                    htmlFor="rental-franchise"
                                    className="mb-1 block font-medium"
                                >
                                    {t(
                                        'settings.rental.franchise',
                                        'Franchise ({{currency}})',
                                        { currency: currencyCode() },
                                    )}
                                </label>
                                <Input
                                    id="rental-franchise"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    placeholder="0"
                                    value={form.franchise}
                                    onChange={(event) =>
                                        update('franchise', event.target.value)
                                    }
                                />
                                {visibilityPicker(
                                    'show_franchise_amount',
                                    form.showFranchise,
                                    (visible) =>
                                        update('showFranchise', visible),
                                )}
                            </div>

                            <div className="block text-sm">
                                <label
                                    htmlFor="rental-max-mileage"
                                    className="mb-1 block font-medium"
                                >
                                    {t(
                                        'settings.rental.maxMileage',
                                        'Maximum mileage (km)',
                                    )}
                                </label>
                                <Input
                                    id="rental-max-mileage"
                                    type="number"
                                    min="0"
                                    step="1"
                                    placeholder="0"
                                    value={form.maxMileage}
                                    onChange={(event) =>
                                        update('maxMileage', event.target.value)
                                    }
                                />
                                {visibilityPicker(
                                    'show_max_mileage',
                                    form.showMaxMileage,
                                    (visible) =>
                                        update('showMaxMileage', visible),
                                )}
                            </div>

                            <div className="block text-sm">
                                <label
                                    htmlFor="rental-price-per-additional-km"
                                    className="mb-1 block font-medium"
                                >
                                    {t(
                                        'settings.rental.pricePerAdditionalKm',
                                        'Additional kilometer price ({{currency}}/km)',
                                        { currency: currencyCode() },
                                    )}
                                </label>
                                <Input
                                    id="rental-price-per-additional-km"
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
                                {visibilityPicker(
                                    'show_price_per_additional_km',
                                    form.showPricePerAdditionalKm,
                                    (visible) =>
                                        update(
                                            'showPricePerAdditionalKm',
                                            visible,
                                        ),
                                )}
                            </div>
                        </div>

                        <div className="mt-6 flex items-start justify-between gap-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                            <div>
                                <label
                                    htmlFor="color-reservation-rows"
                                    className="block text-sm font-medium"
                                >
                                    {t(
                                        'settings.rental.colorRows',
                                        'Color reservation rows by status',
                                    )}
                                </label>
                                <p className="mt-1 max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                    {t(
                                        'settings.rental.colorRowsHint',
                                        'Every table listing reservations gets light row colors matching each status, making large lists easier to scan.',
                                    )}
                                </p>
                            </div>
                            <Switcher
                                id="color-reservation-rows"
                                name="color_reservation_rows"
                                checked={form.colorReservationRows}
                                onChange={(checked) =>
                                    update('colorReservationRows', checked)
                                }
                            />
                        </div>

                        <div className="mt-6 flex items-start justify-between gap-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                            <div>
                                <label
                                    htmlFor="digital-signature-enabled"
                                    className="block text-sm font-medium"
                                >
                                    {t(
                                        'settings.rental.digitalSignature',
                                        'Online contract signing',
                                    )}
                                </label>
                                <p className="mt-1 max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                    {t(
                                        'settings.rental.digitalSignatureHint',
                                        'Let clients sign the rental contract from a one-time link instead of signing a printed copy. The signature is printed on the invoice.',
                                    )}
                                </p>
                            </div>
                            <Switcher
                                id="digital-signature-enabled"
                                name="digital_signature_enabled"
                                checked={form.digitalSignatureEnabled}
                                onChange={(checked) =>
                                    update('digitalSignatureEnabled', checked)
                                }
                            />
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
