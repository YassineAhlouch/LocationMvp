import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForm, Controller, useFieldArray } from 'react-hook-form'
import type { FieldErrors, Resolver } from 'react-hook-form'
import { useNavigate } from 'react-router'
import dayjs from 'dayjs'
import Button from '@/components/ui/Button'
import Select from '@/components/ui/Select'
import Input from '@/components/ui/Input'
import Tag from '@/components/ui/Tag'
import Dialog from '@/components/ui/Dialog'
import { Form, FormItem } from '@/components/ui/Form'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { CustomOption, SingleOption } from '@/components/ui/Select/types'
import Container from '@/components/shared/Container'
import IconFrame from '@/components/shared/IconFrame'
import OverflowTabs from '@/components/shared/OverflowTabs'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import { LiAdd, LiBank, LiCalendar, LiCar, LiReceipt } from '@/icons'
import classNames from '@/utils/classNames'
import {
    apiCreateReservation,
    apiUpdateReservation,
    apiGetCarAvailability,
    apiGetClientAvailability,
    apiGetCars,
    apiGetClients,
    apiGetPayments,
    apiCreatePayment,
    apiQuoteReservation,
    apiGetAgency,
} from '@/services/LocationService'
import type {
    Agency,
    CarAvailabilityConflict,
    CarStatus,
    Client,
    Payment,
    PaymentMethod,
    PaymentRecordStatus,
    PaymentStatus,
    PricingQuote,
    Reservation,
    ReservationPayload,
    ReservationStatus,
} from '@/@types/location'
import ClientForm from './ClientForm'
import useTranslation from '@/utils/hooks/useTranslation'
import usePermissions from '@/utils/hooks/usePermissions'
import {
    money,
    currencyCode,
    formatDateTime,
    apiErrorMessage,
    reservationStatusTone,
    paymentStatusTone,
    tagToneClass,
} from '../shared'
import type { TagTone, Translator } from '../shared'

type ExtraRow = {
    name: string
    description?: string
    pricing_type: 'fixed' | 'daily'
    quantity: string
    unit_price: string
}

type PaymentRow = {
    payment_date: string
    amount: string
    method: PaymentMethod
    status: PaymentRecordStatus
    reference?: string
}

type AddPaymentValues = {
    payment_date: string
    amount: string
    method?: PaymentMethod
    status: PaymentRecordStatus
    reference?: string
    notes?: string
}

type ReservationFormValues = {
    car_id?: number
    primary_client_id?: number
    secondary_client_id?: number
    pickup_location?: string
    return_location?: string
    pickup_datetime: string
    expected_return_datetime: string
    daily_rate?: string
    discount_amount?: string
    tax_rate?: string
    deposit_amount?: string
    franchise_amount?: string
    max_mileage?: string
    price_per_additional_km?: string
    /** Lifecycle status; create shows startup choices only, edit allows moves. */
    status?: ReservationStatus
    /** Reason captured when moving to cancelled from the edit form. */
    status_reason?: string
    extras: ExtraRow[]
    /** Optional initial payments — several instalments allowed. */
    payments: PaymentRow[]
    remarks?: string
}

/**
 * The full reservation status flow, shown in the create-form dropdown so the
 * team sees how a reservation moves. Only the startup statuses are
 * selectable at creation; the rest are disabled guide entries reached from
 * the reservation list (lifecycle actions).
 */
type StatusFlowOption = { hint?: string }

const startupStatusOptions = (
    t: Translator,
): SingleOption<StatusFlowOption>[] => [
    {
        value: 'pending',
        label: t('reservations.status.pending', 'Pending'),
        hint: t('reservations.statusHint.created', 'Created'),
    },
    {
        value: 'confirmed',
        label: t('reservations.status.confirmed', 'Confirmed'),
        hint: t('reservations.statusHint.talkedToClient', 'Talked to client'),
    },
    {
        value: 'reserved',
        label: t('reservations.status.reserved', 'Reserved'),
        hint: t('reservations.statusHint.phoneHold', 'Phone hold'),
    },
    {
        value: 'active',
        label: t('reservations.status.active', 'Active'),
        hint: t(
            'reservations.statusHint.clientSignedContract',
            'Client signed the contract',
        ),
        disabled: true,
    },
    {
        value: 'completed',
        label: t('reservations.status.completed', 'Completed'),
        hint: t('reservations.statusHint.carReturned', 'Car returned'),
        disabled: true,
    },
    {
        value: 'cancelled',
        label: t('reservations.status.cancelled', 'Cancelled'),
        hint: t('reservations.statusHint.tripCancelled', 'Trip cancelled'),
        disabled: true,
    },
    {
        value: 'extended',
        label: t('reservations.form.extendedStatus', 'Extended'),
        hint: t(
            'reservations.statusHint.moreDaysAdded',
            'More days added — status stays',
        ),
        disabled: true,
    },
]

/**
 * Edit-mode status choices: the current status plus every legal next step in
 * the state machine. Targets the backend would reject — and No show, which is
 * always driven from the list with a mandatory reason — stay disabled.
 */
const editStatusTargets: Record<ReservationStatus, ReservationStatus[]> = {
    pending: ['confirmed', 'reserved', 'cancelled'],
    confirmed: ['active', 'cancelled'],
    reserved: ['confirmed', 'active', 'cancelled'],
    active: ['completed'],
    completed: [],
    cancelled: [],
    no_show: [],
}

const editStatusHintKeys: Record<ReservationStatus, string> = {
    pending: 'created',
    confirmed: 'talkedToClient',
    reserved: 'phoneHold',
    active: 'contractSigned',
    completed: 'carReturned',
    cancelled: 'tripCancelled',
    no_show: 'clientNeverShowed',
}

const editStatusFlowOptions = (
    current: ReservationStatus,
    t: Translator,
): SingleOption<StatusFlowOption>[] => {
    const targets = editStatusTargets[current] ?? []
    const order: ReservationStatus[] = [
        'pending',
        'confirmed',
        'reserved',
        'active',
        'completed',
        'cancelled',
    ]

    return order.map((value) => ({
        value,
        label: t(`reservations.status.${value}`, value),
        hint:
            value === current
                ? t('reservations.statusHint.currentStatus', 'Current status')
                : t(
                      `reservations.statusHint.${editStatusHintKeys[value]}`,
                      value,
                  ),
        disabled: value !== current && !targets.includes(value),
    }))
}

/**
 * Sectioned layout (mirrors apps/sales ProductDetails): a tabbed header
 * switches between Trip / Basic info / Pricing / Payment sections. Trip leads
 * so the dates are picked before the car, which lets the picker show the real
 * availability for the chosen window.
 */
const reservationFormSectionList: {
    labelKey: string
    value: string
    fields: (keyof ReservationFormValues)[]
}[] = [
    {
        labelKey: 'reservations.form.tabs.trip',
        value: 'trip',
        fields: ['pickup_datetime', 'expected_return_datetime'],
    },
    {
        labelKey: 'reservations.form.tabs.basic',
        value: 'basicInfo',
        fields: [
            'car_id',
            'primary_client_id',
            'secondary_client_id',
            'status',
        ],
    },
    {
        labelKey: 'reservations.form.tabs.pricing',
        value: 'pricing',
        fields: [
            'daily_rate',
            'discount_amount',
            'tax_rate',
            'deposit_amount',
            'franchise_amount',
            'max_mileage',
            'price_per_additional_km',
            'extras',
        ],
    },
    { labelKey: 'reservations.form.tabs.payment', value: 'payment', fields: ['payments'] },
]

const SectionContainer = ({
    show,
    children,
}: {
    show: boolean
    children: ReactNode
}) => {
    return <div className={show ? 'space-y-6' : 'hidden'}>{children}</div>
}

type FormSectionCardProps = {
    title: string
    description?: string
    children: ReactNode
}

const FormSectionCard = ({
    title,
    description,
    children,
}: FormSectionCardProps) => {
    return (
        <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-gray-100 pb-3 dark:border-gray-700/70">
                <div>
                    <h5 className="dark:text-gray-100">{title}</h5>
                    {description && (
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {description}
                        </p>
                    )}
                </div>
            </div>
            {children}
        </div>
    )
}

const paymentMethodOptions = (t: Translator) => [
    { value: 'cash', label: t('reservations.form.methodCash', 'Cash') },
    { value: 'card', label: t('reservations.form.methodCard', 'Card') },
    { value: 'transfer', label: t('reservations.form.methodTransfer', 'Transfer') },
]

const paymentRecordStatusOptions = (t: Translator) => [
    { value: 'paid', label: t('reservations.payment.paid', 'Paid') },
    { value: 'pending', label: t('reservations.status.pending', 'Pending') },
]

const extrasPricingTypeOptions = (t: Translator) => [
    { value: 'fixed', label: t('reservations.form.pricingFixed', 'Fixed') },
    { value: 'daily', label: t('reservations.form.pricingDaily', 'Daily') },
] as const

type RentalWindowValues = {
    pickup_datetime?: string
    expected_return_datetime?: string
}

/**
 * The backend enforces this window too, but validating it here keeps the error
 * next to the return field and in the user's language instead of surfacing a
 * raw English 422 toast after submit.
 */
const rentalWindowRefinement =
    (t: Translator) =>
    (values: RentalWindowValues, context: z.RefinementCtx): void => {
        if (!values.pickup_datetime || !values.expected_return_datetime) {
            return
        }

        if (
            !dayjs(values.expected_return_datetime).isAfter(
                dayjs(values.pickup_datetime),
            )
        ) {
            context.addIssue({
                code: 'custom',
                path: ['expected_return_datetime'],
                message: t(
                    'reservations.form.validation.returnAfterPickup',
                    'The return date and time must be after the pickup date and time.',
                ),
            })
        }
    }

const reservationBaseSchema = (t: Translator) =>
    z
        .object({
        car_id: z.number({ message: t('reservations.form.validation.carRequired', 'Car is required') }),
        primary_client_id: z.number({
            message: t('reservations.form.validation.primaryClientRequired', 'Primary client is required'),
        }),
        secondary_client_id: z.number().optional(),
        pickup_datetime: z.string().min(1, t('reservations.form.validation.pickupRequired', 'Pickup datetime is required')),
        expected_return_datetime: z
            .string()
            .min(1, t('reservations.form.validation.returnRequired', 'Expected return datetime is required')),
        pickup_location: z.string().optional(),
        return_location: z.string().optional(),
        daily_rate: z.string().optional(),
        discount_amount: z.string().optional(),
        tax_rate: z.string().optional(),
        deposit_amount: z.string().optional(),
        franchise_amount: z.string().optional(),
        max_mileage: z.string().optional(),
        price_per_additional_km: z.string().optional(),
        status: z.enum(['pending', 'confirmed', 'reserved']).optional(),
        extras: z
            .array(
                z.object({
                    name: z.string().min(1, t('reservations.form.validation.nameRequired', 'Name is required')),
                    description: z.string().optional(),
                    pricing_type: z.enum(['fixed', 'daily']),
                    quantity: z
                        .string()
                        .regex(/^\d+$/, t('reservations.form.validation.quantityRequired', 'Quantity is required'))
                        .refine((value) => Number(value) >= 1, t('reservations.form.validation.atLeastOne', 'At least 1')),
                    unit_price: z
                        .string()
                        .regex(/^\d+(\.\d+)?$/, t('reservations.form.validation.unitPriceRequired', 'Unit price is required'))
                        .refine((value) => Number(value) >= 0, t('reservations.form.validation.notNegative', 'Not negative')),
                }),
            )
            .optional(),
        payments: z
            .array(
                z.object({
                    payment_date: z.string().optional(),
                    amount: z
                        .string()
                        .regex(/^\d+(\.\d+)?$/, t('reservations.form.validation.amountRequired', 'Amount is required'))
                        .refine(
                            (value) => Number(value) > 0,
                            t('reservations.form.validation.amountPositive', 'Amount must be greater than 0'),
                        ),
                    method: z.enum(['cash', 'card', 'transfer']),
                    status: z.enum(['paid', 'pending']),
                    reference: z.string().optional(),
                }),
            )
            .optional(),
        remarks: z.string().optional(),
    })

