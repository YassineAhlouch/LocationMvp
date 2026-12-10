import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import Container from '@/components/shared/Container'
import { useNavigate } from 'react-router'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import Card from '@/components/ui/Card'
import Button from '@/components/ui/Button'
import Tag from '@/components/ui/Tag'
import Skeleton from '@/components/ui/Skeleton'
import Avatar from '@/components/ui/Avatar'
import Dialog from '@/components/ui/Dialog'
import Select from '@/components/ui/Select'
import Input from '@/components/ui/Input'
import Switcher from '@/components/ui/Switcher'
import Pagination from '@/components/ui/Pagination'
import Tabs from '@/components/ui/Tabs'
import Dropdown from '@/components/ui/Dropdown'
import Segment from '@/components/ui/Segment'
import Collapsible from '@/components/ui/Collapsible'
import Tooltip from '@/components/ui/Tooltip'
import DebouceInput from '@/components/shared/DebouceInput'
import DataTable from '@/components/shared/DataTable'
import PeriodPicker from '@/components/shared/PeriodPicker'
import type { ColumnDef } from '@tanstack/react-table'
import { Form, FormItem } from '@/components/ui/Form'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { CSVLink } from 'react-csv'
import classNames from '@/utils/classNames'
import useResponsive from '@/utils/hooks/useResponsive'
import usePermissions from '@/utils/hooks/usePermissions'
import dayjs from 'dayjs'
import {
    apiGetReservations,
    apiGetDashboardSummary,
    apiConfirmReservation,
    apiCancelReservation,
    apiMarkReservationNoShow,
    apiActivateReservation,
    apiCompleteReservation,
    apiGetClient,
} from '@/services/LocationService'
import type {
    DashboardSummary,
    PaymentStatus,
    Reservation,
    ReservationStatus,
    Client,
} from '@/@types/location'
import useTranslation from '@/utils/hooks/useTranslation'
import ReservationForm from './forms/ReservationForm'
import ClientForm from './forms/ClientForm'
import CarInspection from './CarInspection'
import type { CarInspectionHandle } from './CarInspection'
import ReservationInspectionsDrawer from './ReservationInspectionsDrawer'
import { useReservationRowColoring } from './useReservationRowColoring'
import { useDefaultPeriodRange } from './useDefaultPeriodRange'
import {
    money,
    currencyCode,
    formatDateTime,
    reservationStatusTone,
    paymentStatusTone,
    tagToneClass,
} from './shared'
import type { Translator } from './shared'
import {
    LiSearch,
    LiArrowUp,
    LiArrowDown,
    LiDownload,
    LiAdd,
    LiBoxTick,
    LiBoxTime,
    LiCar,
    LiCalendar,
    LiUser,
    LiClock,
    LiCross,
    LiChevronLeft,
    LiElement3,
    LiTextAlignLeft,
    LiChevronDown,
    LiMapPin,
    LiMoney,
    LiPhone,
    LiTickCircle,
    LiPlay,
    LiUserCross,
    LiReceipt,
    LiEdit,
    LiCamera,
} from '@/icons'

const { TabNav, TabList } = Tabs

const pageSizeOption = (t: Translator) => [
    { value: 10, label: `10 ${t('reservations.perPage', '/ page')}` },
    { value: 25, label: `25 ${t('reservations.perPage', '/ page')}` },
    { value: 50, label: `50 ${t('reservations.perPage', '/ page')}` },
    { value: 100, label: `100 ${t('reservations.perPage', '/ page')}` },
]

const sortableFields = (t: Translator) => [
    { key: 'pickup_datetime', label: t('reservations.sortFields.pickupDate', 'Pickup date') },
    { key: 'expected_return_datetime', label: t('reservations.sortFields.returnDate', 'Return date') },
    { key: 'created_at', label: t('reservations.sortFields.createdDate', 'Created date') },
    { key: 'total_amount', label: t('reservations.sortFields.totalAmount', 'Total amount') },
    { key: 'status', label: t('reservations.table.status', 'Status') },
]

const paymentStatusFilterOptions = (t: Translator) => [
    { value: '', label: t('reservations.all', 'All') },
    { value: 'paid', label: t('reservations.payment.paid', 'Paid') },
    { value: 'partial', label: t('reservations.payment.partial', 'Partial') },
    { value: 'unpaid', label: t('reservations.payment.unpaid', 'Unpaid') },
]

const csvHeaders = (t: Translator) => [
    { label: t('reservations.table.reservation', 'Reservation'), key: 'reservation_number' },
    { label: t('reservations.table.status', 'Status'), key: 'status' },
    { label: t('reservations.table.payment', 'Payment'), key: 'payment_status' },
    { label: t('reservations.table.car', 'Car'), key: 'car' },
    { label: t('reservations.table.client', 'Client'), key: 'client' },
    { label: t('reservations.csv.pickup', 'Pickup'), key: 'pickup_datetime' },
    { label: t('reservations.csv.return', 'Return'), key: 'expected_return_datetime' },
    { label: t('reservations.table.created', 'Created'), key: 'created_at' },
    { label: t('reservations.table.createdBy', 'Created by'), key: 'created_by' },
    { label: `${t('reservations.csv.totalMad', 'Total')} (${currencyCode()})`, key: 'total_amount' },
]

type ReservationCardStyle = { bg: string; icon: ReactNode; label: string }

const getReservationCardMap = (t: Translator): Record<ReservationStatus, ReservationCardStyle> => ({
    pending: { bg: 'bg-warning', icon: <LiClock />, label: t('reservations.status.pending', 'Pending') },
    confirmed: { bg: 'bg-primary', icon: <LiTickCircle />, label: t('reservations.status.confirmed', 'Confirmed') },
    reserved: { bg: 'bg-purple-600', icon: <LiPhone />, label: t('reservations.status.reserved', 'Reserved') },
    active: { bg: 'bg-success', icon: <LiCar />, label: t('reservations.status.active', 'Active') },
    completed: { bg: 'bg-info', icon: <LiBoxTick />, label: t('reservations.status.completed', 'Completed') },
    cancelled: { bg: 'bg-error', icon: <LiCross />, label: t('reservations.status.cancelled', 'Cancelled') },
    no_show: { bg: 'bg-gray-500', icon: <LiBoxTime />, label: t('reservations.status.no_show', 'No Show') },
})

const paymentTextColor: Record<PaymentStatus, string> = {
    paid: 'text-success',
    partial: 'text-warning',
    unpaid: 'text-error',
}

/** Tab count badge colours, mirroring the reservation row tints. */
const tabCountClass: Record<ReservationStatus, string> = {
    pending: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    confirmed: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
    reserved: 'bg-purple-100 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    completed: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    no_show: 'bg-gray-200 text-gray-700 dark:bg-gray-600/40 dark:text-gray-300',
}

const tabCountTotalClass =
    'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'

type ReservationFormDialogProps = {
    open: boolean
    reservation: Reservation | null
    onClose: () => void
    onSaved: () => void
}

const ReservationFormDialog = ({
    open,
    reservation,
    onClose,
    onSaved,
}: ReservationFormDialogProps) => (
    <Dialog
        isOpen={open}
        onClose={onClose}
        width={880}
        className="max-h-[90dvh] overflow-hidden"
    >
        <ReservationForm
            reservation={reservation}
            isOpen={open}
            embedded
            onCancel={onClose}
            onSaved={onSaved}
        />
    </Dialog>
)

