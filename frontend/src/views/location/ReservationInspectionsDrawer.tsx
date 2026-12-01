import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import Drawer from '@/components/ui/Drawer'
import Skeleton from '@/components/ui/Skeleton'
import Tag from '@/components/ui/Tag'
import classNames from '@/components/ui/utils/classNames'
import { apiGetReservation } from '@/services/LocationService'
import useResponsive from '@/utils/hooks/useResponsive'
import useTranslation from '@/utils/hooks/useTranslation'
import type {
    InspectionArea,
    InspectionCondition,
    Reservation,
    ReservationInspection,
} from '@/@types/location'
import { currencyCode, formatDateTime, money, tagToneClass } from './shared'
import type { TagTone } from './shared'
import {
    inspectionAreaLabels,
    inspectionAreaLayout,
    inspectionConditionBorderTone,
    inspectionConditionLabels,
    inspectionConditionTone,
} from './inspectionShared'

type ReservationInspectionsDrawerProps = {
    reservation: Reservation | null
    isOpen: boolean
    onClose: () => void
}

const DetailRow = ({ label, value }: { label: string; value: ReactNode }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-xs uppercase tracking-wide text-gray-400 dark:text-gray-500">
            {label}
        </span>
        <span className="break-words dark:text-gray-100">{value}</span>
    </div>
)

const ConditionBadge = ({
    condition,
}: {
    condition?: InspectionCondition
}) => {
    const { t } = useTranslation()

    if (!condition) {
        return (
            <span className="text-[11px] text-gray-400">
                {t('reservations.inspections.notChecked', 'Not checked')}
            </span>
        )
    }

    return (
        <span
            className={classNames(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                inspectionConditionTone[condition],
            )}
        >
            {t(
                `reservations.inspections.condition.${condition}`,
                inspectionConditionLabels[condition],
            )}
        </span>
    )
}

