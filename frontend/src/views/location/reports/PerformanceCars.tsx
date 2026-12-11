import { useCallback, useEffect, useMemo, useState } from 'react'
import Container from '@/components/shared/Container'
import Card from '@/components/ui/Card'
import Table from '@/components/ui/Table'
import Button from '@/components/ui/Button'
import Skeleton from '@/components/ui/Skeleton'
import Pagination from '@/components/ui/Pagination'
import IconFrame from '@/components/shared/IconFrame'
import { BarChart } from '@/components/shared/Chart'
import { colors } from '@/constants/colors.constant'
import classNames from '@/utils/classNames'
import { apiGetCarReports } from '@/services/LocationService'
import {
    LiBarChartUp,
    LiCar,
    LiEye,
    LiReceipt,
    LiWalletMoney,
} from '@/icons'
import { money } from '../shared'
import useTranslation from '@/utils/hooks/useTranslation'
import { ReportEmpty, ReportHeader, ReportMetrics } from './shared'
import { rangeToQuery } from './shared'
import ReservationHistoryDrawer from './ReservationHistoryDrawer'
import type { ReportMetric } from './shared'
import type { CarReport } from '@/@types/location'
import { useDefaultPeriodRange } from '../useDefaultPeriodRange'

const { Tr, Th, Td, THead, TBody } = Table

const CARS_PAGE_SIZE = 10

const compactMAD = (value: number) => {
    if (Math.abs(value) >= 1e6) {
        return `${(value / 1e6).toFixed(1)}M`
    }
    if (Math.abs(value) >= 1e3) {
        return `${(value / 1e3).toFixed(0)}k`
    }
    return `${Math.round(value)}`
}