type ClientFormDialogProps = {
    open: boolean
    client: Client | null
    onClose: () => void
    onSaved: () => void
}

const ClientFormDialog = ({
    open,
    client,
    onClose,
    onSaved,
}: ClientFormDialogProps) => {
    const { t } = useTranslation()
    return (
        <Dialog
            isOpen={open}
            onClose={onClose}
            width={760}
            className="max-h-[90vh] overflow-y-auto"
        >
            <h5 className="mb-6 text-base font-bold dark:text-gray-100">
                {client
                    ? t('clients.editClient', 'Edit client')
                    : t('clients.addClient', 'Add client')}
            </h5>
            <ClientForm
                client={client}
                isOpen={open}
                onCancel={onClose}
                onSaved={onSaved}
            />
        </Dialog>
    )
}

type CancelDialogProps = {
    reservation: Reservation | null
    onClose: () => void
    onCancelled: () => void
}

const CancelDialog = ({
    reservation,
    onClose,
    onCancelled,
}: CancelDialogProps) => {
    const { t } = useTranslation()
    const [reason, setReason] = useState('')
    const [submitting, setSubmitting] = useState(false)

    const handleCancel = async () => {
        if (!reservation || !reason.trim() || submitting) {
            return
        }
        setSubmitting(true)
        try {
            await apiCancelReservation(reservation.id, {
                reason: reason.trim(),
            })
            toast.push(
                <Notification type="success" title={t('reservations.reservationCancelled', 'Reservation cancelled')} />,
            )
            onCancelled()
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t('reservations.couldNotCancel', 'Could not cancel reservation')}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog isOpen={Boolean(reservation)} onClose={onClose} width={480}>
            <h5 className="mb-4 text-base font-bold dark:text-gray-100">
                {t('reservations.dialogs.cancelTitle', 'Cancel reservation {{number}}', { number: reservation?.reservation_number })}
            </h5>
            <Form
                onSubmit={(e) => {
                    e.preventDefault()
                    handleCancel()
                }}
            >
                <FormItem label={t('reservations.dialogs.reasonRequired', 'Reason (required)')}>
                    <Input
                        textArea
                        placeholder={t('reservations.dialogs.cancelReasonPlaceholder', 'e.g. Client changed plans')}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                    />
                </FormItem>
                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('reservations.form.back', 'Back')}
                    </Button>
                    <Button
                        variant="solid"
                        loading={submitting}
                        disabled={!reason.trim()}
                    >
                        {t('reservations.actions.cancel', 'Cancel reservation')}
                    </Button>
                </div>
            </Form>
        </Dialog>
    )
}

type NoShowDialogProps = {
    reservation: Reservation | null
    onClose: () => void
    onNoShow: () => void
}

const NoShowDialog = ({
    reservation,
    onClose,
    onNoShow,
}: NoShowDialogProps) => {
    const { t } = useTranslation()
    const [reason, setReason] = useState('')
    const [submitting, setSubmitting] = useState(false)

    const handleNoShow = async () => {
        if (!reservation || !reason.trim() || submitting) {
            return
        }
        setSubmitting(true)
        try {
            await apiMarkReservationNoShow(reservation.id, {
                reason: reason.trim(),
            })
            toast.push(
                <Notification
                    type="success"
                    title={t('reservations.reservationMarkedNoShow', 'Reservation marked as no show')}
                />,
            )
            onNoShow()
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t('reservations.couldNotMarkNoShow', 'Could not mark reservation as no show')}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog isOpen={Boolean(reservation)} onClose={onClose} width={480}>
            <h5 className="mb-4 text-base font-bold dark:text-gray-100">
                {t('reservations.dialogs.noShowTitle', 'Mark as no show')} {reservation?.reservation_number}
            </h5>
            <Form
                onSubmit={(e) => {
                    e.preventDefault()
                    handleNoShow()
                }}
            >
                <FormItem label={t('reservations.dialogs.reasonRequired', 'Reason (required)')}>
                    <Input
                        textArea
                        placeholder={t('reservations.dialogs.noShowReasonPlaceholder', 'e.g. Client never arrived at pickup')}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                    />
                </FormItem>
                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('reservations.form.back', 'Back')}
                    </Button>
                    <Button
                        variant="solid"
                        loading={submitting}
                        disabled={!reason.trim()}
                    >
                        {t('reservations.dialogs.noShowSubmit', 'Mark as no show')}
                    </Button>
                </div>
            </Form>
        </Dialog>
    )
}

type ActivateDialogProps = {
    reservation: Reservation | null
    onClose: () => void
    onActivated: () => void
}

const ActivateDialog = ({
    reservation,
    onClose,
    onActivated,
}: ActivateDialogProps) => {
    const { t } = useTranslation()
    const [mileage, setMileage] = useState('')
    const [fuel, setFuel] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const inspectionRef = useRef<CarInspectionHandle>(null)

    useEffect(() => {
        const currentMileage = reservation?.car?.current_mileage
        setMileage(currentMileage != null ? String(currentMileage) : '')
        setFuel('')
        inspectionRef.current?.reset()
    }, [reservation])

    const handleActivate = async () => {
        if (!reservation || submitting) {
            return
        }
        setSubmitting(true)
        try {
            const formData = new FormData()
            if (mileage.trim()) {
                formData.append('pickup_mileage', mileage.trim())
            }
            if (fuel.trim()) {
                formData.append('pickup_fuel_level', fuel.trim())
            }
            inspectionRef.current?.appendTo(formData)
            await apiActivateReservation(reservation.id, formData)
            toast.push(
                <Notification type="success" title={t('reservations.reservationActivated', 'Reservation activated')} />,
            )
            onActivated()
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t('reservations.couldNotActivate', 'Could not activate reservation')}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog isOpen={Boolean(reservation)} onClose={onClose} width={720}>
            <h5 className="mb-1 text-base font-bold dark:text-gray-100">
                {t('reservations.actions.activate', 'Activate')} {reservation?.reservation_number}
            </h5>
            <p className="mb-4 text-sm text-gray-400">
                {t('reservations.dialogs.activateDesc', 'Client signed the contract — the car goes on rent.')}
            </p>
            <Form
                onSubmit={(e) => {
                    e.preventDefault()
                    handleActivate()
                }}
            >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormItem label={t('reservations.dialogs.pickupMileage', 'Pickup mileage (km)')}>
                        <Input
                            type="number"
                            placeholder={t('reservations.form.optional', 'Optional')}
                            value={mileage}
                            onChange={(e) => setMileage(e.target.value)}
                        />
                    </FormItem>
                    <FormItem label={t('reservations.dialogs.pickupFuel', 'Pickup fuel level (%)')}>
                        <Input
                            type="number"
                            placeholder={t('reservations.form.optional', 'Optional')}
                            value={fuel}
                            onChange={(e) => setFuel(e.target.value)}
                        />
                    </FormItem>
                </div>

                <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-700">
                    <CarInspection ref={inspectionRef} type="pickup" />
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('reservations.form.back', 'Back')}
                    </Button>
                    <Button
                        variant="solid"
                        loading={submitting}
                    >
                        {t('reservations.dialogs.activateSubmit', 'Activate reservation')}
                    </Button>
                </div>
            </Form>
        </Dialog>
    )
}

type CompleteDialogProps = {
    reservation: Reservation | null
    onClose: () => void
    onCompleted: () => void
}

