import { useCallback, useEffect, useMemo, useState } from 'react'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router'
import classNames from '@/utils/classNames'
import Container from '@/components/shared/Container'
import Button from '@/components/ui/Button'
import InputGroup from '@/components/ui/InputGroup'
import Dialog from '@/components/ui/Dialog'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import FullCalendar from '@/components/shared/FullCalendar'
import Loading from '@/components/shared/Loading'
import { getColorClasses } from '@/components/shared/FullCalendar/utils'
import useDirection from '@/utils/hooks/useDirection'
import useTranslation from '@/utils/hooks/useTranslation'
import usePermissions from '@/utils/hooks/usePermissions'
import { APPS_PREFIX_PATH } from '@/constants/route.constant'
import { LiChevronLeft, LiChevronRight } from '@/icons'
import ReservationForm from './forms/ReservationForm'
import {
    apiGetReservation,
    apiGetReservationCalendar,
    apiUpdateReservation,
} from '@/services/LocationService'
import {
    apiErrorMessage,
    reservationCalendarColor,
    reservationStatusOptions,
} from './shared'
import type { Reservation, ReservationCalendarItem } from '@/@types/location'
import type { FullCalendarEvent } from '@/components/shared/FullCalendar/types'

const reservationTitle = (item: ReservationCalendarItem, unassigned: string) =>
    `${item.reservation_number} · ${item.primary_client?.full_name ?? unassigned}`

type CustomEventProps = {
    event: FullCalendarEvent
    item?: ReservationCalendarItem
}

/** A status dot plus the booking label, mirroring the HRM leaves calendar. */
const CustomEvent = ({ event, item }: CustomEventProps) => {
    const { t } = useTranslation()
    return (
        <div className="flex min-w-0 items-center gap-1.5">
            <span
                className={classNames(
                    getColorClasses(
                        item
                            ? reservationCalendarColor[item.status]
                            : reservationCalendarColor.pending,
                    ).bullet,
                    'h-2.5 w-2.5 shrink-0 rounded-full',
                )}
            />
            <span className="truncate font-medium heading-text">
                {item
                    ? reservationTitle(
                          item,
                          t('reservations.calendar.unassigned', 'Unassigned'),
                      )
                    : event.title}
            </span>
        </div>
    )
}