const reservationSchema = (t: Translator) =>
    reservationBaseSchema(t).superRefine(rentalWindowRefinement(t))

/**
 * Edit-mode schema: the status field accepts every lifecycle value the STATE
 * MACHINE permits (the backend still rejects illegal moves) and a reason can
 * ride along with a cancellation.
 */
const editReservationSchema = (t: Translator) =>
    reservationBaseSchema(t)
        .extend({
            status: z
                .enum([
                    'pending',
                    'confirmed',
                    'reserved',
                    'active',
                    'completed',
                    'cancelled',
                    'no_show',
                ])
                .optional(),
            status_reason: z.string().max(500).optional(),
        })
        .superRefine(rentalWindowRefinement(t))

const addPaymentSchema = (t: Translator) =>
    z.object({
    payment_date: z.string().optional(),
    amount: z
        .string()
        .regex(/^\d+(\.\d+)?$/, t('reservations.form.validation.amountRequired', 'Amount is required'))
        .refine((value) => Number(value) > 0, t('reservations.form.validation.amountPositive', 'Amount must be greater than 0')),
    method: z.enum(['cash', 'card', 'transfer']),
    status: z.enum(['paid', 'pending']),
    reference: z.string().optional(),
    notes: z.string().optional(),
})

const toDateTimeLocal = (value?: string | null) =>
    value ? dayjs(value).format('YYYY-MM-DDTHH:mm') : ''

// ---- Coloured status choices -----------------------------------------------

const paymentRecordStatusTone: Record<PaymentRecordStatus, TagTone> = {
    paid: 'success',
    pending: 'warning',
    refunded: 'error',
}

const reservationChoiceTone = (value: string): TagTone =>
    reservationStatusTone[value as ReservationStatus] ?? 'default'

const paymentRecordChoiceTone = (value: string): TagTone =>
    paymentRecordStatusTone[value as PaymentRecordStatus] ?? 'default'

const statusChipClass: Record<TagTone, string> = {
    success: 'bg-success-subtle text-success',
    error: 'bg-error-subtle text-error',
    warning: 'bg-warning-subtle text-warning',
    primary: 'bg-primary-subtle text-primary',
    purple: 'bg-[#44238e17] text-[#44238e] dark:bg-[#44238e91] dark:text-[#c2b0eb]',
    neutral: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    default: 'bg-gray-100 text-gray-500',
}

const makeStatusOptionRenderer =
    (toneFor: (value: string) => TagTone): CustomOption<object> =>
    ({ option, selected, CheckIcon }) => {
        const tone = toneFor(String(option.value))
        return (
            <div className="flex w-full items-center justify-between">
                <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusChipClass[tone]}`}
                >
                    {option.label}
                </span>
                {selected && CheckIcon}
            </div>
        )
    }

const makeStatusInputDisplay =
    (toneFor: (value: string) => TagTone) =>
    (selectedItem: SingleOption<object> | null) => {
        const tone = selectedItem
            ? toneFor(String(selectedItem.value))
            : 'default'
        return (
            <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusChipClass[tone]}`}
            >
                {selectedItem?.label}
            </span>
        )
    }

/**
 * Dropdown row for the status flow: a tone chip plus a short hint of where
 * the status sits in the lifecycle. Disabled entries fade so it's obvious
 * they are reached later from the reservation list.
 */
const makeStatusFlowOptionRenderer =
    (toneFor: (value: string) => TagTone): CustomOption<StatusFlowOption> =>
    ({ option, selected, CheckIcon }) => {
        const tone = toneFor(String(option.value))
        return (
            <div className="flex w-full items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                    <span
                        className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusChipClass[tone]} ${option.disabled ? 'opacity-50' : ''}`}
                    >
                        {option.label}
                    </span>
                    {option.hint && (
                        <span className="truncate text-xs text-gray-400 dark:text-gray-500">
                            {option.hint}
                        </span>
                    )}
                </span>
                {selected && CheckIcon}
            </div>
        )
    }

// ---- Car availability ------------------------------------------------------

/**
 * A car option as the booking form needs it. `status`/`isActive` are optional
 * because the currently-selected car of an edited reservation may not be part
 * of the loaded page; such an option shows no availability badge. `conflicts`
 * carries the bookings the availability probe found in the chosen window.
 */
type CarOption = {
    value: number
    label: string
    status?: CarStatus
    isActive?: boolean
    conflicts?: CarAvailabilityConflict[]
    /** Whether both pickup and return dates are filled in the form. */
    windowChosen?: boolean
    /** Whether this car is the one currently picked in the form. */
    isChosen?: boolean
}

/**
 * A car parked off the road (in the shop or decommissioned) can never be
 * booked, whatever the dates. Its live `available`/`reserved`/`rented` status
 * is only a "right now" view and must not gate a future booking.
 */
const isCarOffRoad = (option: SingleOption<CarOption>): boolean =>
    option.status === 'maintenance' ||
    option.status === 'inactive' ||
    option.isActive === false

/**
 * Bookability is period-based: a car is available when it is not off the road
 * and the availability probe found no reservation overlapping the chosen
 * window. A car rented today but free next week stays selectable.
 */
const isCarAvailable = (option: SingleOption<CarOption>): boolean =>
    !isCarOffRoad(option) && (option.conflicts?.length ?? 0) === 0

const CarOptionBadge = ({ option }: { option: SingleOption<CarOption> }) => {
    const { t } = useTranslation()

    if (!option.status) {
        return null
    }

    const conflicts = option.conflicts ?? []
    const offRoad = isCarOffRoad(option)
    const available = isCarAvailable(option)

    // With no pickup/return picked, the period is unknown: judge nothing and
    // only flag cars that are off the road.
    if (option.windowChosen === false && !offRoad) {
        return null
    }

    const reason = offRoad
        ? option.status === 'maintenance'
            ? t(
                  'reservations.form.inMaintenance',
                  'In maintenance — not bookable',
              )
            : t(
                  'reservations.form.notActiveFleet',
                  'Not active in the fleet — not bookable',
              )
        : conflicts.length > 0
          ? t('reservations.form.bookedInPeriod', 'Booked in this period: {{numbers}}', {
                numbers: conflicts
                    .map((conflict) => conflict.reservation_number)
                    .join(', '),
            })
          : undefined

    // A period clash on the car the user is picking is an error worth flagging
    // in red; the same clash on the rest of the fleet is just information.
    const tone: TagTone = available
        ? 'success'
        : offRoad || option.isChosen
          ? 'error'
          : 'warning'

    return (
        <span
            className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusChipClass[tone]}`}
            title={reason}
        >
            {available
                ? t('reservations.form.carAvailable', 'Available')
                : t('reservations.form.carUnavailable', 'Unavailable')}
        </span>
    )
}

const carOptionRenderer: CustomOption<CarOption> = ({
    option,
    selected,
    CheckIcon,
}) => (
    <div
        className={classNames(
            'flex w-full items-center justify-between gap-3',
            !isCarAvailable(option) && 'opacity-60',
        )}
    >
        <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{option.label}</span>
            <CarOptionBadge option={option} />
        </span>
        {selected && CheckIcon}
    </div>
)

const carInputDisplay = (selectedItem: SingleOption<CarOption> | null) =>
    selectedItem ? (
        <span className="flex items-center gap-2">
            <span className="truncate">{selectedItem.label}</span>
            <CarOptionBadge option={selectedItem} />
        </span>
    ) : null

// ---- Payload building ------------------------------------------------------

const buildPayload = (
    values: ReservationFormValues,
    reservation?: Reservation | null,
): ReservationPayload => {
    const payload: ReservationPayload = {
        car_id: values.car_id as number,
        primary_client_id: values.primary_client_id as number,
        pickup_location: values.pickup_location?.trim() || null,
        return_location: values.return_location?.trim() || null,
        pickup_datetime: values.pickup_datetime.replace('T', ' '),
        expected_return_datetime: values.expected_return_datetime.replace(
            'T',
            ' ',
        ),
        remarks: values.remarks?.trim() || null,
    }

    if (values.secondary_client_id) {
        payload.secondary_client_id = values.secondary_client_id
    }

    // Send a status only when it actually moves: on create the default
    // "pending" is implicit, on edit the untouched status must not be
    // re-submitted (the backend would reject a no-op transition).
    const initialStatus = reservation?.status ?? 'pending'
    if (values.status && values.status !== initialStatus) {
        payload.status = values.status
        if (values.status_reason?.trim()) {
            payload.status_reason = values.status_reason.trim()
        }
    }

    const rate = values.daily_rate?.trim()
    if (rate) {
        payload.daily_rate = Number(rate)
    }
    const discount = values.discount_amount?.trim()
    if (discount) {
        payload.discount_amount = Number(discount)
    }
    const taxRate = values.tax_rate?.trim()
    if (taxRate) {
        // The input is a percentage; the engine and snapshot store a fraction.
        payload.tax_rate = Number(taxRate) / 100
    }
    const deposit = values.deposit_amount?.trim()
    if (deposit) {
        payload.deposit_amount = Number(deposit)
    }
    const franchise = values.franchise_amount?.trim()
    if (franchise) {
        payload.franchise_amount = Number(franchise)
    }
    const maxMileage = values.max_mileage?.trim()
    if (maxMileage) {
        payload.max_mileage = Number(maxMileage)
    }
    const pricePerKm = values.price_per_additional_km?.trim()
    if (pricePerKm) {
        payload.price_per_additional_km = Number(pricePerKm)
    }

    const extras = (values.extras ?? []).filter(
        (row) => row.name?.trim() !== '',
    )
    // On create, send whatever was typed. On edit, the extras are editable
    // too, so send them only when they actually moved (including clearing the
    // list) — an untouched list must not churn the snapshot rows.
    const extrasDiffer =
        reservation != null
            ? extras.length !== (reservation.extras?.length ?? 0) ||
              extras.some((row, index) => {
                  const snapshot = reservation.extras?.[index]

                  return (
                      !snapshot ||
                      row.name.trim() !== snapshot.name ||
                      row.pricing_type !== snapshot.pricing_type ||
                      Number(row.quantity) !== snapshot.quantity ||
                      Number(row.unit_price) !== Number(snapshot.unit_price)
                  )
              })
            : extras.length > 0

    if (extrasDiffer) {
        payload.extras = extras.map((row) => ({
            name: row.name.trim(),
            description: row.description?.trim() || null,
            pricing_type: row.pricing_type,
            quantity: Number(row.quantity),
            unit_price: Number(row.unit_price),
        }))
    }

    const payments = (values.payments ?? []).filter(
        (row) => row.amount?.trim() !== '',
    )
    if (payments.length > 0) {
        payload.payments = payments.map((row) => ({
            amount: Number(row.amount),
            method: row.method,
            status: row.status,
            payment_date: row.payment_date
                ? row.payment_date.replace('T', ' ')
                : undefined,
            reference: row.reference?.trim() || null,
        }))
    }

    return payload
}