const CompleteDialog = ({
    reservation,
    onClose,
    onCompleted,
}: CompleteDialogProps) => {
    const { t } = useTranslation()
    const [mileage, setMileage] = useState('')
    const [fuel, setFuel] = useState('')
    const [issues, setIssues] = useState('')
    const [accidentReported, setAccidentReported] = useState(false)
    const [cautionExists, setCautionExists] = useState(false)
    const [cautionDeducted, setCautionDeducted] = useState('0')
    const [franchiseExists, setFranchiseExists] = useState(false)
    const [franchiseApplied, setFranchiseApplied] = useState('0')
    const [settlementReason, setSettlementReason] = useState('')
    const [submitting, setSubmitting] = useState(false)
    const inspectionRef = useRef<CarInspectionHandle>(null)

    const allowance = reservation?.max_mileage ?? 0
    const additionalRate = reservation?.price_per_additional_km ?? 0
    const returnMileage = Number(mileage)
    const hasReturnMileage = mileage.trim() !== '' && Number.isFinite(returnMileage)
    const extraKm =
        allowance > 0 &&
        additionalRate > 0 &&
        hasReturnMileage &&
        reservation?.pickup_mileage != null
            ? Math.max(0, returnMileage - reservation.pickup_mileage - allowance)
            : 0

    useEffect(() => {
        setMileage('')
        setFuel('')
        setIssues('')
        setAccidentReported(false)
        setCautionExists(Number(reservation?.deposit_amount ?? 0) > 0)
        setCautionDeducted('0')
        setFranchiseExists(false)
        setFranchiseApplied('0')
        setSettlementReason('')
        inspectionRef.current?.reset()
    }, [reservation])

    const handleComplete = async () => {
        if (!reservation || submitting) {
            return
        }
        setSubmitting(true)
        try {
            const formData = new FormData()
            if (mileage.trim()) {
                formData.append('return_mileage', mileage.trim())
            }
            if (fuel.trim()) {
                formData.append('return_fuel_level', fuel.trim())
            }
            if (issues.trim()) {
                formData.append('reported_issues', issues.trim())
            }
            formData.append('accident_reported', accidentReported ? '1' : '0')
            formData.append('caution_exists', cautionExists ? '1' : '0')
            formData.append('caution_deducted_amount', cautionDeducted.trim() || '0')
            formData.append('franchise_exists', franchiseExists ? '1' : '0')
            formData.append('franchise_applied_amount', franchiseApplied.trim() || '0')
            if (settlementReason.trim()) {
                formData.append('reason', settlementReason.trim())
            }
            inspectionRef.current?.appendTo(formData)
            await apiCompleteReservation(reservation.id, formData)
            toast.push(
                <Notification type="success" title={t('reservations.reservationCompleted', 'Reservation completed')} />,
            )
            onCompleted()
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t('reservations.couldNotComplete', 'Could not complete reservation')}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <Dialog isOpen={Boolean(reservation)} onClose={onClose} width={720}>
            <h5 className="mb-1 text-base font-bold dark:text-gray-100">
                {t('reservations.actions.complete', 'Complete')} {reservation?.reservation_number}
            </h5>
            <p className="mb-4 text-sm text-gray-400">
                {t('reservations.dialogs.completeDesc', 'Car returned — the reservation is finished.')}
            </p>
            <Form
                onSubmit={(e) => {
                    e.preventDefault()
                    handleComplete()
                }}
            >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormItem label={t('reservations.dialogs.returnMileage', 'Return mileage (km)')}>
                        <Input
                            type="number"
                            placeholder={t('reservations.form.optional', 'Optional')}
                            value={mileage}
                            onChange={(e) => setMileage(e.target.value)}
                        />
                    </FormItem>
                    <FormItem label={t('reservations.dialogs.returnFuel', 'Return fuel level (%)')}>
                        <Input
                            type="number"
                            placeholder={t('reservations.form.optional', 'Optional')}
                            value={fuel}
                            onChange={(e) => setFuel(e.target.value)}
                        />
                    </FormItem>
                </div>
                {allowance > 0 && additionalRate > 0 && (
                    <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500 dark:bg-gray-800 dark:text-gray-300">
                        {t('reservations.dialogs.excessMileagePreview', {
                            km: extraKm,
                            amount: money(extraKm * additionalRate),
                            defaultValue: 'Extra mileage: {{km}} km · charge: {{amount}}',
                        })}
                    </p>
                )}
                <FormItem label={t('reservations.dialogs.reportedIssues', 'Reported issues')}>
                    <Input
                        textArea
                        placeholder={t('reservations.dialogs.reportedIssuesPlaceholder', 'Any damage or issues found on return (optional)')}
                        value={issues}
                        onChange={(e) => setIssues(e.target.value)}
                    />
                </FormItem>

                <FormItem label={t('reservations.dialogs.accidentReported', 'Accident occurred during the rental')}>
                    <Switcher checked={accidentReported} onChange={setAccidentReported} />
                </FormItem>

                {!accidentReported ? (
                    <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-500 dark:bg-gray-800 dark:text-gray-300">
                        {t('reservations.dialogs.cautionReturnedFull', {
                            amount: money(reservation?.deposit_amount ?? 0),
                            defaultValue: 'Caution returned in full: {{amount}}',
                        })}
                    </p>
                ) : (
                    <div className="grid gap-3 rounded-lg border border-gray-200 p-3 dark:border-gray-700">
                        <p className="text-sm text-gray-400">
                            {t('reservations.dialogs.accidentSettlementDesc', 'Confirm the caution and the insurance excess, then record what was applied or deducted.')}
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <FormItem label={t('reservations.dialogs.cautionExists', 'Caution exists')}>
                                <Switcher checked={cautionExists} onChange={setCautionExists} />
                            </FormItem>
                            {cautionExists && (
                                <FormItem label={t('reservations.dialogs.cautionDeducted', 'Amount deducted from caution')}>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={reservation?.deposit_amount ?? 0}
                                        step="0.01"
                                        value={cautionDeducted}
                                        onChange={(e) => setCautionDeducted(e.target.value)}
                                    />
                                </FormItem>
                            )}
                            <FormItem label={t('reservations.dialogs.franchiseExists', 'Insurance excess exists')}>
                                <Switcher checked={franchiseExists} onChange={setFranchiseExists} />
                            </FormItem>
                            {franchiseExists && (
                                <FormItem label={t('reservations.dialogs.franchiseApplied', 'Franchise amount applied')}>
                                    <Input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={franchiseApplied}
                                        onChange={(e) => setFranchiseApplied(e.target.value)}
                                    />
                                </FormItem>
                            )}
                        </div>
                        <FormItem label={t('reservations.dialogs.reasonRequired', 'Reason (required)')}>
                            <Input
                                textArea
                                placeholder={t('reservations.dialogs.settlementReasonPlaceholder', 'e.g. Rear bumper damage — deducted from caution')}
                                value={settlementReason}
                                onChange={(e) => setSettlementReason(e.target.value)}
                            />
                        </FormItem>
                        <p className="text-sm text-gray-400">
                            {t('reservations.dialogs.cautionReturnedNet', {
                                amount: money(Math.max(0, Number(reservation?.deposit_amount ?? 0) - (cautionExists ? Number(cautionDeducted) || 0 : 0))),
                                defaultValue: 'Caution returned: {{amount}}',
                            })}
                        </p>
                    </div>
                )}

                <div className="mt-4 border-t border-gray-100 pt-4 dark:border-gray-700">
                    <CarInspection ref={inspectionRef} type="return" />
                </div>

                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('reservations.form.back', 'Back')}
                    </Button>
                    <Button
                        variant="solid"
                        loading={submitting}
                    >
                        {t('reservations.dialogs.completeSubmit', 'Complete reservation')}
                    </Button>
                </div>
            </Form>
        </Dialog>
    )
}