const ReservationCalendar = () => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const navigate = useNavigate()
    const [items, setItems] = useState<ReservationCalendarItem[]>([])
    const [loading, setLoading] = useState(true)
    const [dialogOpen, setDialogOpen] = useState(false)
    const [editing, setEditing] = useState<Reservation | null>(null)
    const [selectedDate, setSelectedDate] = useState<Date | null>(null)
    const [opening, setOpening] = useState(false)
    const [direction] = useDirection()

    const fetchItems = useCallback((silent = false) => {
        if (!silent) {
            setLoading(true)
        }
        return apiGetReservationCalendar()
            .then(setItems)
            .catch((error) =>
                toast.push(
                    <Notification type="danger" title={t('reservations.calendar.unableLoad', 'Unable to load calendar')}>
                        {apiErrorMessage(error, t('reservations.calendar.tryAgain', 'Please try again.'))}
                    </Notification>,
                ),
            )
            .finally(() => {
                if (!silent) {
                    setLoading(false)
                }
            })
    }, [t])

    useEffect(() => {
        fetchItems()
    }, [fetchItems])

    const itemById = useMemo(() => {
        const map = new Map<number, ReservationCalendarItem>()
        items.forEach((item) => map.set(item.id, item))
        return map
    }, [items])

    const events = useMemo<FullCalendarEvent[]>(
        () =>
            items.map((item) => ({
                id: item.id,
                startDate: item.pickup_datetime,
                endDate: item.expected_return_datetime,
                title: reservationTitle(
                    item,
                    t('reservations.calendar.unassigned', 'Unassigned'),
                ),
                color: reservationCalendarColor[item.status],
                description: `${item.rental_days} day(s)`,
                type: item.status,
            })),
        [items, t],
    )

    const openCreate = (date: Date) => {
        setEditing(null)
        setSelectedDate(date)
        setDialogOpen(true)
    }

    const handleCellClick = (date: Date) => {
        if (can('reservations.create')) {
            openCreate(date)
        }
    }

    const handleEventClick = (event: FullCalendarEvent) => {
        if (!can('reservations.update')) {
            navigate(`${APPS_PREFIX_PATH}/reservations/${event.id}/facture`)
            return
        }

        setOpening(true)
        apiGetReservation(Number(event.id))
            .then((reservation) => {
                setEditing(reservation)
                setSelectedDate(null)
                setDialogOpen(true)
            })
            .catch((error) =>
                toast.push(
                    <Notification type="danger" title={t('reservations.calendar.unableOpen', 'Unable to open booking')}>
                        {apiErrorMessage(error, t('reservations.calendar.tryAgain', 'Please try again.'))}
                    </Notification>,
                ),
            )
            .finally(() => setOpening(false))
    }

    const handleChange = (
        _events: FullCalendarEvent[],
        event: FullCalendarEvent,
    ) => {
        const item = items.find((entry) => entry.id === Number(event.id))
        if (!item) {
            return
        }

        const pickup = dayjs(event.startDate)
        const expectedReturn = dayjs(event.endDate)

        // Optimistic move so the event stays where it was dropped while the
        // server validates availability.
        setItems((previous) =>
            previous.map((entry) =>
                entry.id === item.id
                    ? {
                          ...entry,
                          pickup_datetime: pickup.toISOString(),
                          expected_return_datetime:
                              expectedReturn.toISOString(),
                      }
                    : entry,
            ),
        )

        apiUpdateReservation(item.id, {
            pickup_datetime: pickup.format('YYYY-MM-DD HH:mm:ss'),
            expected_return_datetime: expectedReturn.format(
                'YYYY-MM-DD HH:mm:ss',
            ),
        })
            .then(() =>
                toast.push(
                    <Notification type="success" title={t('reservations.calendar.rescheduled', 'Booking rescheduled')} />,
                ),
            )
            .catch((error) =>
                toast.push(
                    <Notification type="danger" title={t('reservations.calendar.unableReschedule', 'Unable to reschedule')}>
                        {apiErrorMessage(error, t('reservations.calendar.tryAgain', 'Please try again.'))}
                    </Notification>,
                ),
            )
            .finally(() => fetchItems(true))
    }

    const renderPreviousButton = (handlePrevious: () => void) => (
        <Button icon={<LiChevronLeft />} onClick={handlePrevious} />
    )

    const renderNextButton = (handleNext: () => void) => (
        <Button icon={<LiChevronRight />} onClick={handleNext} />
    )

    return (
        <Container className="h-full">
            <div className="flex h-full flex-col">
                <div className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h4>{t('reservations.calendar.title', 'Reservation Calendar')}</h4>
                        {/* <p className="mt-1">
                            Manage vehicle reservations on a calendar
                        </p> */}
                        <div className="mt-3 hidden flex-wrap items-center gap-x-4 gap-y-1.5 lg:flex">
                            {reservationStatusOptions.map((option) => (
                                <span
                                    key={option.value}
                                    className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400"
                                >
                                    <span
                                        className={classNames(
                                            getColorClasses(
                                                reservationCalendarColor[
                                                    option.value
                                                ],
                                            ).bullet,
                                            'h-2 w-2 rounded-full',
                                        )}
                                    />
                                    {t(`reservations.status.${option.value}`, option.label)}
                                </span>
                            ))}
                        </div>
                    </div>
                    {can('reservations.create') && (
                        <Button
                            variant="solid"
                            onClick={() => openCreate(new Date())}
                        >
                            {t(
                                'reservations.newReservation',
                                'New reservation',
                            )}
                        </Button>
                    )}
                </div>

                <div className="min-h-0 flex-1 pb-4">
                    <Loading
                        loading={loading || opening}
                        type="cover"
                        className="h-full"
                    >
                        <div className="h-full overflow-auto rounded-lg border border-gray-200 dark:border-gray-700">
                            <FullCalendar
                                events={events}
                                onCellClick={
                                    can('reservations.create')
                                        ? handleCellClick
                                        : undefined
                                }
                                onEventClick={handleEventClick}
                                onChange={
                                    can('reservations.update')
                                        ? handleChange
                                        : undefined
                                }
                                renderEvent={({ event }) => ({
                                    className:
                                        'border-gray-200 dark:border-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 bg-white dark:bg-gray-800 bg-gray-50',
                                    content: (
                                        <CustomEvent
                                            event={event}
                                            item={itemById.get(
                                                Number(event.id),
                                            )}
                                        />
                                    ),
                                })}
                                renderHeaderEnd={({
                                    setSelectedDate,
                                    handlePrevious,
                                    handleNext,
                                }) => (
                                    <InputGroup>
                                        {direction === 'ltr'
                                            ? renderPreviousButton(
                                                  handlePrevious,
                                              )
                                            : renderNextButton(handlePrevious)}
                                        <Button
                                            onClick={() =>
                                                setSelectedDate(
                                                    dayjs().toDate(),
                                                )
                                            }
                                        >
                                            {t('reservations.calendar.today', 'Today')}
                                        </Button>
                                        {direction === 'ltr'
                                            ? renderNextButton(handleNext)
                                            : renderPreviousButton(handleNext)}
                                    </InputGroup>
                                )}
                            />
                        </div>
                    </Loading>
                </div>
            </div>

            <Dialog
                isOpen={dialogOpen}
                onClose={() => setDialogOpen(false)}
                width={880}
                className="max-h-[90dvh] overflow-hidden"
            >
                <ReservationForm
                    reservation={editing}
                    initialDate={selectedDate}
                    isOpen={dialogOpen}
                    embedded
                    onCancel={() => setDialogOpen(false)}
                    onSaved={() => {
                        setDialogOpen(false)
                        fetchItems(true)
                    }}
                />
            </Dialog>
        </Container>
    )
}

export default ReservationCalendar