const defaultsFor = (
    reservation?: Reservation | null,
    initialDate?: Date | null,
): ReservationFormValues => {
    // Create-only: seed the schedule from a calendar day click (09:00 to
    // 09:00 next day). Ignored in edit mode, where the record wins.
    const seedPickup =
        !reservation && initialDate
            ? dayjs(initialDate).hour(9).minute(0).second(0)
            : null
    const seedReturn = seedPickup ? seedPickup.add(1, 'day') : null

    return {
        car_id: reservation?.car?.id,
        primary_client_id: reservation?.primary_client?.id,
        secondary_client_id: reservation?.secondary_client?.id,
        pickup_location: reservation?.pickup_location ?? '',
        return_location: reservation?.return_location ?? '',
        pickup_datetime: reservation
            ? toDateTimeLocal(reservation.pickup_datetime)
            : seedPickup
              ? seedPickup.format('YYYY-MM-DDTHH:mm')
              : '',
        expected_return_datetime: reservation
            ? toDateTimeLocal(reservation.expected_return_datetime)
            : seedReturn
              ? seedReturn.format('YYYY-MM-DDTHH:mm')
              : '',
        daily_rate: reservation?.daily_rate
            ? String(reservation.daily_rate)
            : '',
        discount_amount: reservation?.discount_amount
            ? String(reservation.discount_amount)
            : '',
        // Stored as a fraction (0.2); the field is a percentage (20).
        tax_rate: String(
            Math.round((reservation?.tax_rate ?? 0.2) * 10000) / 100,
        ),
        deposit_amount: reservation?.deposit_amount
            ? String(reservation.deposit_amount)
            : '',
        franchise_amount: reservation?.franchise_amount
            ? String(reservation.franchise_amount)
            : '0',
        max_mileage: reservation?.max_mileage ? String(reservation.max_mileage) : '0',
        price_per_additional_km: reservation?.price_per_additional_km
            ? String(reservation.price_per_additional_km)
            : '0',
        status: reservation?.status ?? 'pending',
        status_reason: '',
        extras: (reservation?.extras ?? []).map((extra) => ({
            name: extra.name,
            description: '',
            pricing_type: extra.pricing_type,
            quantity: String(extra.quantity),
            unit_price: String(extra.unit_price),
        })),
        payments: [],
        remarks: reservation?.remarks ?? '',
    }
}

const addPaymentDefaults = (): AddPaymentValues => ({
    payment_date: dayjs().format('YYYY-MM-DDTHH:mm'),
    amount: '',
    method: 'cash',
    status: 'paid',
    reference: '',
    notes: '',
})

type ReservationFormProps = {
    reservation: Reservation | null
    /** Used by dialogs to (re)fetch options and reset on each open. */
    isOpen?: boolean
    /**
     * Create-only: a calendar day (or any date) used to seed the pickup and
     * return schedule when the form opens from the calendar.
     */
    initialDate?: Date | null
    onCancel: () => void
    onSaved: () => void
    /** Optional left column rendered next to the sections (e.g. change history). */
    sidebar?: ReactNode
    /** Rendered inside a dialog instead of a full page. */
    embedded?: boolean
}

