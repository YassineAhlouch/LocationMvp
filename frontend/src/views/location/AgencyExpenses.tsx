import { useCallback, useEffect, useMemo, useState } from 'react'
import Button from '@/components/ui/Button'
import Tag from '@/components/ui/Tag'
import Select from '@/components/ui/Select'
import DebouceInput from '@/components/shared/DebouceInput'
import DataTable from '@/components/shared/DataTable'
import Container from '@/components/shared/Container'
import OverflowTabs from '@/components/shared/OverflowTabs'
import { apiGetAgencyExpenses } from '@/services/LocationService'
import type { AgencyExpense } from '@/@types/location'
import type { ColumnDef } from '@tanstack/react-table'
import {
    LuCalendarClock,
    LuCircleCheck,
    LuClock,
    LuRepeat2,
    LuSearch,
    LuTriangleAlert,
    LuWallet,
} from 'react-icons/lu'
import {
    agencyExpenseRecurrenceOptions,
    agencyExpenseTypeOptions,
    expenseStatusTone,
    formatDate,
    money,
    tagToneClass,
} from './shared'
import type { Translator } from './shared'
import AgencyExpenseFormDialog from './AgencyExpenseFormDialog'
import { LiEdit } from '@/icons'
import useTranslation from '@/utils/hooks/useTranslation'
import usePermissions from '@/utils/hooks/usePermissions'

const statusTabList = (t: Translator) => [
    {
        label: (
            <span className="flex items-center gap-2">
                <LuWallet className="text-lg" />
                <span>{t('agencyExpenses.tabs.all', 'All expenses')}</span>
            </span>
        ),
        value: '',
    },
    {
        label: (
            <span className="flex items-center gap-2">
                <LuClock className="text-lg" />
                <span>{t('expenses.status.pending', 'Pending')}</span>
            </span>
        ),
        value: 'pending',
    },
    {
        label: (
            <span className="flex items-center gap-2">
                <LuCircleCheck className="text-lg" />
                <span>{t('expenses.status.paid', 'Paid')}</span>
            </span>
        ),
        value: 'paid',
    },
    {
        label: (
            <span className="flex items-center gap-2">
                <LuTriangleAlert className="text-lg" />
                <span>{t('expenses.status.overdue', 'Overdue')}</span>
            </span>
        ),
        value: 'overdue',
    },
]

