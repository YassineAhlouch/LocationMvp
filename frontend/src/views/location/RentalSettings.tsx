import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { mutate } from 'swr'
import useTranslation from '@/utils/hooks/useTranslation'
import Button from '@/components/ui/Button'
import Input from '@/components/ui/Input'
import Radio from '@/components/ui/Radio'
import Segment from '@/components/ui/Segment'
import Switcher from '@/components/ui/Switcher'
import Spinner from '@/components/ui/Spinner'
import Upload from '@/components/ui/Upload'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import SignaturePad from '@/components/shared/SignaturePad'
import type { SignaturePadHandle } from '@/components/shared/SignaturePad'
import { useSessionUser } from '@/store/authStore'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import {
    apiDeleteAgencySignature,
    apiDeleteAgencyStamp,
    apiGetAgency,
    apiUpdateAgencyRentalSettings,
    apiUploadAgencySignature,
    apiUploadAgencyStamp,
    apiUpdateAgencyArtworkSettings,
} from '@/services/LocationService'
import { currencyCode } from './shared'
import { isVerbGranted } from './PermissionChecklist'
import SettingsLayout from './SettingsLayout'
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

/**
 * Pre-filled defaults aligned with common Moroccan car-rental practice.
 * Used when an agency has no value saved yet, so the form is never blank.
 */
const MOROCCAN_DEFAULTS = {
    taxRate: '20',
    deposit: '5000',
    franchise: '5000',
    maxMileage: '1000',
    pricePerAdditionalKm: '2',
} as const