type ExpandableReservationDetailsProps = {
    reservation: Reservation
    expand: boolean
    onExpand: () => void
    onConfirm: (reservation: Reservation) => void
    onActivate: (reservation: Reservation) => void
    onComplete: (reservation: Reservation) => void
    onCancel: (reservation: Reservation) => void
    onNoShow: (reservation: Reservation) => void
    onEdit: (reservation: Reservation) => void
    onInvoice: (reservation: Reservation) => void
    onInspections: (reservation: Reservation) => void
}

const ExpandableReservationDetails = ({
    reservation,
    expand,
    onExpand,
    onConfirm,
    onActivate,
    onComplete,
    onCancel,
    onNoShow,
    onEdit,
    onInvoice,
    onInspections,
}: ExpandableReservationDetailsProps) => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const extras = reservation.extras ?? []
    const extrasTotal = extras.reduce(
        (sum, extra) => sum + extra.total_price,
        0,
    )

    return (
        <Collapsible open={expand}>
            <div
                className="flex justify-between px-4 py-2.5 group cursor-pointer"
                role="toggle"
                onClick={onExpand}
            >
                <span className="heading-text font-medium group-hover:text-primary">
                    {expand ? t('reservations.hideDetails', 'Hide Details') : t('reservations.showDetails', 'Show Details')}
                </span>
                <LiChevronLeft
                    className={`text-lg transition-transform group-hover:text-primary ${
                        expand ? '-rotate-90' : ''
                    }`}
                />
            </div>
            <Collapsible.Content>
                <div className="p-4 space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-3">
                            <div className="font-semibold heading-text uppercase tracking-wide flex items-center gap-2">
                                <LiCar className="text-base" />
                                <span>{t('reservations.carTrip', 'Car & Trip')}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="flex items-center gap-1 heading-text font-medium">
                                    <LiCar className="text-base" />
                                    {reservation.car?.registration_number ??
                                        '—'}
                                </span>
                                <span>·</span>
                                <span className="heading-text font-medium">
                                    {money(reservation.daily_rate)}/day ×{' '}
                                    {reservation.rental_days} days
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <LiCalendar className="text-base" />
                                <span className="font-medium">
                                    {formatDateTime(
                                        reservation.pickup_datetime,
                                    )}{' '}
                                    →{' '}
                                    {formatDateTime(
                                        reservation.expected_return_datetime,
                                    )}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <LiMapPin className="text-base" />
                                <span className="font-medium">
                                    {reservation.pickup_location ?? '—'} →{' '}
                                    {reservation.return_location ?? '—'}
                                </span>
                            </div>
                        </div>
                        <div className="space-y-3">
                            <div className="font-semibold heading-text uppercase tracking-wide flex items-center gap-2">
                                <LiUser className="text-base" />
                                <span>{t('clients.manage', 'Clients')}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <LiUser className="text-base" />
                                <span className="heading-text font-medium">
                                    {reservation.primary_client?.full_name ??
                                        '—'}
                                </span>
                                {reservation.primary_client?.phone && (
                                    <span className="flex items-center gap-1 text-sm">
                                        <LiPhone className="text-base" />
                                        {reservation.primary_client.phone}
                                    </span>
                                )}
                            </div>
                            {reservation.secondary_client && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <LiUser className="text-base" />
                                    <span className="heading-text font-medium">
                                        {reservation.secondary_client.full_name}
                                    </span>
                                    {reservation.secondary_client.phone && (
                                        <span className="flex items-center gap-1 text-sm">
                                            <LiPhone className="text-base" />
                                            {reservation.secondary_client.phone}
                                        </span>
                                    )}
                                </div>
                            )}
                            {reservation.remarks && (
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                    {reservation.remarks}
                                </p>
                            )}
                            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                                <span>
                                    {t('reservations.table.createdBy', 'Created by')}:
                                </span>
                                <span className="font-medium heading-text">
                                    {reservation.created_by?.full_name ?? '—'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="font-semibold heading-text uppercase tracking-wide flex items-center gap-2">
                            <LiMoney className="text-base" />
                            <span>{t('reservations.pricingSummary', 'Pricing Summary')}</span>
                        </div>
                        <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 space-y-3">
                            <div className="flex justify-between items-center">
                                <span className="font-medium">{t('reservations.subtotal', 'Subtotal')}</span>
                                <span className="font-medium heading-text">
                                    {money(reservation.subtotal)}
                                </span>
                            </div>
                            {extras.length > 0 && (
                                <div className="flex justify-between items-center">
                                    <span className="font-medium">
                                        {t(
                                            'reservations.extrasCount',
                                            'Extras ({{count}})',
                                            { count: extras.length },
                                        )}
                                    </span>
                                    <span className="font-medium heading-text">
                                        {money(extrasTotal)}
                                    </span>
                                </div>
                            )}
                            {reservation.discount_amount > 0 && (
                                <div className="flex justify-between items-center">
                                    <span className="font-medium">
                                        {t('reservations.discount', 'Discount')}
                                    </span>
                                    <span className="font-medium heading-text">
                                        -{money(reservation.discount_amount)}
                                    </span>
                                </div>
                            )}
                            <div className="flex justify-between items-center">
                                <span className="font-medium">{t('reservations.tax', 'Tax')}</span>
                                <span className="font-medium heading-text">
                                    {money(reservation.tax_amount)}
                                </span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="font-medium">{t('reservations.deposit', 'Caution')}</span>
                                <span className="font-medium heading-text">
                                    {money(reservation.deposit_amount)}
                                </span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="font-medium">{t('reservations.franchise', 'Franchise')}</span>
                                <span className="font-medium heading-text">
                                    {money(reservation.franchise_amount)}
                                </span>
                            </div>
                            {(reservation.max_mileage ?? 0) > 0 && (
                                <div className="flex justify-between items-center">
                                    <span className="font-medium">
                                        {t('reservations.form.maxMileage', 'Maximum mileage (km)')}
                                    </span>
                                    <span className="font-medium heading-text">
                                        {reservation.max_mileage} km
                                    </span>
                                </div>
                            )}
                            {(reservation.price_per_additional_km ?? 0) > 0 && (
                                <div className="flex justify-between items-center">
                                    <span className="font-medium">
                                        {t(
                                            'reservations.form.pricePerAdditionalKm',
                                            'Price per additional kilometer',
                                        )}
                                    </span>
                                    <span className="font-medium heading-text">
                                        {money(reservation.price_per_additional_km)}/km
                                    </span>
                                </div>
                            )}
                            {(reservation.status === 'completed' || reservation.accident_reported) && (
                                <div className="grid gap-1 border-t border-gray-100 pt-3 text-sm dark:border-gray-700">
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-400">
                                            {t('reservations.dialogs.accidentReported', 'Accident occurred during the rental')}
                                        </span>
                                        <span className="font-medium heading-text">
                                            {reservation.accident_reported
                                                ? t('activity.yes', 'Yes')
                                                : t('activity.no', 'No')}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-400">
                                            {t('reservations.dialogs.cautionReturned', 'Caution returned')}
                                        </span>
                                        <span className="font-medium heading-text">
                                            {money(reservation.caution_returned_amount ?? 0)}
                                        </span>
                                    </div>
                                    {Boolean(reservation.caution_deducted_amount) && (
                                        <div className="flex justify-between items-center">
                                            <span className="text-gray-400">
                                                {t('reservations.dialogs.cautionDeducted', 'Amount deducted from caution')}
                                            </span>
                                            <span className="font-medium heading-text">
                                                {money(reservation.caution_deducted_amount ?? 0)}
                                            </span>
                                        </div>
                                    )}
                                    {Boolean(reservation.franchise_applied_amount) && (
                                        <div className="flex justify-between items-center">
                                            <span className="text-gray-400">
                                                {t('reservations.dialogs.franchiseApplied', 'Franchise amount applied')}
                                            </span>
                                            <span className="font-medium heading-text">
                                                {money(reservation.franchise_applied_amount ?? 0)}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                            <div className="border-t border-gray-200 dark:border-gray-600 pt-3">
                                <div className="flex justify-between items-center">
                                    <span className="text-base font-semibold heading-text">
                                        {t('reservations.total', 'Total')}
                                    </span>
                                    <span className="text-base font-bold heading-text">
                                        {money(reservation.total_amount)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-start gap-2 border-t border-gray-200 dark:border-gray-600 pt-4 sm:justify-end">
                        {can('reservations.confirm') &&
                            ['pending', 'reserved'].includes(
                                reservation.status,
                            ) && (
                                <Button
                                    size="sm"
                                    variant="solid"
                                    onClick={() => onConfirm(reservation)}
                                >
                                    {t(
                                        'reservations.actions.confirm',
                                        'Confirm',
                                    )}
                                </Button>
                            )}
                        {can('reservations.activate') &&
                            ['confirmed', 'reserved'].includes(
                                reservation.status,
                            ) && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-success hover:bg-success-subtle"
                                    onClick={() => onActivate(reservation)}
                                >
                                    {t(
                                        'reservations.actions.activate',
                                        'Activate',
                                    )}
                                </Button>
                            )}
                        {can('reservations.complete') &&
                            reservation.status === 'active' && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-primary hover:bg-primary-subtle"
                                    onClick={() => onComplete(reservation)}
                                >
                                    {t(
                                        'reservations.actions.complete',
                                        'Complete',
                                    )}
                                </Button>
                            )}
                        {can('reservations.update') &&
                            ['pending', 'confirmed', 'reserved'].includes(
                                reservation.status,
                            ) && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                                    onClick={() => onNoShow(reservation)}
                                >
                                    {t(
                                        'reservations.actions.noShow',
                                        'No show',
                                    )}
                                </Button>
                            )}
                        {can('reservations.cancel') &&
                            [
                                'pending',
                                'confirmed',
                                'reserved',
                                'active',
                            ].includes(reservation.status) && (
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-error hover:bg-error-subtle"
                                    onClick={() => onCancel(reservation)}
                                >
                                    {t(
                                        'reservations.actions.cancel',
                                        'Cancel',
                                    )}
                                </Button>
                            )}
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-primary hover:bg-primary-subtle"
                            icon={<LiCamera />}
                            onClick={() => onInspections(reservation)}
                        >
                            {t(
                                'reservations.actions.inspections',
                                'Inspection sheet',
                            )}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="text-primary hover:bg-primary-subtle"
                            onClick={() => onInvoice(reservation)}
                        >
                            {t('reservations.actions.invoice', 'Invoice')}
                        </Button>
                        {can('reservations.update') && (
                            <Button
                                size="sm"
                                variant="subtle"
                                onClick={() => onEdit(reservation)}
                            >
                                {t('reservations.actions.edit', 'Edit')}
                            </Button>
                        )}
                    </div>
                </div>
            </Collapsible.Content>
        </Collapsible>
    )
}

const Reservations = () => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const navigate = useNavigate()

    const [reservations, setReservations] = useState<Reservation[]>([])
    const [loading, setLoading] = useState(true)
    const [total, setTotal] = useState(0)
    const [pageIndex, setPageIndex] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [q, setQ] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('')
    const [range, setRange] = useDefaultPeriodRange()
    const [sortBy, setSortBy] = useState('')
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
    const [expandedId, setExpandedId] = useState<number | null>(null)
    const [viewMode, setViewMode] = useState<'card' | 'table'>('table')

    const [summary, setSummary] = useState<DashboardSummary | null>(null)

    const [dialogOpen, setDialogOpen] = useState(false)
    const [editing, setEditing] = useState<Reservation | null>(null)
    const [cancelling, setCancelling] = useState<Reservation | null>(null)
    const [noShowing, setNoShowing] = useState<Reservation | null>(null)
    const [activating, setActivating] = useState<Reservation | null>(null)
    const [completing, setCompleting] = useState<Reservation | null>(null)
    const [inspectionReservation, setInspectionReservation] =
        useState<Reservation | null>(null)
    const [editingClient, setEditingClient] = useState<Client | null>(null)
    const [clientDialogOpen, setClientDialogOpen] = useState(false)

    const { larger } = useResponsive()
    const { getReservationRowClassName } = useReservationRowColoring()

    const fetchReservations = useCallback(() => {
        setLoading(true)
        const params: Record<string, unknown> = {
            page: pageIndex,
            per_page: pageSize,
            pickup_from: dayjs(range.from).format('YYYY-MM-DD'),
            pickup_to: dayjs(range.to).format('YYYY-MM-DD'),
        }
        if (q.trim()) {
            params.q = q.trim()
        }
        if (statusFilter) {
            params.status = statusFilter
        }
        if (paymentStatusFilter) {
            params.payment_status = paymentStatusFilter
        }
        if (sortBy) {
            params.sort_by = sortBy
            params.sort_dir = sortDir
        }
        apiGetReservations(params)
            .then((res) => {
                setReservations(res.data)
                setTotal(res.meta.total)
            })
            .catch(() => {
                setReservations([])
                setTotal(0)
            })
            .finally(() => setLoading(false))
    }, [
        pageIndex,
        pageSize,
        q,
        statusFilter,
        paymentStatusFilter,
        range,
        sortBy,
        sortDir,
    ])

    useEffect(() => {
        fetchReservations()
    }, [fetchReservations])

    useEffect(() => {
        apiGetDashboardSummary({
            from: dayjs(range.from).format('YYYY-MM-DD'),
            to: dayjs(range.to).format('YYYY-MM-DD'),
        })
            .then(setSummary)
            .catch(() => setSummary(null))
    }, [range])

    const handleConfirm = useCallback(
        async (reservation: Reservation) => {
            try {
                await apiConfirmReservation(reservation.id)
                toast.push(
                    <Notification
                        type="success"
                        title={t('reservations.confirmedToast', { number: reservation.reservation_number, defaultValue: '{{number}} confirmed' })}
                    />,
                )
                fetchReservations()
            } catch {
                toast.push(
                    <Notification
                        type="danger"
                        title={t('reservations.couldNotConfirm', 'Could not confirm reservation')}
                    />,
                )
            }
        },
        [fetchReservations, t],
    )

    const handleExpand = (id: number) => {
        setExpandedId((current) => (current === id ? null : id))
    }

    const columns = useMemo<ColumnDef<Reservation>[]>(
        () => [
            {
                header: t('reservations.table.reservation', 'Reservation'),
                accessorKey: 'reservation_number',
                cell: (props) => (
                    <span className="font-semibold heading-text text-nowrap">
                        #{props.row.original.reservation_number}
                    </span>
                ),
            },
            {
                header: t('reservations.table.car', 'Car'),
                accessorKey: 'car.registration_number',
                cell: (props) => {
                    const car = props.row.original.car
                    if (!car) return <span className="text-gray-400">—</span>
                    return (
                        <span className="font-medium text-nowrap cursor-pointer hover:text-primary select-none"
                              onClick={() => navigate(`${APPS_PREFIX_PATH}/vehicules/${car.id}/overview`)}>
                            {car.registration_number}
                        </span>
                    )
                },
            },
            {
                header: t('reservations.table.client', 'Client'),
                accessorKey: 'primary_client.full_name',
                cell: (props) => {
                    const client = props.row.original.primary_client
                    if (!client) return <span className="text-gray-400">—</span>
                    return (
                        <span className="font-medium text-nowrap cursor-pointer hover:text-primary select-none"
                              onClick={async () => {
                                  try {
                                      const fullClient = await apiGetClient(client.id)
                                      setEditingClient(fullClient)
                                      setClientDialogOpen(true)
                                  } catch {
                                      // fallback: use minimal client data
                                      setEditingClient(client as Client)
                                      setClientDialogOpen(true)
                                  }
                              }}>
                            {client.full_name}
                        </span>
                    )
                },
            },
            {
                header: t('reservations.table.period', 'Period'),
                accessorKey: 'pickup_datetime',
                cell: (props) => {
                    const reservation = props.row.original
                    return (
                        <div className="flex flex-col text-nowrap">
                            <span>
                                {formatDateTime(reservation.pickup_datetime)}
                            </span>
                            <span className="text-xs text-gray-400">
                                →{' '}
                                {formatDateTime(
                                    reservation.expected_return_datetime,
                                )}
                            </span>
                        </div>
                    )
                },
            },
            {
                header: t('reservations.table.created', 'Created'),
                accessorKey: 'created_at',
                cell: (props) => (
                    <span className="text-nowrap text-gray-500 dark:text-gray-400">
                        {formatDateTime(props.row.original.created_at)}
                    </span>
                ),
            },
            {
                header: t('reservations.table.createdBy', 'Created by'),
                id: 'created_by',
                cell: (props) => (
                    <span className="text-nowrap text-gray-500 dark:text-gray-400">
                        {props.row.original.created_by?.full_name ?? '—'}
                    </span>
                ),
            },
            {
                header: t('reservations.table.total', 'Total'),
                accessorKey: 'total_amount',
                cell: (props) => (
                    <span className="font-semibold heading-text text-nowrap">
                        {money(props.row.original.total_amount)}
                    </span>
                ),
            },
            {
                header: t('reservations.table.payment', 'Payment'),
                accessorKey: 'payment_status',
                cell: (props) => {
                    const status = props.row.original.payment_status
                    return (
                        <Tag
                            className={classNames(
                                'capitalize border-0',
                                tagToneClass[paymentStatusTone[status]],
                            )}
                        >
                            {t(`reservations.payment.${status}`, status)}
                        </Tag>
                    )
                },
            },
            {
                header: t('reservations.table.status', 'Status'),
                accessorKey: 'status',
                cell: (props) => {
                    const status = props.row.original.status
                    return (
                        <Tag
                            className={classNames(
                                'capitalize border-0',
                                tagToneClass[reservationStatusTone[status]],
                            )}
                        >
                            {t(`reservations.status.${status}`, status)}
                        </Tag>
                    )
                },
            },
            {
                header: '',
                id: 'actions',
                cell: (props) => {
                    const reservation = props.row.original
                    const status = reservation.status
                    return (
                        <div className="flex items-center justify-end gap-1">
                            {can('reservations.confirm') &&
                                ['pending', 'reserved'].includes(status) && (
                                <Tooltip title={t('reservations.actions.confirm', 'Confirm')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="subtle"
                                        icon={<LiTickCircle />}
                                        aria-label={t('reservations.actions.confirm', 'Confirm')}
                                        onClick={() =>
                                            handleConfirm(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            {can('reservations.activate') &&
                                ['confirmed', 'reserved'].includes(status) && (
                                <Tooltip title={t('reservations.actions.activate', 'Activate')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-success hover:bg-success-subtle"
                                        icon={<LiPlay />}
                                        aria-label={t('reservations.actions.activate', 'Activate')}
                                        onClick={() =>
                                            setActivating(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            {can('reservations.complete') &&
                                status === 'active' && (
                                <Tooltip title={t('reservations.actions.complete', 'Complete')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-primary hover:bg-primary-subtle"
                                        icon={<LiBoxTick />}
                                        aria-label={t('reservations.actions.complete', 'Complete')}
                                        onClick={() =>
                                            setCompleting(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            {can('reservations.update') &&
                                ['pending', 'confirmed', 'reserved'].includes(
                                    status,
                                ) && (
                                <Tooltip title={t('reservations.actions.noShow', 'No show')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                                        icon={<LiUserCross />}
                                        aria-label={t('reservations.actions.noShow', 'No show')}
                                        onClick={() =>
                                            setNoShowing(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            {can('reservations.cancel') &&
                                [
                                    'pending',
                                    'confirmed',
                                    'reserved',
                                    'active',
                                ].includes(status) && (
                                <Tooltip title={t('reservations.actions.cancel', 'Cancel')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-error hover:bg-error-subtle"
                                        icon={<LiCross />}
                                        aria-label={t('reservations.actions.cancel', 'Cancel')}
                                        onClick={() =>
                                            setCancelling(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            {can('reservations.view') && (
                                <Tooltip title={t('reservations.actions.inspections', 'Inspection sheet')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-primary hover:bg-primary-subtle"
                                        icon={<LiCamera />}
                                        aria-label={t('reservations.actions.inspections', 'Inspection sheet')}
                                        onClick={() =>
                                            setInspectionReservation(reservation)
                                        }
                                    />
                                </Tooltip>
                            )}
                            <Tooltip title={t('reservations.actions.invoice', 'Invoice')} placement="top">
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-primary hover:bg-primary-subtle"
                                    icon={<LiReceipt />}
                                    aria-label={t('reservations.actions.invoice', 'Invoice')}
                                    onClick={() => {
                                        navigate(
                                            `${APPS_PREFIX_PATH}/reservations/${reservation.id}/facture`,
                                        )
                                    }}
                                />
                            </Tooltip>
                            {can('reservations.update') && (
                                <Tooltip title={t('reservations.actions.edit', 'Edit')} placement="top">
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        icon={<LiEdit />}
                                        aria-label={t('reservations.actions.edit', 'Edit')}
                                        onClick={() => {
                                            navigate(
                                                `${APPS_PREFIX_PATH}/reservations/${reservation.id}/modifier`,
                                            )
                                        }}
                                    />
                                </Tooltip>
                            )}
                        </div>
                    )
                },
            },
        ],
        [can, handleConfirm, navigate, t],
    )

    /**
     * Count shown next to a status tab. The summary is scoped to the selected
     * period, so the tabs and the table describe the same set of reservations.
     */
    const tabLabel = (label: string, status?: ReservationStatus) => {
        const count = summary
            ? status
                ? summary.reservations.by_status[status]
                : summary.reservations.total
            : '…'
        const countClass = status ? tabCountClass[status] : tabCountTotalClass

        return (
            <span className="flex items-center gap-1.5">
                {label}
                <span
                    className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${countClass}`}
                >
                    {count}
                </span>
            </span>
        )
    }

    const csvData = useMemo(
        () =>
            reservations.map((reservation) => ({
                reservation_number: reservation.reservation_number,
                status: reservation.status,
                payment_status: reservation.payment_status,
                car: reservation.car?.registration_number ?? '—',
                client: reservation.primary_client?.full_name ?? '—',
                pickup_datetime: formatDateTime(reservation.pickup_datetime),
                expected_return_datetime: formatDateTime(
                    reservation.expected_return_datetime,
                ),
                created_at: formatDateTime(reservation.created_at),
                created_by: reservation.created_by?.full_name ?? '',
                total_amount: reservation.total_amount,
            })),
        [reservations],
    )

    const getSortButtonLabel = () => {
        const field = sortableFields(t).find((item) => item.key === sortBy)
        return field ? `${t('reservations.sortBy', 'Sort by')}: ${field.label}` : t('reservations.sort', 'Sort')
    }

    const handleResetSort = () => {
        setSortBy('')
        setSortDir('desc')
    }

    return (
        <Container className="">
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="min-w-0">
                        {t('reservations.reservations', 'Reservations')}
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                        <PeriodPicker
                            value={range}
                            onChange={(value) => {
                                setRange(value)
                                setPageIndex(1)
                            }}
                        />
                        <CSVLink
                            filename="reservations.csv"
                            data={csvData}
                            headers={csvHeaders(t)}
                        >
                            <Button icon={<LiDownload />} className="shrink-0">
                                {larger.sm && t('reservations.export', 'Export')}
                            </Button>
                        </CSVLink>
                        {can('reservations.create') && (
                            <Button
                                variant="solid"
                                icon={<LiAdd />}
                                className="shrink-0"
                                onClick={() => {
                                    setEditing(null)
                                    setDialogOpen(true)
                                }}
                            >
                                {larger.sm &&
                                    t(
                                        'reservations.newReservation',
                                        'New reservation',
                                    )}
                            </Button>
                        )}
                    </div>
                </div>

                <Tabs
                    value={statusFilter}
                    onChange={(val) => {
                        setStatusFilter(val)
                        setPageIndex(1)
                        setExpandedId(null)
                    }}
                >
                    <TabList>
                        <TabNav value="">
                            {tabLabel(t('reservations.all', 'All'))}
                        </TabNav>
                        <TabNav value="pending">
                            {tabLabel(
                                t('reservations.status.pending', 'Pending'),
                                'pending',
                            )}
                        </TabNav>
                        <TabNav value="confirmed">
                            {tabLabel(
                                t('reservations.status.confirmed', 'Confirmed'),
                                'confirmed',
                            )}
                        </TabNav>
                        <TabNav value="reserved">
                            {tabLabel(
                                t('reservations.status.reserved', 'Reserved'),
                                'reserved',
                            )}
                        </TabNav>
                        <TabNav value="active">
                            {tabLabel(
                                t('reservations.status.active', 'Active'),
                                'active',
                            )}
                        </TabNav>
                        <TabNav value="completed">
                            {tabLabel(
                                t('reservations.status.completed', 'Completed'),
                                'completed',
                            )}
                        </TabNav>
                        <TabNav value="cancelled">
                            {tabLabel(
                                t('reservations.status.cancelled', 'Cancelled'),
                                'cancelled',
                            )}
                        </TabNav>
                        <TabNav value="no_show">
                            {tabLabel(
                                t('reservations.status.no_show', 'No Show'),
                                'no_show',
                            )}
                        </TabNav>
                    </TabList>
                </Tabs>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="w-full flex-1 sm:w-auto sm:flex-none sm:min-w-[250px]">
                        <DebouceInput
                            prefix={<LiSearch className="heading-text" />}
                            placeholder={t('reservations.searchPlaceholder', 'Search reservations…')}
                            onChange={(e) => {
                                setQ(e.target.value)
                                setPageIndex(1)
                            }}
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Segment
                            value={viewMode}
                            onChange={(value) =>
                                setViewMode(value as 'card' | 'table')
                            }
                        >
                            <Segment.Item value="card" className="px-2">
                                <LiElement3 />
                            </Segment.Item>
                            <Segment.Item value="table" className="px-2">
                                <LiTextAlignLeft />
                            </Segment.Item>
                        </Segment>
                        <Dropdown
                            placement="bottom-end"
                            renderTitle={
                                <Button
                                    icon={<LiChevronDown />}
                                    iconAlignment="end"
                                >
                                    {larger.sm ? (
                                        <span className="flex items-center gap-1">
                                            {t('reservations.paymentFilter', 'Payment')}{': '}
                                            {
                                                paymentStatusFilterOptions(t).find(
                                                    (option) =>
                                                        option.value ===
                                                        paymentStatusFilter,
                                                )?.label
                                            }
                                        </span>
                                    ) : (
                                        t('reservations.paymentFilter', 'Payment')
                                    )}
                                </Button>
                            }
                        >
                            {paymentStatusFilterOptions(t).map((option) => (
                                <Dropdown.Item
                                    key={option.value}
                                    onClick={() => {
                                        setPaymentStatusFilter(option.value)
                                        setPageIndex(1)
                                    }}
                                    active={
                                        paymentStatusFilter === option.value
                                    }
                                >
                                    <span className="flex items-center justify-between w-full">
                                        <span>{option.label}</span>
                                        {paymentStatusFilter ===
                                            option.value && <LiTickCircle />}
                                    </span>
                                </Dropdown.Item>
                            ))}
                        </Dropdown>
                        <Dropdown
                            placement="bottom-end"
                            renderTitle={
                                <Button
                                    icon={
                                        sortDir === 'asc' ? (
                                            <LiArrowUp />
                                        ) : (
                                            <LiArrowDown />
                                        )
                                    }
                                >
                                    {larger.sm ? (
                                        <span className="flex items-center gap-1">
                                            {getSortButtonLabel()}
                                        </span>
                                    ) : (
                                        ''
                                    )}
                                </Button>
                            }
                        >
                            <div className="mb-1">
                                <Segment
                                    value={sortDir}
                                    className="w-full"
                                    onChange={(value) =>
                                        setSortDir(value as 'asc' | 'desc')
                                    }
                                >
                                    <Segment.Item value="asc">
                                        <span className="flex items-center gap-1">
                                            <LiArrowUp />
                                            <span>{t('reservations.sortAsc', 'Asc')}</span>
                                        </span>
                                    </Segment.Item>
                                    <Segment.Item value="desc">
                                        <span className="flex items-center gap-1">
                                            <LiArrowDown />
                                            <span>{t('reservations.sortDesc', 'Desc')}</span>
                                        </span>
                                    </Segment.Item>
                                </Segment>
                            </div>
                            {sortableFields(t).map((field) => (
                                <Dropdown.Item
                                    key={field.key}
                                    onClick={() => {
                                        setSortBy(field.key)
                                        setPageIndex(1)
                                    }}
                                    active={sortBy === field.key}
                                >
                                    <span className="flex items-center justify-between w-full">
                                        <span>{field.label}</span>
                                        {sortBy === field.key && (
                                            <LiTickCircle />
                                        )}
                                    </span>
                                </Dropdown.Item>
                            ))}
                            {sortBy && (
                                <>
                                    <Dropdown.Item variant="divider" />
                                    <Dropdown.Item onClick={handleResetSort}>
                                        <span className="text-error">
                                            {t('reservations.resetSort', 'Reset Sort')}
                                        </span>
                                    </Dropdown.Item>
                                </>
                            )}
                        </Dropdown>
                    </div>
                </div>

                {viewMode === 'table' ? (
                    <DataTable
                        compact
                        verticalDivider={{
                            head: true,
                            body: true,
                            footer: true,
                        }}
                        overflowClass="rounded-xs border border-gray-300 dark:border-gray-600"
                        columns={columns}
                        data={reservations}
                        rowClassName={(reservation) =>
                            getReservationRowClassName(reservation.status)
                        }
                        loading={loading}
                        noData={!loading && reservations.length === 0}
                        pagingData={{
                            total,
                            pageIndex,
                            pageSize,
                        }}
                        onPaginationChange={(page) => setPageIndex(page)}
                        onPageSizeChange={(size) => {
                            setPageSize(size)
                            setPageIndex(1)
                        }}
                    />
                ) : loading ? (
                    <div className="space-y-4">
                        {Array.from({ length: 10 }).map((_, index) => (
                            <Card key={index}>
                                <div className="flex justify-between">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <Skeleton
                                                variant="circle"
                                                className="w-6 h-6"
                                            />
                                            <Skeleton className="w-24 h-2" />
                                        </div>
                                        <div className="flex items-center gap-2 mt-2">
                                            <Skeleton className="w-16 h-2" />
                                            <Skeleton className="w-16 h-2" />
                                        </div>
                                    </div>
                                    <div className="flex flex-col gap-2 items-end">
                                        <Skeleton className="w-20" />
                                        <Skeleton className="w-10" />
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                ) : reservations.length === 0 ? (
                    <div className="text-center py-16">
                        <h6 className="font-semibold mb-1">
                            {t('reservations.noReservationsFound', 'No reservations found')}
                        </h6>
                        <p className="text-sm text-gray-400">
                            Try widening the filters or create a new
                            reservation.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="space-y-4">
                            {reservations.map((reservation) => (
                                <Card
                                    key={reservation.id}
                                    className={classNames(
                                        expandedId !== reservation.id &&
                                            'print:hidden',
                                    )}
                                    footer={{
                                        className: 'p-0 border-dashed',
                                        content: (
                                            <ExpandableReservationDetails
                                                reservation={reservation}
                                                expand={
                                                    expandedId ===
                                                    reservation.id
                                                }
                                                onExpand={() =>
                                                    handleExpand(reservation.id)
                                                }
                                                onConfirm={handleConfirm}
                                                onActivate={setActivating}
                                                onComplete={setCompleting}
                                                onCancel={setCancelling}
                                                onNoShow={setNoShowing}
                                                onEdit={(res) => {
                                                    navigate(
                                                        `${APPS_PREFIX_PATH}/reservations/${res.id}/modifier`,
                                                    )
                                                }}
                                                onInvoice={(res) => {
                                                    navigate(
                                                        `${APPS_PREFIX_PATH}/reservations/${res.id}/facture`,
                                                    )
                                                }}
                                                onInspections={
                                                    setInspectionReservation
                                                }
                                            />
                                        ),
                                    }}
                                >
                                    <div className="flex justify-between">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <div className="print:hidden">
                                                    <Avatar
                                                        size={20}
                                                        className={classNames(
                                                            'border-0',
                                                            getReservationCardMap(t)[
                                                                reservation
                                                                    .status
                                                            ]?.bg,
                                                            'text-white',
                                                        )}
                                                        icon={
                                                            <span className="text-base">
                                                                {
                                                                    getReservationCardMap(t)[
                                                                        reservation
                                                                            .status
                                                                    ]?.icon
                                                                }
                                                            </span>
                                                        }
                                                    />
                                                </div>
                                                <h6>
                                                    #
                                                    {
                                                        reservation.reservation_number
                                                    }
                                                </h6>
                                            </div>
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-2 mt-2">
                                                <span className="font-medium">
                                                    {
                                                        getReservationCardMap(t)[
                                                            reservation.status
                                                        ]?.label
                                                    }
                                                </span>
                                                <span className="hidden sm:inline">
                                                    •
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <LiCalendar className="text-base" />
                                                    <span className="leading-none font-medium">
                                                        {formatDateTime(
                                                            reservation.pickup_datetime,
                                                        )}
                                                    </span>
                                                </span>
                                                <span className="hidden sm:inline">
                                                    •
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <LiCar className="text-base" />
                                                    <span className="leading-none font-medium">
                                                        {reservation.car
                                                            ?.registration_number ??
                                                            '—'}
                                                    </span>
                                                </span>
                                                <span className="hidden sm:inline">
                                                    •
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <LiUser className="text-base" />
                                                    <span className="leading-none font-medium">
                                                        {reservation
                                                            .primary_client
                                                            ?.full_name ?? '—'}
                                                    </span>
                                                </span>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex flex-col gap-2">
                                                <h6>
                                                    {money(
                                                        reservation.total_amount,
                                                    )}
                                                </h6>
                                                <div className="flex justify-end">
                                                    <Tag
                                                        className={classNames(
                                                            'bg-transparent capitalize',
                                                            paymentTextColor[
                                                                reservation
                                                                    .payment_status
                                                            ],
                                                        )}
                                                    >
                                                        {t(
                                                            `reservations.payment.${reservation.payment_status}`,
                                                            reservation.payment_status,
                                                        )}
                                                    </Tag>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </div>
                        <div className="py-4 flex flex-wrap items-center justify-between gap-2">
                            <Pagination
                                pageSize={pageSize}
                                currentPage={pageIndex}
                                total={total}
                                onChange={(page) => setPageIndex(page)}
                            />
                            <Select
                                size="sm"
                                className="w-[140px] shrink-0"
                                placement="top"
                                isSearchable={false}
                                value={
                                    pageSizeOption(t).find(
                                        (option) => option.value === pageSize,
                                    ) ?? null
                                }
                                options={pageSizeOption(t)}
                                onChange={(option) => {
                                    if (option?.value) {
                                        setPageSize(option.value)
                                        setPageIndex(1)
                                    }
                                }}
                            />
                        </div>
                    </>
                )}
            </div>

            <ReservationFormDialog
                open={dialogOpen}
                reservation={editing}
                onClose={() => setDialogOpen(false)}
                onSaved={fetchReservations}
            />

            <CancelDialog
                reservation={cancelling}
                onClose={() => setCancelling(null)}
                onCancelled={fetchReservations}
            />

            <NoShowDialog
                reservation={noShowing}
                onClose={() => setNoShowing(null)}
                onNoShow={fetchReservations}
            />

            <ActivateDialog
                reservation={activating}
                onClose={() => setActivating(null)}
                onActivated={fetchReservations}
            />

            <CompleteDialog
                reservation={completing}
                onClose={() => setCompleting(null)}
                onCompleted={fetchReservations}
            />

            <ReservationInspectionsDrawer
                reservation={inspectionReservation}
                isOpen={Boolean(inspectionReservation)}
                onClose={() => setInspectionReservation(null)}
            />

            <ClientFormDialog
                open={clientDialogOpen}
                client={editingClient}
                onClose={() => {
                    setClientDialogOpen(false)
                    setEditingClient(null)
                }}
                onSaved={fetchReservations}
            />
        </Container>
    )
}

export default Reservations