const AgencyExpenses = () => {
    const { t } = useTranslation()
    const { can } = usePermissions()
    const [expenses, setExpenses] = useState<AgencyExpense[]>([])
    const [loading, setLoading] = useState(true)
    const [total, setTotal] = useState(0)
    const [pageIndex, setPageIndex] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [q, setQ] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [typeFilter, setTypeFilter] = useState('')
    const [recurrenceFilter, setRecurrenceFilter] = useState('')

    const [dialogOpen, setDialogOpen] = useState(false)
    const [editing, setEditing] = useState<AgencyExpense | null>(null)

    const fetchExpenses = useCallback(() => {
        setLoading(true)
        const params: Record<string, unknown> = {
            page: pageIndex,
            per_page: pageSize,
        }
        if (q.trim()) {
            params.q = q.trim()
        }
        if (statusFilter) {
            params.status = statusFilter
        }
        if (typeFilter) {
            params.type = typeFilter
        }
        if (recurrenceFilter) {
            params.recurrence = recurrenceFilter
        }
        apiGetAgencyExpenses(params)
            .then((res) => {
                setExpenses(res.data)
                setTotal(res.meta.total)
            })
            .catch(() => {
                setExpenses([])
                setTotal(0)
            })
            .finally(() => setLoading(false))
    }, [pageIndex, pageSize, q, statusFilter, typeFilter, recurrenceFilter])

    useEffect(() => {
        fetchExpenses()
    }, [fetchExpenses])

    const tabs = useMemo(() => statusTabList(t), [t])

    const typeFilterOptions = useMemo(
        () => [
            { value: '', label: t('agencyExpenses.allTypes', 'All types') },
            ...agencyExpenseTypeOptions.map((option) => ({
                ...option,
                label: t(`agencyExpenses.type.${option.value}`, option.label),
            })),
        ],
        [t],
    )

    const recurrenceFilterOptions = useMemo(
        () => [
            {
                value: '',
                label: t('agencyExpenses.allRecurrences', 'All recurrences'),
            },
            ...agencyExpenseRecurrenceOptions.map((option) => ({
                ...option,
                label: t(
                    `agencyExpenses.recurrence.${option.value}`,
                    option.label,
                ),
            })),
        ],
        [t],
    )

    const columns = useMemo<ColumnDef<AgencyExpense>[]>(
        () => [
            {
                header: t('agencyExpenses.columns.expense', 'Expense'),
                accessorKey: 'title',
                cell: (props) => {
                    const expense = props.row.original
                    return (
                        <div className="flex flex-col">
                            <span className="font-semibold capitalize text-gray-900 dark:text-gray-100">
                                {expense.title}
                            </span>
                            <span className="text-xs text-gray-400">
                                {expense.description ?? '—'}
                            </span>
                        </div>
                    )
                },
            },
            {
                header: t('agencyExpenses.columns.type', 'Type'),
                accessorKey: 'type',
                cell: (props) => (
                    <Tag className="bg-white font-medium shadow dark:bg-gray-800">
                        <span className="capitalize">
                            {t(
                                `agencyExpenses.type.${props.row.original.type}`,
                                props.row.original.type,
                            )}
                        </span>
                    </Tag>
                ),
            },
            {
                header: t('agencyExpenses.columns.recurrence', 'Recurrence'),
                accessorKey: 'recurrence',
                cell: (props) => (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {props.row.original.recurrence !== 'none' ? (
                            <LuRepeat2 className="text-base" />
                        ) : null}
                        {t(
                            `agencyExpenses.recurrence.${props.row.original.recurrence}`,
                            props.row.original.recurrence,
                        )}
                    </span>
                ),
            },
            {
                header: t('agencyExpenses.columns.vendor', 'Vendor'),
                accessorKey: 'vendor',
                cell: (props) => (
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                        {props.row.original.vendor ?? '—'}
                    </span>
                ),
            },
            {
                header: t('agencyExpenses.columns.due', 'Due'),
                accessorKey: 'due_date',
                cell: (props) => (
                    <span className="whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {formatDate(props.row.original.due_date)}
                    </span>
                ),
            },
            {
                header: t('agencyExpenses.columns.nextDue', 'Next due'),
                accessorKey: 'next_due_date',
                cell: (props) => (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        <LuCalendarClock className="text-base" />
                        {formatDate(props.row.original.next_due_date)}
                    </span>
                ),
            },
            {
                header: t('agencyExpenses.columns.amount', 'Amount'),
                accessorKey: 'amount',
                cell: (props) => (
                    <span className="font-semibold dark:text-gray-100">
                        {money(props.row.original.amount)}
                    </span>
                ),
            },
            {
                header: t('agencyExpenses.columns.status', 'Status'),
                accessorKey: 'status',
                cell: (props) => {
                    const expense = props.row.original
                    const status = expense.is_overdue
                        ? 'overdue'
                        : expense.status
                    return (
                        <Tag
                            className={`capitalize ${tagToneClass[expenseStatusTone[status]]}`}
                        >
                            {t(`expenses.status.${status}`, status)}
                        </Tag>
                    )
                },
            },
            {
                header: '',
                id: 'actions',
                cell: (props) =>
                    can('expenses.update') ? (
                        <div className="flex items-center justify-center gap-1">
                            <Button
                                size="sm"
                                variant="link"
                                className="px-2 hover:text-gray-900 dark:hover:text-gray-100"
                                role="button"
                                title={t('agencyExpenses.actions.edit', 'Edit')}
                                onClick={() => {
                                    setEditing(props.row.original)
                                    setDialogOpen(true)
                                }}
                            >
                                <LiEdit className="text-base" />
                            </Button>
                        </div>
                    ) : null,
            },
        ],
        [can, t],
    )

    return (
        <div>
            <Container className="">
                <div className="space-y-4">
                    <div>
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h4>
                                    {t('agencyExpenses.title', 'Agency expenses')}
                                </h4>
                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                    {t('agencyExpenses.count', '{{n}} expenses', {
                                        n: total,
                                    })}
                                </p>
                            </div>
                            {can('expenses.create') && (
                                <Button
                                    variant="solid"
                                    onClick={() => {
                                        setEditing(null)
                                        setDialogOpen(true)
                                    }}
                                >
                                    {t(
                                        'agencyExpenses.addExpense',
                                        'Add agency expense',
                                    )}
                                </Button>
                            )}
                        </div>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            {t(
                                'agencyExpenses.subtitle',
                                'Rent, internet, phones, subscriptions and other overheads — separate from vehicle costs.',
                            )}
                        </p>
                    </div>

                    <OverflowTabs
                        tabList={tabs}
                        value={statusFilter}
                        onChange={(value) => {
                            setStatusFilter(value)
                            setPageIndex(1)
                        }}
                        tabListClass="dark:border-gray-800"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <DebouceInput
                                placeholder={t(
                                    'agencyExpenses.search',
                                    'Search agency expenses…',
                                )}
                                prefix={<LuSearch className="text-lg" />}
                                onChange={(e) => {
                                    setQ(e.target.value)
                                    setPageIndex(1)
                                }}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <div className="w-48">
                                <Select
                                    options={typeFilterOptions}
                                    value={
                                        typeFilterOptions.find(
                                            (option) => option.value === typeFilter,
                                        ) ?? null
                                    }
                                    onChange={(option) => {
                                        setTypeFilter(option?.value ?? '')
                                        setPageIndex(1)
                                    }}
                                />
                            </div>
                            <div className="w-40">
                                <Select
                                    options={recurrenceFilterOptions}
                                    value={
                                        recurrenceFilterOptions.find(
                                            (option) =>
                                                option.value === recurrenceFilter,
                                        ) ?? null
                                    }
                                    onChange={(option) => {
                                        setRecurrenceFilter(option?.value ?? '')
                                        setPageIndex(1)
                                    }}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="mb-4">
                        <DataTable<AgencyExpense>
                            compact
                            verticalDivider={{
                                head: true,
                                body: true,
                            }}
                            className="border-t border-b border-gray-200 dark:border-gray-700"
                            columns={columns}
                            data={expenses}
                            noData={!loading && expenses.length === 0}
                            loading={loading}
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
                    </div>
                </div>
            </Container>

            <AgencyExpenseFormDialog
                open={dialogOpen}
                expense={editing}
                onClose={() => setDialogOpen(false)}
                onSaved={fetchExpenses}
            />
        </div>
    )
}

export default AgencyExpenses