const ReservationForm = ({
    reservation,
    isOpen = true,
    initialDate = null,
    onCancel,
    onSaved,
    sidebar,
    embedded = false,
}: ReservationFormProps) => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const isEditing = reservation !== null
    const navigate = useNavigate()
    const [selectedSection, setSelectedSection] = useState(
        reservationFormSectionList[0].value,
    )
    const [invalidFields, setInvalidFields] = useState<string[]>([])
    const [cars, setCars] = useState<SingleOption<CarOption>[]>([])
    const [clients, setClients] = useState<{ value: number; label: string }[]>(
        [],
    )
    const [clientsLoading, setClientsLoading] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [clientDialogTarget, setClientDialogTarget] = useState<
        'primary' | 'secondary' | null
    >(null)

    // Edit mode: the reservation's ledger plus the add-payment form.
    const [payments, setPayments] = useState<Payment[]>([])
    const [paymentsLoading, setPaymentsLoading] = useState(false)
    const [showAddPayment, setShowAddPayment] = useState(false)
    const [paymentSubmitting, setPaymentSubmitting] = useState(false)

    // Create mode: the live quote (exact backend engine) that drives the
    // generated payment status at the bottom of the payment section.
    const [quote, setQuote] = useState<PricingQuote | null>(null)
    const [quoteFetching, setQuoteFetching] = useState(false)
    const quoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const quoteSeq = useRef(0)

    // Create mode: agency-level rental defaults used to prefill the form.
    // Existing reservations keep their own frozen snapshots instead.
    const [agencyDefaults, setAgencyDefaults] = useState<Agency | null>(null)

    // Booking window: car id → the bookings holding it for the dates currently
    // in the form. Empty while the dates are incomplete or every car is free.
    const [carConflicts, setCarConflicts] = useState<
        Record<number, CarAvailabilityConflict[]>
    >({})
    const availabilityTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const availabilitySeq = useRef(0)

    // Client double-booking warning: advisory only, the form still submits.
    const [clientConflicts, setClientConflicts] = useState<
        CarAvailabilityConflict[]
    >([])
    const clientAvailabilityTimer = useRef<ReturnType<
        typeof setTimeout
    > | null>(null)
    const clientAvailabilitySeq = useRef(0)

    // Car default prices, used only as the fallback estimate while a quote
    // is not resolved (the quote itself is authoritative).
    const carPrices = useRef(new Map<number, number>())

    // Insurance excess defaults, copied into a new booking when its car is
    // picked. An existing reservation keeps its own frozen snapshot.
    const carFranchises = useRef(new Map<number, number>())

    // Labels for cars not present on the loaded page (e.g. an edited
    // reservation whose car was paginated out), so the field still shows it.
    const carLabels = useRef(new Map<number, string>())

    // Every fetched client is remembered by id so a selected option keeps a
    // label even when the current search page does not include it.
    const clientLabels = useRef(new Map<number, string>())
    const clientSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const clientRequestSeq = useRef(0)

    const reservationResolver = useMemo(
        () =>
            zodResolver(
                isEditing ? editReservationSchema(t) : reservationSchema(t),
            ) as unknown as Resolver<ReservationFormValues>,
        [isEditing, t],
    )

    const formMethods = useForm<ReservationFormValues>({
        resolver: reservationResolver,
        defaultValues: defaultsFor(reservation, initialDate),
    })

    const {
        handleSubmit,
        control,
        reset,
        setValue,
        watch,
        trigger,
        formState: { errors },
    } = formMethods

    const {
        handleSubmit: handleAddPaymentSubmit,
        control: addPaymentControl,
        reset: resetAddPayment,
        formState: { errors: addPaymentErrors },
    } = useForm<AddPaymentValues>({
        resolver: zodResolver(
            addPaymentSchema(t),
        ) as unknown as Resolver<AddPaymentValues>,
        defaultValues: addPaymentDefaults(),
    })

    const { fields, append, remove } = useFieldArray({
        control,
        name: 'extras',
    })

    const {
        fields: paymentFields,
        append: appendPayment,
        remove: removePayment,
    } = useFieldArray({
        control,
        name: 'payments',
    })

    const tripValues = watch()
    const rentalDays = useMemo(() => {
        if (
            !tripValues.pickup_datetime ||
            !tripValues.expected_return_datetime
        ) {
            return 0
        }
        return Math.max(
            1,
            dayjs(tripValues.expected_return_datetime)
                .startOf('day')
                .diff(dayjs(tripValues.pickup_datetime).startOf('day'), 'day'),
        )
    }, [tripValues.pickup_datetime, tripValues.expected_return_datetime])

    const extrasTotalFor = (row: ExtraRow | undefined): number | null => {
        if (!row) {
            return null
        }
        const unit = Number(row.unit_price)
        const qty = Number(row.quantity)
        if (!Number.isFinite(unit) || unit < 0) {
            return null
        }
        if (!Number.isFinite(qty) || qty < 1) {
            return null
        }
        const line = unit * Math.floor(qty)
        return row.pricing_type === 'daily' && rentalDays > 0
            ? line * rentalDays
            : line
    }

    const loadClients = useCallback((query = '') => {
        const seq = ++clientRequestSeq.current
        setClientsLoading(true)
        return apiGetClients({
            per_page: 100,
            // Deactivated clients must never be offered on a reservation.
            is_active: true,
            q: query.trim() || undefined,
        })
            .then((res) => {
                if (seq !== clientRequestSeq.current) {
                    return
                }
                // Keyed by id so a duplicate row can never render twice.
                const next = Array.from(
                    new Map(
                        res.data.map((client) => [
                            client.id,
                            {
                                value: client.id,
                                label: `${client.full_name} · ${client.phone}`,
                            },
                        ]),
                    ).values(),
                )
                next.forEach((item) =>
                    clientLabels.current.set(item.value, item.label),
                )
                setClients(next)
            })
            .catch(() => {
                if (seq === clientRequestSeq.current) {
                    setClients([])
                }
            })
            .finally(() => {
                if (seq === clientRequestSeq.current) {
                    setClientsLoading(false)
                }
            })
    }, [])

    const onClientSearch = useCallback(
        (query: string) => {
            if (clientSearchTimer.current) {
                clearTimeout(clientSearchTimer.current)
            }
            clientSearchTimer.current = setTimeout(
                () => loadClients(query),
                400,
            )
        },
        [loadClients],
    )

    /** Fallback label for the reservation's own client if it is off-page. */
    const reservationClientLabel = useCallback(
        (id: number): string | undefined => {
            const match =
                reservation?.primary_client?.id === id
                    ? reservation.primary_client
                    : reservation?.secondary_client?.id === id
                      ? reservation.secondary_client
                      : null

            if (!match) {
                return undefined
            }

            return [match.full_name, match.phone].filter(Boolean).join(' · ')
        },
        [reservation],
    )

    const clientOptionFor = useCallback(
        (id?: number) => {
            if (!id) {
                return undefined
            }
            const found = clients.find((item) => item.value === id)
            if (found) {
                return found
            }
            const label =
                clientLabels.current.get(id) ?? reservationClientLabel(id)
            return label ? { value: id, label } : undefined
        },
        [clients, reservationClientLabel],
    )

    const hasBookingWindow = Boolean(
        tripValues.pickup_datetime && tripValues.expected_return_datetime,
    )

    const carOptionFor = useCallback(
        (id?: number): SingleOption<CarOption> | undefined => {
            if (!id) {
                return undefined
            }
            const conflicts = carConflicts[id]
            const isChosen = id === tripValues.car_id
            const found = cars.find((item) => item.value === id)
            if (found) {
                return {
                    ...found,
                    conflicts,
                    windowChosen: hasBookingWindow,
                    isChosen,
                }
            }
            const label =
                carLabels.current.get(id) ??
                (reservation?.car?.id === id
                    ? reservation.car.registration_number
                    : undefined)
            return label
                ? {
                      value: id,
                      label,
                      conflicts,
                      windowChosen: hasBookingWindow,
                      isChosen,
                  }
                : undefined
        },
        [cars, carConflicts, reservation, hasBookingWindow, tripValues.car_id],
    )

    /**
     * Cars the user may pick. Off-road cars (maintenance/inactive) and cars
     * already held for the chosen window are shown but disabled, so the reason
     * stays visible. The availability probe is what disables a period conflict.
     */
    const carOptions = useMemo(
        () =>
            cars.map((car) => {
                const option = {
                    ...car,
                    conflicts: carConflicts[car.value],
                    windowChosen: hasBookingWindow,
                    isChosen: car.value === tripValues.car_id,
                }

                return {
                    ...option,
                    disabled:
                        !isCarAvailable(option) &&
                        car.value !== tripValues.car_id,
                }
            }),
        [cars, carConflicts, tripValues.car_id, hasBookingWindow],
    )

    /** Cars already held for the dates currently in the form. */
    const unavailableCars = useMemo(
        () =>
            cars.filter((car) => (carConflicts[car.value]?.length ?? 0) > 0),
        [cars, carConflicts],
    )

    const selectedCarConflicts = tripValues.car_id
        ? (carConflicts[tripValues.car_id] ?? [])
        : []

    /**
     * Agency-configured visibility for the rental fields. Hidden fields still
     * receive their saved defaults through the autofill effect — they are only
     * removed from the form so the agency can keep them fixed. Edit mode always
     * shows every field so an existing booking remains fully editable.
     */
    const showRentalField = (
        key:
            | 'show_tax_rate'
            | 'show_deposit_amount'
            | 'show_franchise_amount'
            | 'show_max_mileage'
            | 'show_price_per_additional_km',
    ) => isEditing || (agencyDefaults?.[key] ?? true)

    useEffect(() => {
        reset(defaultsFor(reservation, initialDate))
    }, [reservation, isOpen, initialDate, reset])

    useEffect(() => {
        setSelectedSection(reservationFormSectionList[0].value)
        setInvalidFields([])
    }, [isOpen, reservation])

    useEffect(() => {
        if (!isOpen || !isEditing) {
            return
        }
        setPaymentsLoading(true)
        apiGetPayments(reservation.id)
            .then(setPayments)
            .catch(() => setPayments([]))
            .finally(() => setPaymentsLoading(false))
    }, [isOpen, isEditing, reservation?.id])

    useEffect(() => {
        if (!isOpen || isEditing) {
            return
        }
        let active = true
        // Drop the previous opening's values so stale defaults never flash.
        setAgencyDefaults(null)
        apiGetAgency()
            .then((agency) => {
                if (active) {
                    setAgencyDefaults(agency)
                }
            })
            .catch(() => {
                if (active) {
                    // Still apply Moroccan defaults when agency settings can't load.
                    setAgencyDefaults({} as Agency)
                }
            })
        return () => {
            active = false
        }
    }, [isOpen, isEditing])

    // Apply the agency defaults once they arrive. Only the five rental fields
    // are touched, so a client/car already picked by the user is preserved.
    // Falls back to Moroccan market defaults when the agency has no value saved,
    // so the booking is prefilled even before the settings are configured.
    useEffect(() => {
        if (!isOpen || isEditing || !agencyDefaults) {
            return
        }
        const MOROCCAN_DEFAULTS = {
            taxRate: 20,
            deposit: 5000,
            franchise: 5000,
            maxMileage: 1000,
            pricePerAdditionalKm: 2,
        }
        const apply = (
            field: keyof ReservationFormValues,
            value: number | null | undefined,
            fallback: number,
        ) => {
            setValue(field, String(value ?? fallback))
        }
        apply('deposit_amount', agencyDefaults.default_deposit_amount, MOROCCAN_DEFAULTS.deposit)
        apply('franchise_amount', agencyDefaults.default_franchise_amount, MOROCCAN_DEFAULTS.franchise)
        apply('max_mileage', agencyDefaults.default_max_mileage, MOROCCAN_DEFAULTS.maxMileage)
        apply(
            'price_per_additional_km',
            agencyDefaults.default_price_per_additional_km,
            MOROCCAN_DEFAULTS.pricePerAdditionalKm,
        )
        const taxRate =
            agencyDefaults.default_tax_rate != null
                ? Math.round(agencyDefaults.default_tax_rate * 10000) / 100
                : MOROCCAN_DEFAULTS.taxRate
        setValue('tax_rate', String(taxRate))
    }, [agencyDefaults, isOpen, isEditing, setValue])

    useEffect(() => {
        if (!isOpen) {
            return
        }
        apiGetCars({ per_page: 100, sort_by: 'registration_number' })
            .then((res) => {
                const options = res.data.map((car) => {
                    carPrices.current.set(car.id, Number(car.daily_price))
                    carFranchises.current.set(
                        car.id,
                        Number(car.franchise_amount ?? 0),
                    )
                    const label = `${car.registration_number} · ${
                        car.brand?.name ?? ''
                    } ${car.model?.name ?? ''}`.trim()
                    carLabels.current.set(car.id, label)

                    return {
                        value: car.id,
                        label,
                        status: car.status,
                        isActive: car.is_active,
                    }
                })
                setCars(options)
            })
            .catch(() => setCars([]))
        loadClients()
    }, [isOpen, loadClients])

    // Live quote: re-run the exact backend pricing engine whenever the
    // pricing inputs settle, so the generated payment status below matches
    // what CreateReservationAction will persist.
    useEffect(() => {
        if (!isOpen) {
            return
        }
        const carId = tripValues.car_id
        if (
            !carId ||
            !tripValues.pickup_datetime ||
            !tripValues.expected_return_datetime
        ) {
            setQuote(null)
            setQuoteFetching(false)
            return
        }
        if (quoteTimer.current) {
            clearTimeout(quoteTimer.current)
        }
        const seq = ++quoteSeq.current
        quoteTimer.current = setTimeout(() => {
            setQuoteFetching(true)
            const dailyRate = tripValues.daily_rate?.trim()
            const discount = tripValues.discount_amount?.trim()
            const taxRate = tripValues.tax_rate?.trim()
            apiQuoteReservation({
                car_id: carId,
                pickup_datetime: tripValues.pickup_datetime.replace('T', ' '),
                expected_return_datetime: tripValues.expected_return_datetime.replace(
                    'T',
                    ' ',
                ),
                daily_rate: dailyRate ? Number(dailyRate) : undefined,
                discount_amount: discount ? Number(discount) : undefined,
                tax_rate: taxRate ? Number(taxRate) / 100 : undefined,
            })
                .then((res) => {
                    if (seq === quoteSeq.current) {
                        setQuote(res)
                    }
                })
                .catch(() => {
                    if (seq === quoteSeq.current) {
                        setQuote(null)
                    }
                })
                .finally(() => {
                    if (seq === quoteSeq.current) {
                        setQuoteFetching(false)
                    }
                })
        }, 400)
        return () => {
            if (quoteTimer.current) {
                clearTimeout(quoteTimer.current)
            }
        }
    }, [
        isOpen,
        tripValues.car_id,
        tripValues.pickup_datetime,
        tripValues.expected_return_datetime,
        tripValues.daily_rate,
        tripValues.discount_amount,
        tripValues.tax_rate,
    ])

    // Booking-window probe: once both dates are set, ask the backend which
    // cars are already held for that window so the picker can grey them out
    // and the form can explain why. Debounced like the quote; `except` keeps
    // an edited reservation from colliding with itself.
    useEffect(() => {
        if (!isOpen) {
            return
        }
        const pickup = tripValues.pickup_datetime
        const expectedReturn = tripValues.expected_return_datetime
        if (!pickup || !expectedReturn) {
            setCarConflicts({})
            return
        }
        if (availabilityTimer.current) {
            clearTimeout(availabilityTimer.current)
        }
        const seq = ++availabilitySeq.current
        availabilityTimer.current = setTimeout(() => {
            apiGetCarAvailability({
                pickup_datetime: pickup.replace('T', ' '),
                expected_return_datetime: expectedReturn.replace('T', ' '),
                except_reservation_id: reservation?.id,
            })
                .then((result) => {
                    if (seq === availabilitySeq.current) {
                        setCarConflicts(result.conflicts ?? {})
                    }
                })
                .catch(() => {
                    if (seq === availabilitySeq.current) {
                        setCarConflicts({})
                    }
                })
        }, 400)
        return () => {
            if (availabilityTimer.current) {
                clearTimeout(availabilityTimer.current)
            }
        }
    }, [
        isOpen,
        tripValues.pickup_datetime,
        tripValues.expected_return_datetime,
        reservation?.id,
    ])

    // Client double-booking probe: once a client and both dates are set, warn
    // when that client already holds a booking in the window. Purely advisory —
    // the submit path never consults this, so the team can still create it.
    useEffect(() => {
        if (!isOpen || isEditing) {
            setClientConflicts([])
            return
        }
        const clientId = tripValues.primary_client_id
        const pickup = tripValues.pickup_datetime
        const expectedReturn = tripValues.expected_return_datetime
        if (!clientId || !pickup || !expectedReturn) {
            setClientConflicts([])
            return
        }
        if (clientAvailabilityTimer.current) {
            clearTimeout(clientAvailabilityTimer.current)
        }
        const seq = ++clientAvailabilitySeq.current
        clientAvailabilityTimer.current = setTimeout(() => {
            apiGetClientAvailability({
                client_id: clientId,
                secondary_client_id: tripValues.secondary_client_id,
                pickup_datetime: pickup.replace('T', ' '),
                expected_return_datetime: expectedReturn.replace('T', ' '),
            })
                .then((result) => {
                    if (seq === clientAvailabilitySeq.current) {
                        setClientConflicts(result.conflicts ?? [])
                    }
                })
                .catch(() => {
                    if (seq === clientAvailabilitySeq.current) {
                        setClientConflicts([])
                    }
                })
        }, 400)
        return () => {
            if (clientAvailabilityTimer.current) {
                clearTimeout(clientAvailabilityTimer.current)
            }
        }
    }, [
        isOpen,
        isEditing,
        tripValues.primary_client_id,
        tripValues.secondary_client_id,
        tripValues.pickup_datetime,
        tripValues.expected_return_datetime,
    ])

    const refreshPayments = useCallback(async () => {
        if (!isEditing) {
            return
        }
        try {
            const list = await apiGetPayments(reservation.id)
            setPayments(list)
        } catch {
            setPayments([])
        }
    }, [isEditing, reservation?.id])

    const submitAddPayment = handleAddPaymentSubmit(async (values) => {
        if (!isEditing) {
            return
        }
        setPaymentSubmitting(true)
        try {
            await apiCreatePayment(reservation.id, {
                amount: Number(values.amount),
                method: values.method as PaymentMethod,
                status: values.status,
                payment_date: values.payment_date
                    ? values.payment_date.replace('T', ' ')
                    : undefined,
                reference: values.reference?.trim() || null,
                notes: values.notes?.trim() || null,
            })
            toast.push(
                <Notification
                    type="success"
                    title={t('reservations.form.paymentRecorded', 'Payment recorded successfully!')}
                />,
            )
            resetAddPayment(addPaymentDefaults())
            setShowAddPayment(false)
            await refreshPayments()
        } catch (error) {
            const status = (
                error as { response?: { status?: number } }
            )?.response?.status
            toast.push(
                <Notification
                    type="danger"
                    title={
                        status === 403
                            ? t('reservations.form.noPaymentPermission', "You don't have permission to record payments")
                            : apiErrorMessage(
                                  error,
                                  t('reservations.form.paymentNotRecorded', 'Payment could not be recorded'),
                              )
                    }
                />,
            )
        } finally {
            setPaymentSubmitting(false)
        }
    })

    const handleClientCreated = async (client: Client) => {
        const target = clientDialogTarget
        setClientDialogTarget(null)
        const label = `${client.full_name} · ${client.phone}`
        clientLabels.current.set(client.id, label)
        setClients((prev) => [
            ...prev.filter((item) => item.value !== client.id),
            { value: client.id, label },
        ])
        await loadClients()
        if (target === 'secondary') {
            setValue('secondary_client_id', client.id)
        } else {
            setValue('primary_client_id', client.id)
        }
    }

    const handleValidSubmit = async (values: ReservationFormValues) => {
        setSubmitting(true)
        const payload = buildPayload(values, reservation)
        try {
            if (isEditing) {
                await apiUpdateReservation(reservation.id, payload)
                toast.push(
                    <Notification
                        type="success"
                        title={t('reservations.form.updatedSuccess', 'Reservation updated successfully!')}
                    />,
                )
            } else {
                await apiCreateReservation(payload)
                toast.push(
                    <Notification
                        type="success"
                        title={t('reservations.form.createdSuccess', 'Reservation created successfully!')}
                    />,
                )
            }
            onSaved()
            onCancel()
        } catch (error) {
            toast.push(
                <Notification
                    type="danger"
                    title={apiErrorMessage(error, t('reservations.form.somethingWentWrong', 'Something went wrong'))}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    }

    // Failed validation: mark the offending fields and jump to the first
    // section that has an error (mirrors apps/sales ProductDetails).
    const handleInvalidSubmit = (
        formErrors: FieldErrors<ReservationFormValues>,
    ) => {
        const keys = Object.keys(formErrors)
        setInvalidFields(keys)
        const section = reservationFormSectionList.find((item) =>
            item.fields.some((field) => keys.includes(field)),
        )
        if (section) {
            setSelectedSection(section.value)
        }
        const firstFieldError = keys
            .map(
                (key) =>
                    (
                        formErrors as Record<
                            string,
                            { message?: string } | undefined
                        >
                    )[key]?.message,
            )
            .find((message): message is string => Boolean(message))
        toast.push(
            <Notification
                type="danger"
                title={
                    firstFieldError ??
                    t(
                        'reservations.form.requiredFields',
                        'Please fill in all the required fields',
                    )
                }
            />,
        )
    }

    const onSubmit = handleSubmit(handleValidSubmit, handleInvalidSubmit)

    // "Next" walks the form section by section (Trip → Basic info → Pricing →
    // Payment). It validates the current section's fields first so required
    // fields can't be skipped.
    const handleNextSection = async () => {
        const currentIndex = reservationFormSectionList.findIndex(
            (section) => section.value === selectedSection,
        )
        const next =
            currentIndex >= 0
                ? reservationFormSectionList[currentIndex + 1]
                : undefined
        if (!next) {
            return
        }
        const current = reservationFormSectionList[currentIndex]
        const valid = await trigger(current.fields)
        if (!valid) {
            setInvalidFields(Object.keys(formMethods.formState.errors))
            return
        }
        setInvalidFields([])
        setSelectedSection(next.value)
    }

    const sectionIndex = reservationFormSectionList.findIndex(
        (section) => section.value === selectedSection,
    )
    const hasNextSection =
        sectionIndex >= 0 &&
        sectionIndex < reservationFormSectionList.length - 1

    const paidSum = payments
        .filter((payment) => payment.status === 'paid')
        .reduce((sum, payment) => sum + payment.amount, 0)

    // Live derived payment status — mirrors the backend derivation exactly
    // (total <= 0 → paid, paid <= 0 → unpaid, paid < total → partial,
    // otherwise paid). The quote comes from the real pricing engine; the
    // fallback estimate only applies while it resolves.
    const extrasTotal = (tripValues.extras ?? []).reduce<number>(
        (sum, row) => {
            const line = extrasTotalFor(row)
            return line === null ? sum : sum + line
        },
        0,
    )

    const createPaidSum =
        Math.round(
            (tripValues.payments ?? [])
                .filter(
                    (row) =>
                        row.status === 'paid' && row.amount?.trim() !== '',
                )
                .reduce<number>(
                    (sum, row) => sum + Number(row.amount),
                    0,
                ) * 100,
        ) / 100

    const effectiveDailyRate = (): number => {
        const carPrice = carPrices.current.get(tripValues.car_id ?? 0)
        return (
            (tripValues.daily_rate?.trim()
                ? Number(tripValues.daily_rate)
                : carPrice) || 0
        )
    }

    // The field shows a percentage; the engine consumes a fraction.
    const effectiveTaxRate = (): number => {
        const raw = tripValues.tax_rate?.trim()
        const percent = raw ? Number(raw) : NaN
        return Number.isFinite(percent) ? percent / 100 : 0.2
    }

    // Fallback estimate while the engine quote resolves: mirrors the backend
    // formula (duration discount brackets + the form's tax rate).
    const estimateSubtotal = (): number => {
        const days = rentalDays
        if (days <= 0) {
            return 0
        }
        const rateSubtotal = effectiveDailyRate() * days
        const durationRate = days >= 28 ? 0.1 : days >= 7 ? 0.05 : 0
        const discount = Number(tripValues.discount_amount) || 0
        return Math.max(
            rateSubtotal * (1 - durationRate) + extrasTotal - discount,
            0,
        )
    }

    const estimateTotal = (): number =>
        estimateSubtotal() * (1 + effectiveTaxRate())

    const effectiveTotal = quote
        ? quote.total_amount + extrasTotal * (1 + quote.tax_rate)
        : estimateTotal()

    // Ex-tax subtotal of the current form (quote + form extras) and the tax
    // on it — used by the Pricing summary card.
    const effectiveSubtotal = quote
        ? quote.total_amount / (1 + quote.tax_rate) + extrasTotal
        : estimateSubtotal()
    const effectiveTax = Math.max(effectiveTotal - effectiveSubtotal, 0)

    const derivedPaymentStatus: PaymentStatus | null =
        effectiveTotal > 0
            ? createPaidSum >= effectiveTotal
                ? 'paid'
                : createPaidSum > 0
                  ? 'partial'
                  : 'unpaid'
            : null

    // Live total on the edit form: reflects pricing/extras/date edits before
    // saving, falling back to the stored total when the form is incomplete.
    const editTotal =
        effectiveTotal > 0 ? effectiveTotal : (reservation?.total_amount ?? 0)

    const editDerivedStatus: PaymentStatus =
        editTotal > 0
            ? paidSum >= editTotal
                ? 'paid'
                : paidSum > 0
                  ? 'partial'
                  : 'unpaid'
            : 'paid'

    return (
        <>
            <div
                className={classNames(
                    'flex w-full min-w-0 flex-col',
                    embedded
                        ? 'max-h-[calc(90dvh-2rem)] overflow-hidden'
                        : 'flex-1 min-h-[calc(100dvh-5rem)]',
                )}
            >
                {/* Header with section tabs — mirrors apps/sales ProductDetails */}
                <div className="shrink-0 border-b border-gray-200 pt-4 dark:border-gray-800">
                <Container className="px-4 sm:px-6 lg:px-8">
                    <div className="flex flex-col gap-4 md:flex-row md:justify-between">
                        <div className="flex items-center gap-4">
                            <IconFrame variant="layered">
                                <LiCar className="heading-text text-xl" />
                            </IconFrame>
                            <div>
                                <h5 className="font-semibold dark:text-gray-100">
                                    {isEditing
                                        ? t('reservations.form.editTitle', 'Edit reservation')
                                        : t('reservations.form.title', 'New reservation')}
                                </h5>
                                {isEditing && reservation && (
                                    <span className="block text-sm text-gray-500 dark:text-gray-400">
                                        {t(
                                            'reservations.form.tripSummary',
                                            '{{number}} — trip, pricing and payments below.',
                                            {
                                                number: reservation.reservation_number,
                                            },
                                        )}
                                    </span>
                                )}
                            </div>
                        </div>
                        {isEditing && reservation && (
                            <div className="flex flex-wrap items-center gap-2 md:justify-end">
                                <Tag
                                    className={`shrink-0 capitalize ${tagToneClass[
                                        reservationStatusTone[reservation.status]
                                    ]}`}
                                >
                                    {t(
                                        `reservations.status.${reservation.status}`,
                                        reservation.status,
                                    )}
                                </Tag>
                                <Tag
                                    className={`shrink-0 capitalize ${tagToneClass[
                                        paymentStatusTone[
                                            reservation.payment_status
                                        ]
                                    ]}`}
                                >
                                    {t(
                                        `reservations.payment.${reservation.payment_status}`,
                                        reservation.payment_status,
                                    )}
                                </Tag>
                                <Button
                                    size="sm"
                                    variant="default"
                                    icon={<LiReceipt />}
                                    className="shrink-0 whitespace-nowrap"
                                    onClick={() =>
                                        navigate(
                                            `${APPS_PREFIX_PATH}/reservations/${reservation.id}/facture`,
                                        )
                                    }
                                >
                                    {t(
                                        'reservations.actions.invoice',
                                        'Invoice',
                                    )}
                                </Button>
                            </div>
                        )}
                    </div>
                    <div className="mt-4">
                        <OverflowTabs
                            value={selectedSection}
                            onChange={setSelectedSection}
                            className="flex items-center justify-between"
                            tabListClass="border-0"
                            tabNavClass="min-w-[100px] text-center"
                            tabList={reservationFormSectionList.map((item) => {
                                const label = t(item.labelKey, item.labelKey)
                                return item.fields.some((field) =>
                                    invalidFields.includes(field),
                                )
                                    ? {
                                          ...item,
                                          label: (
                                              <span>
                                                  {label}{' '}
                                                  <span className="text-red-500">
                                                      *
                                                  </span>
                                              </span>
                                          ),
                                      }
                                    : { ...item, label }
                            })}
                        />
                    </div>
                </Container>
            </div>

            <div
                className={classNames(
                    'flex-1',
                    sidebar
                        ? 'flex flex-col-reverse lg:flex-row'
                        : '',
                    embedded && 'min-h-0 overflow-y-auto',
                )}
            >
                {sidebar && (
                    <aside className="w-full shrink-0 border-t border-gray-200 px-4 py-6 dark:border-gray-800 sm:px-6 lg:w-80 lg:border-r lg:border-t-0 lg:px-8">
                        {sidebar}
                    </aside>
                )}
            <Container
                className={
                    sidebar
                        ? 'min-w-0 flex-1 py-4 px-4 sm:px-6 lg:px-8'
                        : 'py-4 px-4 sm:px-6 lg:px-8'
                }
            >
                <Form id="reservation-form" onSubmit={onSubmit}>
                    <SectionContainer show={selectedSection === 'basicInfo'}>
                        <FormSectionCard
                            title={t('reservations.form.carClients', 'Car & clients')}
                            description={t('reservations.form.carClientsDesc', 'Which car is booked and who is renting it.')}
                        >
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormItem
                    label={t('reservations.form.car', 'Car')}
                    invalid={Boolean(errors.car_id)}
                    errorMessage={errors.car_id?.message}
                >
                    <Controller
                        name="car_id"
                        control={control}
                        render={({ field }) => (
                            <Select<CarOption>
                                isSearchable
                                placeholder={t('reservations.form.selectCar', 'Select car')}
                                options={carOptions}
                                value={carOptionFor(field.value)}
                                onChange={(option) => {
                                    field.onChange(option?.value)
                                    if (option && !isEditing) {
                                        setValue(
                                            'daily_rate',
                                            String(
                                                carPrices.current.get(
                                                    option.value,
                                                ) ?? 0,
                                            ),
                                        )
                                        // An explicit agency default wins.
                                        // Only fall back to the car's own
                                        // franchise when no agency default is
                                        // configured and the car defines one.
                                        if (
                                            agencyDefaults?.default_franchise_amount ==
                                            null
                                        ) {
                                            const carFranchise =
                                                carFranchises.current.get(
                                                    option.value,
                                                )
                                            if (
                                                carFranchise != null &&
                                                carFranchise > 0
                                            ) {
                                                setValue(
                                                    'franchise_amount',
                                                    String(carFranchise),
                                                )
                                            }
                                        }
                                    }
                                }}
                                customInputDisplay={carInputDisplay}
                                customOption={carOptionRenderer}
                            />
                        )}
                    />
                    {selectedCarConflicts.length > 0 && (
                        <p className="mt-1 text-xs text-error">
                            Already booked for this period:{' '}
                            {selectedCarConflicts
                                .map(
                                    (conflict) => conflict.reservation_number,
                                )
                                .join(', ')}
                            . Pick another car or change the dates.
                        </p>
                    )}
                </FormItem>
                <FormItem
                    label={t('reservations.form.primaryClient', 'Primary client')}
                    invalid={Boolean(errors.primary_client_id)}
                    errorMessage={errors.primary_client_id?.message}
                >
                    <Controller
                        name="primary_client_id"
                        control={control}
                        render={({ field }) => (
                            <div className="flex items-center gap-2">
                                <Select
                                    isSearchable
                                    isLoading={clientsLoading}
                                    placeholder={t('reservations.form.selectClient', 'Select client')}
                                    searchInputProps={{
                                        placeholder: t(
                                            'clients.searchClients',
                                            'Search clients…',
                                        ),
                                    }}
                                    options={clients}
                                    className="min-w-0 flex-1"
                                    value={clientOptionFor(field.value) ?? null}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                    onInputChange={onClientSearch}
                                    filter={({ options }) => options}
                                />
                                {can('clients.create') && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="subtle"
                                        onClick={() =>
                                            setClientDialogTarget('primary')
                                        }
                                    >
                                        {t('clients.add', 'Add')}
                                    </Button>
                                )}
                            </div>
                        )}
                    />
                </FormItem>
                <FormItem label={t('reservations.form.secondaryClient', 'Secondary client')}>
                    <Controller
                        name="secondary_client_id"
                        control={control}
                        render={({ field }) => (
                            <div className="flex items-center gap-2">
                                <Select
                                    isSearchable
                                    isClearable
                                    isLoading={clientsLoading}
                                    placeholder={t('reservations.form.selectOptionalClient', 'Optional client')}
                                    searchInputProps={{
                                        placeholder: t(
                                            'clients.searchClients',
                                            'Search clients…',
                                        ),
                                    }}
                                    options={clients}
                                    className="min-w-0 flex-1"
                                    value={clientOptionFor(field.value) ?? null}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                    onClear={() => field.onChange(undefined)}
                                    onInputChange={onClientSearch}
                                    filter={({ options }) => options}
                                />
                                {can('clients.create') && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="subtle"
                                        onClick={() =>
                                            setClientDialogTarget('secondary')
                                        }
                                    >
                                        {t('clients.add', 'Add')}
                                    </Button>
                                )}
                            </div>
                        )}
                    />
                </FormItem>
                {clientConflicts.length > 0 && (
                    <div className="rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning sm:col-span-2">
                        <p className="font-semibold">
                            {t(
                                'reservations.form.clientOverlapTitle',
                                'This client already has a reservation in this period',
                            )}
                        </p>
                        <ul className="mt-1 list-inside list-disc text-xs">
                            {clientConflicts.map((conflict) => (
                                <li key={conflict.reservation_number}>
                                    {conflict.reservation_number} —{' '}
                                    {formatDateTime(conflict.pickup_datetime)}{' '}
                                    →{' '}
                                    {formatDateTime(
                                        conflict.expected_return_datetime,
                                    )}
                                </li>
                            ))}
                        </ul>
                        <p className="mt-1 text-xs">
                            {t(
                                'reservations.form.clientOverlapCanContinue',
                                'You can still create this reservation.',
                            )}
                        </p>
                    </div>
                )}
                {isEditing ? (
                    <div className="space-y-3">
                        <h6 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Status & payment
                        </h6>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-gray-400 dark:text-gray-500">
                                Payment
                            </span>
                            <Tag
                                className={`capitalize ${tagToneClass[
                                    paymentStatusTone[
                                        reservation.payment_status
                                    ]
                                ]}`}
                            >
                                {t(
                                    `reservations.payment.${reservation.payment_status}`,
                                    reservation.payment_status,
                                )}
                            </Tag>
                        </div>
                        <FormItem
                            label={t('reservations.form.status', 'Status')}
                            invalid={Boolean(errors.status)}
                            errorMessage={errors.status?.message}
                        >
                            <Controller
                                name="status"
                                control={control}
                                render={({ field }) => (
                                    <Select
                                        options={editStatusFlowOptions(
                                            reservation.status,
                                            t,
                                        )}
                                        value={editStatusFlowOptions(
                                            reservation.status,
                                            t,
                                        ).find(
                                            (o) => o.value === field.value,
                                        )}
                                        onChange={(option) =>
                                            field.onChange(option?.value)
                                        }
                                        customOption={makeStatusFlowOptionRenderer(
                                            reservationChoiceTone,
                                        )}
                                        customInputDisplay={makeStatusInputDisplay(
                                            reservationChoiceTone,
                                        )}
                                    />
                                )}
                            />
                        </FormItem>
                        {tripValues.status === 'cancelled' &&
                            tripValues.status !== reservation.status && (
                                <FormItem
                                    label={t('reservations.form.cancellationReason', 'Cancellation reason')}
                                    invalid={Boolean(errors.status_reason)}
                                    errorMessage={
                                        errors.status_reason?.message
                                    }
                                >
                                    <Controller
                                        name="status_reason"
                                        control={control}
                                        render={({ field }) => (
                                            <Input
                                                placeholder={t('reservations.form.cancellationPlaceholder', 'Why is this reservation being cancelled?')}
                                                {...field}
                                            />
                                        )}
                                    />
                                </FormItem>
                            )}
                        <p className="text-xs text-gray-400 dark:text-gray-500">
                            {t(
                                'reservations.form.legalMovesHint',
                                'Only legal moves are enabled. Moving the status updates the car (reserved, rented, released).',
                            )}
                        </p>
                    </div>
                ) : (
                    <FormItem
                        label={t('reservations.form.status', 'Status')}
                        invalid={Boolean(errors.status)}
                        errorMessage={errors.status?.message}
                    >
                        <Controller
                            name="status"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    options={startupStatusOptions(t)}
                                    value={startupStatusOptions(t).find(
                                        (o) => o.value === field.value,
                                    )}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                    customOption={makeStatusFlowOptionRenderer(
                                        reservationChoiceTone,
                                    )}
                                    customInputDisplay={makeStatusInputDisplay(
                                        reservationChoiceTone,
                                    )}
                                />
                            )}
                        />
                    </FormItem>
                )}
                        </div>
                    </FormSectionCard>
                </SectionContainer>

                <SectionContainer show={selectedSection === 'trip'}>
                    <FormSectionCard
                        title={t('reservations.form.tripSchedule', 'Trip schedule')}
                        description={t('reservations.form.tripDesc', 'Pickup and return times and locations.')}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormItem
                    label={t('reservations.form.pickupDatetime', 'Pickup datetime')}
                    invalid={Boolean(errors.pickup_datetime)}
                    errorMessage={errors.pickup_datetime?.message}
                >
                    <Controller
                        name="pickup_datetime"
                        control={control}
                        render={({ field }) => (
                            <Input type="datetime-local" {...field} />
                        )}
                    />
                </FormItem>
                <FormItem
                    label={t('reservations.form.returnDatetime', 'Expected return datetime')}
                    invalid={Boolean(errors.expected_return_datetime)}
                    errorMessage={errors.expected_return_datetime?.message}
                >
                    <Controller
                        name="expected_return_datetime"
                        control={control}
                        render={({ field }) => (
                            <Input
                                type="datetime-local"
                                min={tripValues.pickup_datetime || undefined}
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                <FormItem label={t('reservations.form.pickupLocation', 'Pickup location')}>
                    <Controller
                        name="pickup_location"
                        control={control}
                        render={({ field }) => (
                            <Input
                                placeholder={t('reservations.form.airportPlaceholder', 'e.g. Marrakech Menara Airport')}
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                <FormItem label={t('reservations.form.returnLocation', 'Return location')}>
                    <Controller
                        name="return_location"
                        control={control}
                        render={({ field }) => (
                            <Input
                                placeholder={t('reservations.form.locationPlaceholder', 'e.g. 12 Rue Gueliz, Marrakech')}
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                    </div>
                    {hasBookingWindow && unavailableCars.length > 0 && (
                        <div className="mt-4 rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning">
                            <p className="font-semibold">
                                {unavailableCars.length === 1
                                    ? '1 car is already booked for this period'
                                    : `${unavailableCars.length} cars are already booked for this period`}
                            </p>
                            <ul className="mt-1 list-inside list-disc text-xs">
                                {unavailableCars.map((car) => (
                                    <li key={car.value}>
                                        {car.label} —{' '}
                                        {(carConflicts[car.value] ?? [])
                                            .map(
                                                (conflict) =>
                                                    conflict.reservation_number,
                                            )
                                            .join(', ')}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <div className="mt-4 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-sm dark:bg-gray-800">
                        <LiCalendar className="text-base text-gray-400" />
                        <span className="text-gray-500 dark:text-gray-400">
                            {t('reservations.form.totalDuration', 'Total duration')}
                        </span>
                        <span className="font-semibold text-gray-700 dark:text-gray-200">
                            {rentalDays}{' '}
                            {rentalDays === 1
                                ? t('reservations.form.day', 'day')
                                : t('reservations.form.days', 'days')}
                        </span>
                    </div>
                    <FormItem label={t('reservations.form.remarks', 'Remarks')}>
                        <Controller
                            name="remarks"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    textArea
                                    placeholder={t('reservations.form.anyRemarks', 'Any remarks')}
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                </FormSectionCard>
                </SectionContainer>

                <SectionContainer show={selectedSection === 'pricing'}>
                    <FormSectionCard
                        title={t('reservations.form.ratesTitle', 'Rates')}
                        description={t(
                            'reservations.form.ratesDesc',
                            'Daily rate, discount, caution and franchise.',
                        )}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormItem label={`${t('reservations.form.dailyRateMad', 'Daily rate')} (${currencyCode()})`}>
                    <Controller
                        name="daily_rate"
                        control={control}
                        render={({ field }) => (
                            <Input
                                type="number"
                                step="0.01"
                                placeholder={t('reservations.form.leaveEmptyCarPrice', 'Leave empty to use car price')}
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                <FormItem label={`${t('reservations.form.discountMad', 'Discount')} (${currencyCode()})`}>
                    <Controller
                        name="discount_amount"
                        control={control}
                        render={({ field }) => (
                            <Input
                                type="number"
                                step="0.01"
                                placeholder="0"
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                {showRentalField('show_tax_rate') && (
                    <FormItem label={t('reservations.form.taxRate', 'Tax (%)')}>
                        <Controller
                            name="tax_rate"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    placeholder="20"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                )}
                {showRentalField('show_deposit_amount') && (
                    <FormItem label={`${t('reservations.form.depositMad', 'Caution (security deposit)')} (${currencyCode()})`}>
                        <Controller
                            name="deposit_amount"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="0"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                )}
                {showRentalField('show_franchise_amount') && (
                    <FormItem label={`${t('reservations.form.franchiseMad', 'Franchise (insurance excess)')} (${currencyCode()})`}>
                        <Controller
                            name="franchise_amount"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="0"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                )}
                {showRentalField('show_max_mileage') && (
                    <FormItem
                        label={t('reservations.form.maxMileage', 'Maximum mileage (km)')}
                    >
                        <Controller
                            name="max_mileage"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="1"
                                    min="0"
                                    placeholder="0"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                )}
                {showRentalField('show_price_per_additional_km') && (
                    <FormItem
                        label={`${t(
                            'reservations.form.pricePerAdditionalKm',
                            'Price per additional kilometer',
                        )} (${currencyCode()}/km)`}
                    >
                        <Controller
                            name="price_per_additional_km"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="0"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                )}
                    </div>
                </FormSectionCard>
                <FormSectionCard
                    title={t('reservations.form.extrasTitle', 'Extras')}
                    description={t(
                        'reservations.form.extrasDesc',
                        'Optional equipment or services added to the rental.',
                    )}
                >
            <div>
                    <p className="mb-3 text-xs text-gray-400 dark:text-gray-500">
                        {t(
                            'reservations.form.extrasHint',
                            'Extras: a name, unit price and either a fixed or daily pricing type (daily extras multiply by the rental days).',
                        )}
                    </p>
                    {fields.length === 0 ? (
                        <p className="text-sm text-gray-400 dark:text-gray-500">
                            {t('reservations.form.noExtras', 'No extras selected.')}
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {fields.map((field, index) => (
                                <div
                                    key={field.id}
                                    className="rounded-lg border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-700 dark:bg-gray-900/40"
                                >
                                    <div className="mb-3 flex items-center justify-between">
                                        <h6 className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                                            {t('reservations.form.extraNumber', 'Extra {{number}}', { number: index + 1 })}
                                        </h6>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="text-error hover:bg-error-subtle"
                                            onClick={() => remove(index)}
                                        >
                                            {t('reservations.form.remove', 'Remove')}
                                        </Button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <FormItem
                                            label={t('reservations.form.extraName', 'Name')}
                                            invalid={Boolean(
                                                errors.extras?.[index]?.name,
                                            )}
                                            errorMessage={
                                                errors.extras?.[index]?.name
                                                    ?.message
                                            }
                                        >
                                            <Controller
                                                name={`extras.${index}.name`}
                                                control={control}
                                                render={({ field: nameField }) => (
                                                    <Input
                                                        placeholder={t('reservations.form.extraNamePlaceholder', 'e.g. GPS, baby seat…')}
                                                        {...nameField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.description', 'Description')}>
                                            <Controller
                                                name={`extras.${index}.description`}
                                                control={control}
                                                render={({
                                                    field: descriptionField,
                                                }) => (
                                                    <Input
                                                        placeholder={t('reservations.form.optional', 'Optional')}
                                                        {...descriptionField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.pricingType', 'Pricing type')}>
                                            <Controller
                                                name={`extras.${index}.pricing_type`}
                                                control={control}
                                                render={({
                                                    field: pricingField,
                                                }) => (
                                                    <Select
                                                        options={[
                                                            ...extrasPricingTypeOptions(t),
                                                        ]}
                                                        value={extrasPricingTypeOptions(t).find(
                                                            (o) =>
                                                                o.value ===
                                                                pricingField.value,
                                                        )}
                                                        onChange={(option) =>
                                                            pricingField.onChange(
                                                                option?.value,
                                                            )
                                                        }
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem
                                            label={t('reservations.form.quantity', 'Quantity')}
                                            invalid={Boolean(
                                                errors.extras?.[index]?.quantity,
                                            )}
                                            errorMessage={
                                                errors.extras?.[index]?.quantity
                                                    ?.message
                                            }
                                        >
                                            <Controller
                                                name={`extras.${index}.quantity`}
                                                control={control}
                                                render={({
                                                    field: qtyField,
                                                }) => (
                                                    <Input
                                                        type="number"
                                                        min="1"
                                                        placeholder="1"
                                                        {...qtyField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem
                                            label={`${t('reservations.form.unitPriceMad', 'Unit price')} (${currencyCode()})`}
                                            invalid={Boolean(
                                                errors.extras?.[index]
                                                    ?.unit_price,
                                            )}
                                            errorMessage={
                                                errors.extras?.[index]
                                                    ?.unit_price?.message
                                            }
                                        >
                                            <Controller
                                                name={`extras.${index}.unit_price`}
                                                control={control}
                                                render={({
                                                    field: unitPriceField,
                                                }) => (
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        {...unitPriceField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.totalPrice', 'Total price')}>
                                            {(() => {
                                                const row =
                                                    tripValues.extras?.[index]
                                                const total = extrasTotalFor(row)
                                                if (total === null) {
                                                    return (
                                                        <div className="pt-0 text-sm leading-10 text-gray-400 dark:text-gray-500">
                                                            —
                                                        </div>
                                                    )
                                                }
                                                return (
                                                    <div className="pt-0 leading-10">
                                                        <span className="text-sm font-semibold dark:text-gray-100">
                                                            {money(total)}
                                                        </span>
                                                        {row?.pricing_type ===
                                                            'daily' && (
                                                            <span className="ml-1 text-xs text-gray-400 dark:text-gray-500">
                                                                {rentalDays > 0
                                                                    ? t(
                                                                          'reservations.form.extraDailyCalc',
                                                                          '= {{unit}} × {{qty}} × {{days}} days',
                                                                          {
                                                                              unit: money(
                                                                                  Number(
                                                                                      row.unit_price,
                                                                                  ),
                                                                              ),
                                                                              qty: row.quantity,
                                                                              days: rentalDays,
                                                                          },
                                                                      )
                                                                    : t('reservations.form.perDay', '/day')}
                                                            </span>
                                                        )}
                                                    </div>
                                                )
                                            })()}
                                        </FormItem>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        variant="subtle"
                        icon={<LiAdd className="text-lg" />}
                        className="mt-3"
                        onClick={() =>
                            append({
                                name: '',
                                description: '',
                                pricing_type: 'fixed',
                                quantity: '1',
                                unit_price: '',
                            })
                        }
                    >
                        Ajouter un extra
                    </Button>
                </div>
                </FormSectionCard>
                <FormSectionCard
                    title={t('reservations.pricingSummary', 'Pricing Summary')}
                    description={t(
                        'reservations.form.summaryDesc',
                        'Live totals — what the client pays for this rental.',
                    )}
                >
                    <div className="rounded-lg bg-gray-50 p-4 dark:bg-gray-900/50">
                        <dl className="space-y-3 text-sm">
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.totalDays', 'Total days')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {rentalDays}{' '}
                                    {rentalDays === 1
                                        ? t('reservations.form.day', 'day')
                                        : t('reservations.form.days', 'days')}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.dailyRate', 'Daily rate')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {money(effectiveDailyRate())} × {rentalDays}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.extrasLabel', 'Extras')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {money(extrasTotal)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.durationDiscount', 'Duration discount')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    −{money(quote ? quote.duration_discount : 0)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.discount', 'Discount')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    −{money(Number(tripValues.discount_amount) || 0)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.taxWithRate', 'Tax ({{rate}}%)', {
                                        rate: Math.round(
                                            (quote?.tax_rate ?? effectiveTaxRate()) *
                                                100,
                                        ),
                                    })}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {money(effectiveTax)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.cautionHeld', 'Caution (held, not charged)')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {money(Number(tripValues.deposit_amount) || 0)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="font-medium text-gray-500 dark:text-gray-400">
                                    {t('reservations.form.franchiseHeld', 'Franchise (if damaged)')}
                                </dt>
                                <dd className="font-medium heading-text">
                                    {money(Number(tripValues.franchise_amount) || 0)}
                                </dd>
                            </div>
                        </dl>
                        <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-600">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-base font-semibold heading-text">
                                    {t('reservations.form.totalToPay', 'Total to pay')}
                                </span>
                                <span className="text-base font-bold heading-text">
                                    {money(effectiveTotal)}
                                    {quoteFetching && (
                                        <span className="ml-2 text-xs font-normal text-gray-400">
                                            {t('reservations.form.updating', 'updating…')}
                                        </span>
                                    )}
                                </span>
                            </div>
                        </div>
                    </div>
                </FormSectionCard>
                </SectionContainer>

                <SectionContainer show={selectedSection === 'payment'}>
                    {!isEditing && (
                        <>
                            <FormSectionCard
                                title={t('reservations.form.paymentTitle', 'Payment')}
                                description={t(
                                    'reservations.form.paymentDesc',
                                    'Record what the client pays at booking — you can split the bill across several instalments.',
                                )}
                            >
                            {paymentFields.length === 0 ? (
                        <p className="text-sm text-gray-400 dark:text-gray-500">
                            {t('reservations.form.noPayment', 'No payment recorded yet.')}
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {paymentFields.map((field, index) => (
                                <div
                                    key={field.id}
                                    className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                                >
                                    <div className="mb-3 flex items-center justify-between">
                                        <h6 className="text-sm font-semibold text-gray-600 dark:text-gray-300">
                                            {t('reservations.form.paymentNumber', 'Payment {{number}}', { number: index + 1 })}
                                        </h6>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="text-error hover:bg-error-subtle"
                                            onClick={() => removePayment(index)}
                                        >
                                            {t('reservations.form.remove', 'Remove')}
                                        </Button>
                                    </div>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <FormItem label={t('reservations.form.paymentDate', 'Payment date')}>
                                            <Controller
                                                name={`payments.${index}.payment_date`}
                                                control={control}
                                                render={({ field: dateField }) => (
                                                    <Input
                                                        type="datetime-local"
                                                        {...dateField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem
                                            label={`${t('reservations.form.amountPaidMad', 'Amount paid')} (${currencyCode()})`}
                                            invalid={Boolean(
                                                errors.payments?.[index]
                                                    ?.amount,
                                            )}
                                            errorMessage={
                                                errors.payments?.[index]
                                                    ?.amount?.message
                                            }
                                        >
                                            <Controller
                                                name={`payments.${index}.amount`}
                                                control={control}
                                                render={({ field: amountField }) => (
                                                    <Input
                                                        type="number"
                                                        step="0.01"
                                                        min="0"
                                                        placeholder="0.00"
                                                        {...amountField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.paymentMethod', 'Payment method')}>
                                            <Controller
                                                name={`payments.${index}.method`}
                                                control={control}
                                                render={({ field: methodField }) => (
                                                    <Select
                                                        placeholder={t('reservations.form.selectMethod', 'Select method')}
                                                        options={[
                                                            ...paymentMethodOptions(t),
                                                        ]}
                                                        value={paymentMethodOptions(t).find(
                                                            (o) =>
                                                                o.value ===
                                                                methodField.value,
                                                        )}
                                                        onChange={(option) =>
                                                            methodField.onChange(
                                                                option?.value,
                                                            )
                                                        }
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.paymentStatus', 'Payment status')}>
                                            <Controller
                                                name={`payments.${index}.status`}
                                                control={control}
                                                render={({ field: statusField }) => (
                                                    <Select
                                                        options={[
                                                            ...paymentRecordStatusOptions(t),
                                                        ]}
                                                        value={paymentRecordStatusOptions(t).find(
                                                            (o) =>
                                                                o.value ===
                                                                statusField.value,
                                                        )}
                                                        onChange={(option) =>
                                                            statusField.onChange(
                                                                option?.value,
                                                            )
                                                        }
                                                        customOption={makeStatusOptionRenderer(
                                                            paymentRecordChoiceTone,
                                                        )}
                                                        customInputDisplay={makeStatusInputDisplay(
                                                            paymentRecordChoiceTone,
                                                        )}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                        <FormItem label={t('reservations.form.reference', 'Reference')}>
                                            <Controller
                                                name={`payments.${index}.reference`}
                                                control={control}
                                                render={({
                                                    field: referenceField,
                                                }) => (
                                                    <Input
                                                        placeholder={t('reservations.form.referencePlaceholder', 'e.g. transfer ref. or receipt no.')}
                                                        {...referenceField}
                                                    />
                                                )}
                                            />
                                        </FormItem>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                    <Button
                        type="button"
                        size="sm"
                        variant="subtle"
                        icon={<LiBank className="text-lg" />}
                        className="mt-3"
                        onClick={() =>
                            appendPayment({
                                payment_date: dayjs().format(
                                    'YYYY-MM-DDTHH:mm',
                                ),
                                amount: '',
                                method: 'cash',
                                status: 'paid',
                                reference: '',
                            })
                        }
                    >
                        {t('reservations.form.addAmount', 'Add amount')}
                    </Button>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3 dark:border-gray-700">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                                {t('reservations.form.generatedStatus', 'Generated payment status')}
                            </p>
                            <p className="mt-0.5 text-sm text-gray-400 dark:text-gray-500">
                                {money(createPaidSum)} paid of{' '}
                                {effectiveTotal > 0
                                    ? money(effectiveTotal)
                                    : '—'}
                                {quoteFetching && ' · calculating…'}
                            </p>
                        </div>
                        {derivedPaymentStatus ? (
                            <Tag
                                className={`capitalize ${tagToneClass[
                                    paymentStatusTone[
                                        derivedPaymentStatus
                                    ]
                                ]}`}
                            >
                                {t(
                                    `reservations.payment.${derivedPaymentStatus}`,
                                    derivedPaymentStatus,
                                )}
                            </Tag>
                        ) : (
                            <span className="text-xs text-gray-400 dark:text-gray-500">
                                {t(
                                    'reservations.form.selectCarDates',
                                    'Select a car and dates to compute the total',
                                )}
                            </span>
                        )}
                    </div>
                    </FormSectionCard>
                </>
            )}

            {isEditing && (
                <>
                    <FormSectionCard
                        title={t('reservations.form.paymentsTitle', 'Payments')}
                        description={t(
                            'reservations.form.paymentsDesc',
                            'Paid amounts recorded on this reservation.',
                        )}
                    >
                    {paymentsLoading ? (
                        <p className="text-sm text-gray-400 dark:text-gray-500">
                            {t('reservations.form.loadingPayments', 'Loading payments…')}
                        </p>
                    ) : payments.length === 0 ? (
                        <p className="text-sm text-gray-400 dark:text-gray-500">
                            {t('reservations.form.noPayments', 'No payments recorded yet.')}
                        </p>
                    ) : (
                        <>
                            <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
                                Paid {money(paidSum)} of{' '}
                                {money(editTotal)}
                                {quoteFetching && ' · calculating…'}
                                <Tag
                                    className={`capitalize ${tagToneClass[
                                        paymentStatusTone[editDerivedStatus]
                                    ]}`}
                                >
                                    {editDerivedStatus}
                                </Tag>
                            </p>
                            <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                                {payments.map((payment) => (
                                    <li
                                        key={payment.id}
                                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                                    >
                                        <span className="dark:text-gray-200">
                                            <span className="font-semibold">
                                                {money(payment.amount)}
                                            </span>{' '}
                                            · {formatDateTime(payment.payment_date)}
                                            · {payment.method}
                                            {payment.reference
                                                ? ` · ${payment.reference}`
                                                : ''}
                                        </span>
                                        <Tag
                                            className={`capitalize ${tagToneClass[
                                                paymentRecordStatusTone[
                                                    payment.status
                                                ]
                                            ]}`}
                                        >
                                            {payment.status}
                                        </Tag>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                    {can('payments.create') && (!showAddPayment ? (
                        <Button
                            type="button"
                            size="sm"
                            variant="subtle"
                            icon={<LiBank className="text-lg" />}
                            className="mt-3"
                            onClick={() => {
                                resetAddPayment(addPaymentDefaults())
                                setShowAddPayment(true)
                            }}
                        >
                            {t('reservations.form.addAmount', 'Add amount')}
                        </Button>
                    ) : (
                        <div className="mt-3 rounded-xl border border-gray-200 p-4 dark:border-gray-700">
                            <h6 className="mb-3 text-sm font-semibold text-gray-600 dark:text-gray-300">
                                {t('reservations.form.newPayment', 'New payment')}
                            </h6>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <FormItem label={t('reservations.form.paymentDate', 'Payment date')}>
                                    <Controller
                                        name="payment_date"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Input
                                                type="datetime-local"
                                                {...field}
                                            />
                                        )}
                                    />
                                </FormItem>
                                <FormItem
                                    label={`${t('reservations.form.amountMad', 'Amount')} (${currencyCode()})`}
                                    invalid={Boolean(
                                        addPaymentErrors.amount,
                                    )}
                                    errorMessage={
                                        addPaymentErrors.amount?.message
                                    }
                                >
                                    <Controller
                                        name="amount"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                placeholder="0.00"
                                                {...field}
                                            />
                                        )}
                                    />
                                </FormItem>
                                <FormItem label={t('reservations.form.paymentMethod', 'Payment method')}>
                                    <Controller
                                        name="method"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Select
                                                placeholder={t('reservations.form.selectMethod', 'Select method')}
                                                options={[
                                                    ...paymentMethodOptions(t),
                                                ]}
                                                value={paymentMethodOptions(t).find(
                                                    (o) =>
                                                        o.value === field.value,
                                                )}
                                                onChange={(option) =>
                                                    field.onChange(
                                                        option?.value,
                                                    )
                                                }
                                            />
                                        )}
                                    />
                                </FormItem>
                                <FormItem label={t('reservations.form.paymentStatus', 'Payment status')}>
                                    <Controller
                                        name="status"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Select
                                                options={[
                                                    ...paymentRecordStatusOptions(t),
                                                ]}
                                                value={paymentRecordStatusOptions(t).find(
                                                    (o) =>
                                                        o.value === field.value,
                                                )}
                                                onChange={(option) =>
                                                    field.onChange(
                                                        option?.value,
                                                    )
                                                }
                                                customOption={makeStatusOptionRenderer(
                                                    paymentRecordChoiceTone,
                                                )}
                                                customInputDisplay={makeStatusInputDisplay(
                                                    paymentRecordChoiceTone,
                                                )}
                                            />
                                        )}
                                    />
                                </FormItem>
                                <FormItem label={t('reservations.form.reference', 'Reference')}>
                                    <Controller
                                        name="reference"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Input
                                                placeholder={t('reservations.form.referencePlaceholder', 'e.g. transfer ref. or receipt no.')}
                                                {...field}
                                            />
                                        )}
                                    />
                                </FormItem>
                                <FormItem label={t('reservations.form.notes', 'Notes')}>
                                    <Controller
                                        name="notes"
                                        control={addPaymentControl}
                                        render={({ field }) => (
                                            <Input
                                                placeholder={t('reservations.form.optional', 'Optional')}
                                                {...field}
                                            />
                                        )}
                                    />
                                </FormItem>
                            </div>
                            <div className="mt-4 flex justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowAddPayment(false)}
                                >
                                    {t('common.cancel', 'Cancel')}
                                </Button>
                                <Button
                                    type="button"
                                    variant="solid"
                                    size="sm"
                                    loading={paymentSubmitting}
                                    onClick={() => submitAddPayment()}
                                >
                                    {t('reservations.form.recordPayment', 'Record payment')}
                                </Button>
                            </div>
                        </div>
                    ))}
                    </FormSectionCard>
                </>
            )}
                </SectionContainer>
            </Form>
            </Container>
            </div>

            {/* Sticky footer — mirrors apps/sales ProductFooter */}
            <div className="sticky bottom-0 left-0 right-0 z-20 shrink-0 border-t border-gray-200 bg-white shadow-[0_-4px_12px_rgba(15,23,42,0.06)] pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 dark:border-gray-700 dark:bg-gray-800 sm:py-4">
                <Container className="px-3 sm:px-6 lg:px-8">
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="shrink-0 whitespace-nowrap px-2 text-error hover:bg-error-subtle sm:px-3"
                            onClick={onCancel}
                        >
                            {isEditing ? t('common.cancel', 'Cancel') : t('reservations.form.discard', 'Discard')}
                        </Button>
                        <div className="ml-auto flex min-w-0 items-center justify-end gap-2">
                            {hasNextSection && (
                                <Button
                                    type="button"
                                    size="sm"
                                    className="shrink-0 whitespace-nowrap"
                                    onClick={() => handleNextSection()}
                                >
                                    {t('reservations.form.next', 'Next')}
                                </Button>
                            )}
                            <Button
                                variant="solid"
                                size="sm"
                                form="reservation-form"
                                loading={submitting}
                                className="shrink-0 whitespace-nowrap"
                            >
                                {isEditing
                                    ? t('reservations.form.saveChanges', 'Save changes')
                                    : t('reservations.form.create', 'Create reservation')}
                            </Button>
                        </div>
                    </div>
                </Container>
            </div>
            </div>

            <Dialog
                isOpen={clientDialogTarget !== null}
                onClose={() => setClientDialogTarget(null)}
                width={560}
                className="max-h-[90vh] overflow-y-auto"
            >
                <h5 className="mb-6 text-base font-bold dark:text-gray-100">
                    {t('clients.addClient', 'Add new client')}
                </h5>
                <ClientForm
                    client={null}
                    isOpen={clientDialogTarget !== null}
                    onCancel={() => setClientDialogTarget(null)}
                    onSaved={() => setClientDialogTarget(null)}
                    onCreated={handleClientCreated}
                />
            </Dialog>
        </>
    )
}

export default ReservationForm