const PerformanceCars = () => {
    const { t } = useTranslation()
    const [range, setRange] = useDefaultPeriodRange()
    const [cars, setCars] = useState<CarReport[]>([])
    const [loading, setLoading] = useState(true)
    const [historyCar, setHistoryCar] = useState<CarReport | null>(null)
    const [pageIndex, setPageIndex] = useState(1)

    const period = useMemo(() => rangeToQuery(range), [range])

    const fetchReports = useCallback(() => {
        setLoading(true)
        apiGetCarReports({ from: period.from, to: period.to })
            .then(setCars)
            .catch(() => setCars([]))
            .finally(() => setLoading(false))
    }, [period.from, period.to])

    useEffect(() => {
        fetchReports()
    }, [fetchReports])

    useEffect(() => {
        setPageIndex(1)
    }, [cars])

    const pageCount = Math.max(1, Math.ceil(cars.length / CARS_PAGE_SIZE))
    const currentPage = Math.min(pageIndex, pageCount)
    const visibleCars = cars.slice(
        (currentPage - 1) * CARS_PAGE_SIZE,
        currentPage * CARS_PAGE_SIZE,
    )

    const totals = useMemo(
        () =>
            cars.reduce(
                (acc, car) => ({
                    revenue: acc.revenue + car.revenue,
                    expenses: acc.expenses + car.expenses,
                    margin: acc.margin + car.margin,
                    booked_days: acc.booked_days + car.booked_days,
                }),
                { revenue: 0, expenses: 0, margin: 0, booked_days: 0 },
            ),
        [cars],
    )

    const metrics: ReportMetric[] = [
        {
            key: 'revenue',
            title: t('reports.cars.metricRevenue', 'Revenue'),
            value: totals.revenue,
            icon: <LiWalletMoney />,
            color: colors.emerald,
        },
        {
            key: 'expenses',
            title: t('reports.cars.metricExpenses', 'Expenses'),
            value: totals.expenses,
            icon: <LiReceipt />,
            color: colors.rose,
        },
        {
            key: 'margin',
            title: t('reports.cars.metricMargin', 'Margin'),
            value: totals.margin,
            icon: <LiBarChartUp />,
            color: colors.blue,
        },
        {
            key: 'booked',
            title: t('reports.cars.metricBookedDays', 'Booked days'),
            value: totals.booked_days,
            icon: <LiCar />,
            color: colors.orange,
            formatter: (value) => value.toLocaleString(),
        },
    ]

    const chartData = useMemo(
        () =>
            [...cars]
                .slice(0, 8)
                .map((car) => ({
                    label: car.registration_number,
                    value: car.margin,
                })),
        [cars],
    )

    return (
        <Container>
            <ReportHeader
                title={t('reports.cars.title', 'Vehicle performance')}
                description={t(
                    'reports.cars.description',
                    'Revenue, expenses and margin for every car on hire',
                )}
                range={range}
                onRangeChange={setRange}
            />

            <ReportMetrics items={metrics} loading={loading} />

            <div className="mb-6">
                <Card>
                    <div className="mb-4">
                        <h5>
                            {t(
                                'reports.cars.topVehicles',
                                'Top vehicles by margin',
                            )}
                        </h5>
                    </div>
                    {loading ? (
                        <Skeleton height={280} />
                    ) : chartData.length > 0 ? (
                        <BarChart
                            data={chartData}
                            height={280}
                            barConfig={[
                                {
                                    dataKey: 'value',
                                    fill: colors.emerald.chart,
                                    barSize: 26,
                                    radius: [2, 2, 0, 0] as [
                                        number,
                                        number,
                                        number,
                                        number,
                                    ],
                                },
                            ]}
                            xAxisConfig={{ dataKey: 'label' }}
                            yAxisConfig={{
                                tickFormatter: (value: number) =>
                                    compactMAD(value),
                                width: 48,
                            }}
                            tooltipContentConfig={{
                                valueFormatter: (value: number) => money(value),
                                nameFormatter: () =>
                                    t('reports.cars.metricMargin', 'Margin'),
                            }}
                        />
                    ) : (
                        <ReportEmpty
                            message={t(
                                'reports.cars.noData',
                                'No vehicle data available',
                            )}
                        />
                    )}
                </Card>
            </div>

            <Card bodyClass="p-0">
                <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
                    <h5>{t('reports.cars.title', 'Vehicle performance')}</h5>
                </div>
                {loading ? (
                    <Table hoverable={false} className="whitespace-nowrap" compact>
                        <THead>
                            <Tr>
                                <Th>{t('reports.cars.columns.vehicle', 'Vehicle')}</Th>
                                <Th>{t('reports.cars.columns.revenue', 'Revenue')}</Th>
                                <Th>{t('reports.cars.columns.expenses', 'Expenses')}</Th>
                                <Th>{t('reports.cars.columns.margin', 'Margin')}</Th>
                                <Th>{t('reports.cars.columns.bookedDays', 'Booked days')}</Th>
                                <Th className="text-right">
                                    {t('reports.history.details', 'Details')}
                                </Th>
                            </Tr>
                        </THead>
                        <TBody>
                            {Array.from({ length: 5 }).map((_, index) => (
                                <Tr key={index}>
                                    {Array.from({ length: 6 }).map(
                                        (__, cellIndex) => (
                                            <Td key={cellIndex}>
                                                <Skeleton
                                                    height={14}
                                                    width={90}
                                                />
                                            </Td>
                                        ),
                                    )}
                                </Tr>
                            ))}
                        </TBody>
                    </Table>
                ) : cars.length > 0 ? (
                    <Table className="whitespace-nowrap" compact>
                        <THead>
                            <Tr>
                                <Th>{t('reports.cars.columns.vehicle', 'Vehicle')}</Th>
                                <Th>{t('reports.cars.columns.revenue', 'Revenue')}</Th>
                                <Th>{t('reports.cars.columns.expenses', 'Expenses')}</Th>
                                <Th>{t('reports.cars.columns.margin', 'Margin')}</Th>
                                <Th>{t('reports.cars.columns.bookedDays', 'Booked days')}</Th>
                                <Th className="text-right">
                                    {t('reports.history.details', 'Details')}
                                </Th>
                            </Tr>
                        </THead>
                        <TBody>
                            {visibleCars.map((car) => (
                                <Tr key={car.car_id}>
                                    <Td>
                                        <div className="flex items-center gap-2">
                                            <IconFrame size={32}>
                                                <span className="heading-text text-lg">
                                                    <LiCar />
                                                </span>
                                            </IconFrame>
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium heading-text">
                                                    {
                                                        car.registration_number
                                                    }
                                                </span>
                                                {car.brand && (
                                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                                        {car.brand}
                                                        {car.model
                                                            ? ` · ${car.model}`
                                                            : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </Td>
                                    <Td className="heading-text">
                                        {money(car.revenue)}
                                    </Td>
                                    <Td className="heading-text">
                                        {money(car.expenses)}
                                    </Td>
                                    <Td>
                                        <span
                                            className={classNames(
                                                'heading-text font-medium',
                                                car.margin >= 0
                                                    ? 'text-success'
                                                    : 'text-error',
                                            )}
                                        >
                                            {money(car.margin)}
                                        </span>
                                    </Td>
                                    <Td className="heading-text">
                                        {car.booked_days}
                                    </Td>
                                    <Td className="text-right">
                                        <Button
                                            size="sm"
                                            variant="link"
                                            className="inline-flex items-center gap-1 px-2"
                                            title={t(
                                                'reports.history.details',
                                                'Details',
                                            )}
                                            onClick={() =>
                                                setHistoryCar(car)
                                            }
                                        >
                                            <LiEye className="text-base" />
                                            {t(
                                                'reports.history.details',
                                                'Details',
                                            )}
                                        </Button>
                                    </Td>
                                </Tr>
                            ))}
                        </TBody>
                    </Table>
                ) : (
                    <ReportEmpty
                        message={t(
                            'reports.cars.noData',
                            'No vehicle data available',
                        )}
                    />
                )}
                {!loading && cars.length > 0 && pageCount > 1 && (
                    <div className="flex items-center justify-end border-t border-gray-200 p-3 dark:border-gray-700">
                        <Pagination
                            pageSize={CARS_PAGE_SIZE}
                            currentPage={currentPage}
                            total={cars.length}
                            onChange={setPageIndex}
                        />
                    </div>
                )}
            </Card>

            <ReservationHistoryDrawer
                isOpen={Boolean(historyCar)}
                onClose={() => setHistoryCar(null)}
                carId={historyCar?.car_id}
                title={
                    historyCar?.registration_number ??
                    t('reports.history.title', 'Reservation history')
                }
                subtitle={t(
                    'reports.history.carSubtitle',
                    'All reservations for this vehicle',
                )}
            />
        </Container>
    )
}

export default PerformanceCars