const emptyForm: RentalSettingsForm = {
    taxRate: MOROCCAN_DEFAULTS.taxRate,
    deposit: MOROCCAN_DEFAULTS.deposit,
    franchise: MOROCCAN_DEFAULTS.franchise,
    maxMileage: MOROCCAN_DEFAULTS.maxMileage,
    pricePerAdditionalKm: MOROCCAN_DEFAULTS.pricePerAdditionalKm,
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
            ? MOROCCAN_DEFAULTS.taxRate
            : String(Math.round(agency.default_tax_rate * 10000) / 100),
    deposit:
        agency.default_deposit_amount == null
            ? MOROCCAN_DEFAULTS.deposit
            : String(agency.default_deposit_amount),
    franchise:
        agency.default_franchise_amount == null
            ? MOROCCAN_DEFAULTS.franchise
            : String(agency.default_franchise_amount),
    maxMileage:
        agency.default_max_mileage == null
            ? MOROCCAN_DEFAULTS.maxMileage
            : String(agency.default_max_mileage),
    pricePerAdditionalKm:
        agency.default_price_per_additional_km == null
            ? MOROCCAN_DEFAULTS.pricePerAdditionalKm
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

const ARTWORK_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const ARTWORK_MAX_BYTES = 2 * 1024 * 1024

type SignatureMode = 'upload' | 'draw'

/**
 * The on-screen pad exports a PNG data URL; turning it into a File lets the
 * drawing reuse the same multipart upload as a scanned image.
 */
const dataUrlToFile = (dataUrl: string, filename: string): File => {
    const [header, base64] = dataUrl.split(',')
    const mime = /data:(.*?);/.exec(header)?.[1] ?? 'image/png'
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)

    for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index)
    }

    return new File([bytes], filename, { type: mime })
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
    const [signature, setSignature] = useState<string | null>(null)
    const [stamp, setStamp] = useState<string | null>(null)
    const [applySignature, setApplySignature] = useState(true)
    const [applyStamp, setApplyStamp] = useState(true)
    const [signatureMode, setSignatureMode] = useState<SignatureMode>('upload')
    const [padEmpty, setPadEmpty] = useState(true)
    const [uploadingSignature, setUploadingSignature] = useState(false)
    const [removingSignature, setRemovingSignature] = useState(false)
    const [uploadingStamp, setUploadingStamp] = useState(false)
    const [removingStamp, setRemovingStamp] = useState(false)
    const [updatingArtwork, setUpdatingArtwork] = useState(false)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const padRef = useRef<SignaturePadHandle>(null)

    useEffect(() => {
        let active = true

        apiGetAgency()
            .then((agency) => {
                if (active) {
                    setForm(fromAgency(agency))
                    setSignature(agency.signature)
                    setStamp(agency.stamp)
                    setApplySignature(agency.apply_signature)
                    setApplyStamp(agency.apply_stamp)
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

    const validateArtwork = (files: FileList | null): boolean | string => {
        const file = files?.[0]

        if (!file) {
            return true
        }

        if (!ARTWORK_MIME_TYPES.includes(file.type)) {
            return t(
                'settings.rental.agencySignatureType',
                'Upload a PNG, JPG or WebP image.',
            )
        }

        if (file.size > ARTWORK_MAX_BYTES) {
            return t(
                'settings.rental.agencySignatureSize',
                'The image must be 2 MB or smaller.',
            )
        }

        return true
    }

    const handleSignatureUpload = async (file: File): Promise<boolean> => {
        setUploadingSignature(true)

        try {
            const agency = await apiUploadAgencySignature(file)
            setSignature(agency.signature)
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.rental.agencySignatureSaved',
                        'Agency signature saved',
                    )}
                />,
            )

            return true
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencySignatureFailed',
                        'Could not save the agency signature',
                    )}
                />,
            )

            return false
        } finally {
            setUploadingSignature(false)
        }
    }

    const handleSignatureRemove = async () => {
        setRemovingSignature(true)

        try {
            const agency = await apiDeleteAgencySignature()
            setSignature(agency.signature)
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.rental.agencySignatureRemoved',
                        'Agency signature removed',
                    )}
                />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencySignatureRemoveFailed',
                        'Could not remove the agency signature',
                    )}
                />,
            )
        } finally {
            setRemovingSignature(false)
        }
    }

    const handleStampUpload = async (file: File): Promise<boolean> => {
        setUploadingStamp(true)

        try {
            const agency = await apiUploadAgencyStamp(file)
            setStamp(agency.stamp)
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.rental.agencyStampSaved',
                        'Agency stamp saved',
                    )}
                />,
            )

            return true
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencyStampFailed',
                        'Could not save the agency stamp',
                    )}
                />,
            )

            return false
        } finally {
            setUploadingStamp(false)
        }
    }

    const handleStampRemove = async () => {
        setRemovingStamp(true)

        try {
            const agency = await apiDeleteAgencyStamp()
            setStamp(agency.stamp)
            void mutate(AGENCY_SWR_KEY, agency, false)

            toast.push(
                <Notification
                    type="success"
                    title={t(
                        'settings.rental.agencyStampRemoved',
                        'Agency stamp removed',
                    )}
                />,
            )
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencyStampRemoveFailed',
                        'Could not remove the agency stamp',
                    )}
                />,
            )
        } finally {
            setRemovingStamp(false)
        }
    }

    const handleApplySignatureChange = async (checked: boolean) => {
        const previous = applySignature
        setApplySignature(checked)
        setUpdatingArtwork(true)

        try {
            const agency = await apiUpdateAgencyArtworkSettings({
                apply_signature: checked,
            })
            setApplySignature(agency.apply_signature)
            setApplyStamp(agency.apply_stamp)
            void mutate(AGENCY_SWR_KEY, agency, false)
        } catch {
            setApplySignature(previous)
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencySignatureApplyFailed',
                        'Could not update the signature setting',
                    )}
                />,
            )
        } finally {
            setUpdatingArtwork(false)
        }
    }

    const handleApplyStampChange = async (checked: boolean) => {
        const previous = applyStamp
        setApplyStamp(checked)
        setUpdatingArtwork(true)

        try {
            const agency = await apiUpdateAgencyArtworkSettings({
                apply_stamp: checked,
            })
            setApplySignature(agency.apply_signature)
            setApplyStamp(agency.apply_stamp)
            void mutate(AGENCY_SWR_KEY, agency, false)
        } catch {
            setApplyStamp(previous)
            toast.push(
                <Notification
                    type="danger"
                    title={t(
                        'settings.rental.agencyStampApplyFailed',
                        'Could not update the stamp setting',
                    )}
                />,
            )
        } finally {
            setUpdatingArtwork(false)
        }
    }

    const handleSignatureDrawSave = async () => {
        const dataUrl = padRef.current?.toDataURL()

        if (!dataUrl) {
            toast.push(
                <Notification
                    type="warning"
                    title={t(
                        'settings.rental.agencySignatureDrawRequired',
                        'Draw the signature first.',
                    )}
                />,
            )
            return
        }

        const saved = await handleSignatureUpload(
            dataUrlToFile(dataUrl, 'agency-signature.png'),
        )

        if (saved) {
            padRef.current?.clear()
            setPadEmpty(true)
        }
    }

    const visibilityPicker = (
        name: string,
        visible: boolean,
        onChange: (visible: boolean) => void,
    ) => (
        <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="text-xs text-gray-500 dark:text-gray-400">
                {t('settings.rental.showInReservation', 'Show in reservation form')}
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
                    {t('settings.rental.accessRestricted', 'Access restricted')}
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
        <SettingsLayout>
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
                    <>
                        <form
                            onSubmit={handleSubmit}
                            className="max-w-4xl rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                        >
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="block text-sm">
                                    <label htmlFor="rental-tax-rate" className="mb-1 block font-medium">
                                        {t('settings.rental.taxRate', 'Tax (%)')}
                                    </label>
                                    <Input
                                        id="rental-tax-rate"
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        placeholder="20"
                                        value={form.taxRate}
                                        onChange={(event) => update('taxRate', event.target.value)}
                                    />
                                    <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                                        {t(
                                            'settings.rental.taxRateHint',
                                            'Moroccan VAT default: 20%.',
                                        )}
                                    </span>
                                    {visibilityPicker(
                                        'show_tax_rate',
                                        form.showTaxRate,
                                        (visible) => update('showTaxRate', visible),
                                    )}
                                </div>
                                <div className="block text-sm">
                                    <label htmlFor="rental-deposit" className="mb-1 block font-medium">
                                        {t('settings.rental.deposit', 'Caution ({{currency}})', { currency: currencyCode() })}
                                    </label>
                                    <Input
                                        id="rental-deposit"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0"
                                        value={form.deposit}
                                        onChange={(event) => update('deposit', event.target.value)}
                                    />
                                    {visibilityPicker(
                                        'show_deposit_amount',
                                        form.showDeposit,
                                        (visible) => update('showDeposit', visible),
                                    )}
                                </div>
                                <div className="block text-sm">
                                    <label htmlFor="rental-franchise" className="mb-1 block font-medium">
                                        {t('settings.rental.franchise', 'Franchise ({{currency}})', { currency: currencyCode() })}
                                    </label>
                                    <Input
                                        id="rental-franchise"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0"
                                        value={form.franchise}
                                        onChange={(event) => update('franchise', event.target.value)}
                                    />
                                    {visibilityPicker(
                                        'show_franchise_amount',
                                        form.showFranchise,
                                        (visible) => update('showFranchise', visible),
                                    )}
                                </div>
                                <div className="block text-sm">
                                    <label htmlFor="rental-max-mileage" className="mb-1 block font-medium">
                                        {t('settings.rental.maxMileage', 'Maximum mileage (km)')}
                                    </label>
                                    <Input
                                        id="rental-max-mileage"
                                        type="number"
                                        min="0"
                                        step="1"
                                        placeholder="0"
                                        value={form.maxMileage}
                                        onChange={(event) => update('maxMileage', event.target.value)}
                                    />
                                    {visibilityPicker(
                                        'show_max_mileage',
                                        form.showMaxMileage,
                                        (visible) => update('showMaxMileage', visible),
                                    )}
                                </div>
                                <div className="block text-sm">
                                    <label htmlFor="rental-price-per-additional-km" className="mb-1 block font-medium">
                                        {t('settings.rental.pricePerAdditionalKm', 'Additional kilometer price ({{currency}}/km)', { currency: currencyCode() })}
                                    </label>
                                    <Input
                                        id="rental-price-per-additional-km"
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0"
                                        value={form.pricePerAdditionalKm}
                                        onChange={(event) => update('pricePerAdditionalKm', event.target.value)}
                                    />
                                    {visibilityPicker(
                                        'show_price_per_additional_km',
                                        form.showPricePerAdditionalKm,
                                        (visible) => update('showPricePerAdditionalKm', visible),
                                    )}
                                </div>
                            </div>

                            <div className="mt-6 flex items-start justify-between gap-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                                <div>
                                    <label htmlFor="color-reservation-rows" className="block text-sm font-medium">
                                        {t('settings.rental.colorRows', 'Color reservation rows by status')}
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
                                    onChange={(checked) => update('colorReservationRows', checked)}
                                />
                            </div>

                            <div className="mt-6 flex items-start justify-between gap-4 border-t border-gray-200 pt-4 dark:border-gray-700">
                                <div>
                                    <label htmlFor="digital-signature-enabled" className="block text-sm font-medium">
                                        {t('settings.rental.digitalSignature', 'Online contract signing')}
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
                                    onChange={(checked) => update('digitalSignatureEnabled', checked)}
                                />
                            </div>

                            <div className="mt-4 flex justify-end">
                                <Button type="submit" variant="solid" loading={saving}>
                                    {t('settings.rental.save', 'Save settings')}
                                </Button>
                            </div>
                        </form>

                        <div className="max-w-4xl rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                            <div className="block text-sm">
                                <label className="mb-1 block font-medium">
                                    {t('settings.rental.agencySignature', 'Agency signature')}
                                </label>
                                <p className="max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                    {t(
                                        'settings.rental.agencySignatureHint',
                                        'Upload an image or draw the signature online. It is printed on contracts and invoices next to “Le loueur”. Staff can still sign by hand when no signature is set.',
                                    )}
                                </p>
                            </div>

                            <Segment
                                className="mt-4 w-fit"
                                size="sm"
                                value={signatureMode}
                                onChange={(value) =>
                                    setSignatureMode(value as SignatureMode)
                                }
                            >
                                <Segment.Item value="upload">
                                    {t(
                                        'settings.rental.agencySignatureModeUpload',
                                        'Upload image',
                                    )}
                                </Segment.Item>
                                <Segment.Item value="draw">
                                    {t(
                                        'settings.rental.agencySignatureModeDraw',
                                        'Draw online',
                                    )}
                                </Segment.Item>
                            </Segment>

                            {signatureMode === 'upload' ? (
                                <div className="mt-3 flex flex-wrap items-end gap-3">
                                    <Upload
                                        className="w-fit"
                                        accept="image/png,image/jpeg,image/webp"
                                        showList={false}
                                        uploadLimit={1}
                                        disabled={uploadingSignature}
                                        beforeUpload={validateArtwork}
                                        onChange={(file) => void handleSignatureUpload(file)}
                                    >
                                        <div className="flex h-24 w-64 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 p-2 dark:border-gray-600 dark:bg-gray-800">
                                            {signature ? (
                                                <img
                                                    src={signature}
                                                    alt={t('settings.rental.agencySignaturePreview', 'Agency signature')}
                                                    className="max-h-20 max-w-full object-contain"
                                                />
                                            ) : (
                                                <span className="text-center text-xs text-gray-500 dark:text-gray-400">
                                                    {t('settings.rental.agencySignatureEmpty', 'Click to upload a PNG or JPG image')}
                                                </span>
                                            )}
                                        </div>
                                    </Upload>
                                    {signature ? (
                                        <Button
                                            type="button"
                                            variant="default"
                                            size="sm"
                                            loading={removingSignature}
                                            onClick={handleSignatureRemove}
                                        >
                                            {t('settings.rental.agencySignatureRemove', 'Remove signature')}
                                        </Button>
                                    ) : null}
                                </div>
                            ) : (
                                <div className="mt-3 max-w-xl">
                                    {signature ? (
                                        <div className="mb-3 flex items-center gap-3">
                                            <img
                                                src={signature}
                                                alt={t('settings.rental.agencySignaturePreview', 'Agency signature')}
                                                className="h-16 w-48 rounded-lg border border-gray-200 bg-white object-contain p-1 dark:border-gray-700"
                                            />
                                            <span className="text-xs text-gray-500 dark:text-gray-400">
                                                {t(
                                                    'settings.rental.agencySignatureCurrent',
                                                    'Current saved signature',
                                                )}
                                            </span>
                                        </div>
                                    ) : null}
                                    <SignaturePad
                                        ref={padRef}
                                        onChange={setPadEmpty}
                                        hint={t(
                                            'settings.rental.agencySignatureDrawPlaceholder',
                                            'Draw the signature here',
                                        )}
                                    />
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <Button
                                            type="button"
                                            variant="solid"
                                            size="sm"
                                            loading={uploadingSignature}
                                            disabled={padEmpty || uploadingSignature}
                                            onClick={() => void handleSignatureDrawSave()}
                                        >
                                            {t(
                                                'settings.rental.agencySignatureDrawSave',
                                                'Save drawn signature',
                                            )}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="default"
                                            size="sm"
                                            disabled={padEmpty || uploadingSignature}
                                            onClick={() => padRef.current?.clear()}
                                        >
                                            {t(
                                                'settings.rental.agencySignatureDrawClear',
                                                'Clear',
                                            )}
                                        </Button>
                                        {signature ? (
                                            <Button
                                                type="button"
                                                variant="default"
                                                size="sm"
                                                loading={removingSignature}
                                                onClick={handleSignatureRemove}
                                            >
                                                {t('settings.rental.agencySignatureRemove', 'Remove signature')}
                                            </Button>
                                        ) : null}
                                    </div>
                                </div>
                            )}

                            <div className="mt-4 flex items-start justify-between gap-4 border-t border-gray-200 pt-3 dark:border-gray-700">
                                <div>
                                    <label
                                        htmlFor="apply-signature"
                                        className="block text-sm font-medium"
                                    >
                                        {t(
                                            'settings.rental.agencySignatureApply',
                                            'Apply the signature on reservations',
                                        )}
                                    </label>
                                    <p className="mt-1 max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                        {t(
                                            'settings.rental.agencySignatureApplyHint',
                                            'When unchecked, new reservations are issued without the signature. Contracts already issued keep theirs.',
                                        )}
                                    </p>
                                </div>
                                <Switcher
                                    id="apply-signature"
                                    name="apply_signature"
                                    checked={applySignature}
                                    disabled={updatingArtwork}
                                    onChange={(checked) =>
                                        void handleApplySignatureChange(checked)
                                    }
                                />
                            </div>
                        </div>

                        <div className="max-w-4xl rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                            <div className="block text-sm">
                                <label className="mb-1 block font-medium">
                                    {t('settings.rental.agencyStamp', 'Agency stamp')}
                                </label>
                                <p className="max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                    {t(
                                        'settings.rental.agencyStampHint',
                                        'Upload an image of the official agency stamp. It is printed on contracts and invoices next to the signature.',
                                    )}
                                </p>
                            </div>

                            <div className="mt-3 flex flex-wrap items-end gap-3">
                                <Upload
                                    className="w-fit"
                                    accept="image/png,image/jpeg,image/webp"
                                    showList={false}
                                    uploadLimit={1}
                                    disabled={uploadingStamp}
                                    beforeUpload={validateArtwork}
                                    onChange={(file) => void handleStampUpload(file)}
                                >
                                    <div className="flex h-24 w-64 items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 p-2 dark:border-gray-600 dark:bg-gray-800">
                                        {stamp ? (
                                            <img
                                                src={stamp}
                                                alt={t('settings.rental.agencyStampPreview', 'Agency stamp')}
                                                className="max-h-20 max-w-full object-contain"
                                            />
                                        ) : (
                                            <span className="text-center text-xs text-gray-500 dark:text-gray-400">
                                                {t('settings.rental.agencyStampEmpty', 'Click to upload a PNG or JPG image')}
                                            </span>
                                        )}
                                    </div>
                                </Upload>
                                {stamp ? (
                                    <Button
                                        type="button"
                                        variant="default"
                                        size="sm"
                                        loading={removingStamp}
                                        onClick={handleStampRemove}
                                    >
                                        {t('settings.rental.agencyStampRemove', 'Remove stamp')}
                                    </Button>
                                ) : null}
                            </div>

                            <div className="mt-4 flex items-start justify-between gap-4 border-t border-gray-200 pt-3 dark:border-gray-700">
                                <div>
                                    <label
                                        htmlFor="apply-stamp"
                                        className="block text-sm font-medium"
                                    >
                                        {t(
                                            'settings.rental.agencyStampApply',
                                            'Apply the stamp on reservations',
                                        )}
                                    </label>
                                    <p className="mt-1 max-w-xl text-xs text-gray-500 dark:text-gray-400">
                                        {t(
                                            'settings.rental.agencyStampApplyHint',
                                            'When unchecked, new reservations are issued without the stamp. Contracts already issued keep theirs.',
                                        )}
                                    </p>
                                </div>
                                <Switcher
                                    id="apply-stamp"
                                    name="apply_stamp"
                                    checked={applyStamp}
                                    disabled={updatingArtwork}
                                    onChange={(checked) =>
                                        void handleApplyStampChange(checked)
                                    }
                                />
                            </div>
                        </div>
                    </>
                )}
            </div>
        </SettingsLayout>
    )
}

export default RentalSettings