const InspectionCard = ({
    inspection,
}: {
    inspection: ReservationInspection
}) => {
    const { t } = useTranslation()
    const [selectedPhotoId, setSelectedPhotoId] = useState<number | null>(
        inspection.photos[0]?.id ?? null,
    )

    const areas = inspection.areas ?? {}
    const photos = inspection.photos ?? []
    const selectedPhoto =
        photos.find((photo) => photo.id === selectedPhotoId) ?? null
    const typeLabel = t(
        `reservations.inspections.${inspection.type}`,
        inspection.type === 'pickup'
            ? 'Pickup inspection'
            : 'Return inspection',
    )
    const typeTone: TagTone =
        inspection.type === 'pickup' ? 'primary' : 'success'

    const areaLabel = (area: InspectionArea) =>
        t(`reservations.inspections.area.${area}`, inspectionAreaLabels[area])

    return (
        <section className="rounded-xl border border-gray-200 p-4 dark:border-gray-700">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="font-semibold dark:text-gray-100">
                        {typeLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        {formatDateTime(inspection.inspected_at)} ·{' '}
                        {inspection.inspector?.full_name ?? '—'}
                    </p>
                </div>
                <Tag
                    className={classNames(
                        'capitalize',
                        tagToneClass[typeTone],
                    )}
                >
                    {t(
                        `reservations.inspections.${inspection.type}Short`,
                        inspection.type === 'pickup' ? 'Pickup' : 'Return',
                    )}
                </Tag>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <DetailRow
                    label={t('reservations.inspections.mileage', 'Mileage')}
                    value={
                        inspection.mileage !== null
                            ? inspection.mileage.toLocaleString('fr-MA')
                            : '—'
                    }
                />
                <DetailRow
                    label={t('reservations.inspections.fuel', 'Fuel level')}
                    value={
                        inspection.fuel_level !== null
                            ? `${inspection.fuel_level}%`
                            : '—'
                    }
                />
            </div>

            {inspection.condition_notes && (
                <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
                    <p className="text-xs uppercase tracking-wide text-gray-400 dark:text-gray-500">
                        {t('reservations.inspections.notes', 'Overall notes')}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap dark:text-gray-100">
                        {inspection.condition_notes}
                    </p>
                </div>
            )}

            <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {t(
                        'reservations.inspections.areaTitle',
                        'Condition by area',
                    )}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {inspectionAreaLayout.map(({ area, className }) => {
                        const areaState = areas[area]
                        const areaPhotoCount = photos.filter(
                            (photo) => photo.area === area,
                        ).length

                        return (
                            <div
                                key={area}
                                className={classNames(
                                    'rounded-lg border p-2.5',
                                    areaState
                                        ? inspectionConditionBorderTone[
                                              areaState.condition
                                          ]
                                        : 'border-gray-200 dark:border-gray-700',
                                    className,
                                )}
                            >
                                <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                                    {areaLabel(area)}
                                </p>
                                <div className="mt-1">
                                    <ConditionBadge
                                        condition={areaState?.condition}
                                    />
                                </div>
                                {areaState?.notes && (
                                    <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                                        {areaState.notes}
                                    </p>
                                )}
                                {areaPhotoCount > 0 && (
                                    <p className="mt-1 text-[11px] text-gray-400">
                                        {areaPhotoCount} photo
                                        {areaPhotoCount === 1 ? '' : 's'}
                                    </p>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>

            {photos.length > 0 && (
                <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                        {t('reservations.inspections.photoTitle', 'Photos')}
                    </p>
                    {selectedPhoto && (
                        <div className="mt-2 overflow-hidden rounded-lg border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800">
                            <img
                                src={selectedPhoto.image}
                                alt={areaLabel(selectedPhoto.area)}
                                className="mx-auto max-h-72 w-full object-contain"
                            />
                            {selectedPhoto.notes && (
                                <p className="border-t border-gray-200 p-2 text-xs text-gray-600 dark:border-gray-700 dark:text-gray-300">
                                    {selectedPhoto.notes}
                                </p>
                            )}
                        </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                        {photos.map((photo) => (
                            <button
                                key={photo.id}
                                type="button"
                                onClick={() => setSelectedPhotoId(photo.id)}
                                title={areaLabel(photo.area)}
                                aria-label={areaLabel(photo.area)}
                                className={classNames(
                                    'relative h-20 w-20 overflow-hidden rounded-lg border',
                                    selectedPhotoId === photo.id
                                        ? 'border-primary ring-2 ring-primary-500/30'
                                        : 'border-gray-200 dark:border-gray-700',
                                )}
                            >
                                <img
                                    src={photo.image}
                                    alt={areaLabel(photo.area)}
                                    className="h-full w-full object-cover"
                                />
                                <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 py-0.5 text-[10px] text-white">
                                    {areaLabel(photo.area)}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </section>
    )
}

const ReservationSummary = ({
    reservation,
}: {
    reservation: Reservation
}) => {
    const { t } = useTranslation()
    const currency = currencyCode()
    const isCompleted = reservation.status === 'completed'
    const hasAccident = isCompleted && Boolean(reservation.accident_reported)
    const yes = t('activity.yes', 'Yes')
    const no = t('activity.no', 'No')

    let returnState: string
    if (isCompleted) {
        returnState = hasAccident
            ? t(
                  'reservations.inspections.returnedWithAccident',
                  'Returned after accident',
              )
            : t(
                  'reservations.inspections.returnedGood',
                  'Returned in good condition',
              )
    } else if (reservation.status === 'active') {
        returnState = t('reservations.inspections.onRent', 'Still on rent')
    } else if (reservation.status === 'cancelled' || reservation.status === 'no_show') {
        returnState = t(`reservations.status.${reservation.status}`, reservation.status)
    } else {
        returnState = t('reservations.inspections.notReturned', 'Not returned yet')
    }

    const returned = Number(reservation.caution_returned_amount ?? 0)
    const deducted = Number(reservation.caution_deducted_amount ?? 0)
    const applied = Number(reservation.franchise_applied_amount ?? 0)

    return (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
            <div className="grid grid-cols-2 gap-3">
                <DetailRow
                    label={`${t('reservations.deposit', 'Caution')} (${currency})`}
                    value={money(reservation.deposit_amount)}
                />
                <DetailRow
                    label={`${t('reservations.franchise', 'Franchise')} (${currency})`}
                    value={money(reservation.franchise_amount)}
                />
            </div>

            {((reservation.max_mileage ?? 0) > 0 ||
                (reservation.price_per_additional_km ?? 0) > 0) && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                    {(reservation.max_mileage ?? 0) > 0 && (
                        <DetailRow
                            label={t(
                                'reservations.form.maxMileage',
                                'Maximum mileage (km)',
                            )}
                            value={`${reservation.max_mileage} km`}
                        />
                    )}
                    {(reservation.price_per_additional_km ?? 0) > 0 && (
                        <DetailRow
                            label={`${t(
                                'reservations.form.pricePerAdditionalKm',
                                'Price per additional kilometer',
                            )} (${currency}/km)`}
                            value={money(reservation.price_per_additional_km)}
                        />
                    )}
                    {(reservation.excess_mileage ?? 0) > 0 && (
                        <DetailRow
                            label={t(
                                'reservations.inspections.exceededMileage',
                                'Exceeded mileage (km)',
                            )}
                            value={`${reservation.excess_mileage} km`}
                        />
                    )}
                    {(reservation.excess_mileage_charge ?? 0) > 0 && (
                        <DetailRow
                            label={t(
                                'reservations.inspections.excessMileageCharge',
                                'Extra mileage charge',
                            )}
                            value={money(reservation.excess_mileage_charge)}
                        />
                    )}
                </div>
            )}

            <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-600">
                <DetailRow
                    label={t('reservations.inspections.returnState', 'Return state')}
                    value={returnState}
                />

                {isCompleted && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <DetailRow
                            label={t(
                                'reservations.dialogs.cautionReturned',
                                'Caution returned',
                            )}
                            value={money(returned)}
                        />
                        <DetailRow
                            label={t(
                                'reservations.dialogs.cautionExists',
                                'Caution exists',
                            )}
                            value={reservation.caution_exists ? yes : no}
                        />
                        {deducted > 0 && (
                            <DetailRow
                                label={t(
                                    'reservations.dialogs.cautionDeducted',
                                    'Amount deducted from caution',
                                )}
                                value={money(deducted)}
                            />
                        )}
                        <DetailRow
                            label={t(
                                'reservations.dialogs.franchiseExists',
                                'Insurance excess exists',
                            )}
                            value={reservation.franchise_exists ? yes : no}
                        />
                        {applied > 0 && (
                            <DetailRow
                                label={t(
                                    'reservations.dialogs.franchiseApplied',
                                    'Franchise amount applied',
                                )}
                                value={money(applied)}
                            />
                        )}
                    </div>
                )}

                {reservation.return_settlement_notes && (
                    <div className="mt-3">
                        <DetailRow
                            label={t(
                                'reservations.inspections.settlementNotes',
                                'Settlement reason',
                            )}
                            value={
                                <span className="whitespace-pre-wrap">
                                    {reservation.return_settlement_notes}
                                </span>
                            }
                        />
                    </div>
                )}

                {reservation.reported_issues && (
                    <div className="mt-3">
                        <DetailRow
                            label={t(
                                'reservations.dialogs.reportedIssues',
                                'Reported issues',
                            )}
                            value={
                                <span className="whitespace-pre-wrap">
                                    {reservation.reported_issues}
                                </span>
                            }
                        />
                    </div>
                )}

                {reservation.remarks && (
                    <div className="mt-3">
                        <DetailRow
                            label={t('reservations.form.remarks', 'Remarks')}
                            value={
                                <span className="whitespace-pre-wrap">
                                    {reservation.remarks}
                                </span>
                            }
                        />
                    </div>
                )}
            </div>
        </div>
    )
}

/**
 * Older reservations were completed before mileage counted as inspection
 * data, so the sheet falls back to the handover/return readings already on
 * the reservation rather than claiming nothing was recorded.
 */
const fallbackInspections = (
    reservation: Reservation | null,
): ReservationInspection[] => {
    if (!reservation) {
        return []
    }

    const inspections: ReservationInspection[] = []
    const hasPickupData =
        ['active', 'completed'].includes(reservation.status) &&
        (reservation.pickup_mileage !== null ||
            reservation.pickup_fuel_level !== null)
    const hasReturnData =
        reservation.status === 'completed' &&
        (reservation.return_mileage !== null ||
            reservation.return_fuel_level !== null)

    if (hasPickupData) {
        inspections.push({
            id: -1,
            type: 'pickup',
            mileage: reservation.pickup_mileage,
            fuel_level: reservation.pickup_fuel_level,
            condition_notes: null,
            areas: {},
            photos: [],
            inspector: null,
            inspected_at: reservation.pickup_datetime,
        })
    }

    if (hasReturnData) {
        inspections.push({
            id: -2,
            type: 'return',
            mileage: reservation.return_mileage,
            fuel_level: reservation.return_fuel_level,
            condition_notes: null,
            areas: {},
            photos: [],
            inspector: null,
            inspected_at: reservation.actual_return_datetime,
        })
    }

    return inspections
}

/**
 * Read-only inspection sheet for a reservation. The list endpoint omits
 * inspections, so the full reservation is fetched whenever the sheet opens.
 */
const ReservationInspectionsDrawer = ({
    reservation,
    isOpen,
    onClose,
}: ReservationInspectionsDrawerProps) => {
    const { t } = useTranslation()
    const { smaller } = useResponsive()
    const reservationId = reservation?.id
    const [inspections, setInspections] = useState<ReservationInspection[]>([])
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        if (!isOpen || !reservationId) {
            return
        }

        let ignore = false

        setInspections([])
        setLoading(true)

        apiGetReservation(reservationId)
            .then((response) => {
                if (!ignore) {
                    setInspections(response.inspections ?? [])
                }
            })
            .catch(() => {
                if (!ignore) {
                    setInspections([])
                }
            })
            .finally(() => {
                if (!ignore) {
                    setLoading(false)
                }
            })

        return () => {
            ignore = true
        }
    }, [isOpen, reservationId])

    const visibleInspections =
        inspections.length > 0 ? inspections : fallbackInspections(reservation)

    return (
        <Drawer
            isOpen={isOpen}
            onClose={onClose}
            title={t('reservations.inspections.title', 'Inspection sheet')}
            width={smaller.sm ? 340 : 560}
        >
            <div className="space-y-4">
                {reservation && (
                    <>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            {reservation.reservation_number} ·{' '}
                            {reservation.car?.registration_number ?? '—'}
                        </p>
                        <ReservationSummary reservation={reservation} />
                    </>
                )}

                {loading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 2 }).map((_, index) => (
                            <div
                                key={index}
                                className="rounded-xl border border-gray-200 p-4 dark:border-gray-700"
                            >
                                <Skeleton height={16} width={160} />
                                <div className="mt-3 grid grid-cols-2 gap-3">
                                    <Skeleton height={32} />
                                    <Skeleton height={32} />
                                </div>
                                <div className="mt-4 grid grid-cols-3 gap-2">
                                    {Array.from({ length: 6 }).map(
                                        (_, areaIndex) => (
                                            <Skeleton
                                                key={areaIndex}
                                                height={48}
                                            />
                                        ),
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : visibleInspections.length > 0 ? (
                    <div className="space-y-4">
                        {visibleInspections.map((inspection) => (
                            <InspectionCard
                                key={inspection.id}
                                inspection={inspection}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center gap-1 p-8 text-center">
                        <p className="text-sm font-medium dark:text-gray-100">
                            {t(
                                'reservations.inspections.empty',
                                'No inspection recorded',
                            )}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">
                            {t(
                                'reservations.inspections.emptyHint',
                                'Inspections are optional and captured when the reservation is activated or completed.',
                            )}
                        </p>
                    </div>
                )}
            </div>
        </Drawer>
    )
}

export default ReservationInspectionsDrawer
