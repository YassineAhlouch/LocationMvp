import { useEffect, useMemo, useState } from 'react'
import Dialog from '@/components/ui/Dialog'
import Select from '@/components/ui/Select'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { Form, FormItem } from '@/components/ui/Form'
import { Notification } from '@/components/ui/Notification'
import { toast } from '@/components/ui/toast'
import { useForm, Controller } from 'react-hook-form'
import type { Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
    apiCreateAgencyExpense,
    apiUpdateAgencyExpense,
} from '@/services/LocationService'
import type {
    AgencyExpense,
    AgencyExpensePayload,
    AgencyExpenseRecurrence,
    AgencyExpenseType,
} from '@/@types/location'
import {
    agencyExpenseRecurrenceOptions,
    agencyExpenseTypeOptions,
    currencyCode,
    expenseStatusOptions,
} from './shared'
import type { Translator } from './shared'
import useTranslation from '@/utils/hooks/useTranslation'

type AgencyExpenseFormValues = {
    type?: AgencyExpenseType
    recurrence?: AgencyExpenseRecurrence
    title: string
    description?: string
    amount: string
    vendor?: string
    start_date?: string
    due_date?: string
    next_due_date?: string
    paid_date?: string
    status?: 'pending' | 'paid'
}

const agencyExpenseSchema = (t: Translator) =>
    z
        .object({
            type: z
                .string()
                .min(1, t('agencyExpenses.validation.typeRequired', 'Type is required')),
            recurrence: z.string().optional(),
            title: z
                .string()
                .min(1, t('agencyExpenses.validation.titleRequired', 'Title is required')),
            amount: z
                .string()
                .min(
                    1,
                    t('agencyExpenses.validation.amountRequired', 'Amount is required'),
                ),
            description: z.string().optional(),
            vendor: z.string().optional(),
            start_date: z.string().optional(),
            due_date: z.string().optional(),
            next_due_date: z.string().optional(),
            paid_date: z.string().optional(),
            status: z.string().optional(),
        })
        .refine(
            (values) =>
                !values.recurrence ||
                values.recurrence === 'none' ||
                Boolean(values.next_due_date),
            {
                path: ['next_due_date'],
                message: t(
                    'agencyExpenses.validation.nextDueRequired',
                    'Next due date is required for recurring expenses',
                ),
            },
        )

const defaultFormValues = (
    expense?: AgencyExpense | null,
): AgencyExpenseFormValues => ({
    type: expense?.type,
    recurrence: expense?.recurrence ?? 'none',
    title: expense?.title ?? '',
    description: expense?.description ?? '',
    amount: expense?.amount ? String(expense.amount) : '',
    vendor: expense?.vendor ?? '',
    start_date: expense?.start_date?.slice(0, 10) ?? '',
    due_date: expense?.due_date?.slice(0, 10) ?? '',
    next_due_date: expense?.next_due_date?.slice(0, 10) ?? '',
    paid_date: expense?.paid_date?.slice(0, 10) ?? '',
    status: expense?.status === 'paid' ? 'paid' : 'pending',
})

const buildPayload = (values: AgencyExpenseFormValues): AgencyExpensePayload => {
    const recurrence = values.recurrence ?? 'none'

    return {
        type: values.type as AgencyExpenseType,
        recurrence,
        title: values.title.trim(),
        description: values.description?.trim() || null,
        amount: Number(values.amount),
        vendor: values.vendor?.trim() || null,
        start_date: values.start_date || null,
        due_date: values.due_date || null,
        // No auto-generation: this is only a reminder for the next bill.
        next_due_date: recurrence !== 'none' ? values.next_due_date || null : null,
        paid_date: values.paid_date || null,
        status: values.status ?? 'pending',
    }
}

type AgencyExpenseFormDialogProps = {
    open: boolean
    expense: AgencyExpense | null
    onClose: () => void
    onSaved: () => void
}

const AgencyExpenseFormDialog = ({
    open,
    expense,
    onClose,
    onSaved,
}: AgencyExpenseFormDialogProps) => {
    const { t } = useTranslation()
    const [submitting, setSubmitting] = useState(false)

    const schema = useMemo(() => agencyExpenseSchema(t), [t])
    const typeOptions = useMemo(
        () =>
            agencyExpenseTypeOptions.map((option) => ({
                ...option,
                label: t(`agencyExpenses.type.${option.value}`, option.label),
            })),
        [t],
    )
    const recurrenceOptions = useMemo(
        () =>
            agencyExpenseRecurrenceOptions.map((option) => ({
                ...option,
                label: t(
                    `agencyExpenses.recurrence.${option.value}`,
                    option.label,
                ),
            })),
        [t],
    )
    const statusOptions = useMemo(
        () =>
            expenseStatusOptions.map((option) => ({
                ...option,
                label: t(`expenses.status.${option.value}`, option.label),
            })),
        [t],
    )

    const {
        handleSubmit,
        control,
        reset,
        watch,
        formState: { errors },
    } = useForm<AgencyExpenseFormValues>({
        resolver: zodResolver(schema) as unknown as Resolver<AgencyExpenseFormValues>,
        defaultValues: defaultFormValues(expense),
    })

    const selectedRecurrence = watch('recurrence')

    useEffect(() => {
        reset(defaultFormValues(expense))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expense, open, reset])

    const onSubmit = handleSubmit(async (values) => {
        setSubmitting(true)
        const payload = buildPayload(values)
        try {
            if (expense) {
                await apiUpdateAgencyExpense(expense.id, payload)
                toast.push(
                    <Notification
                        type="success"
                        title={t(
                            'agencyExpenses.toast.updated',
                            'Agency expense updated successfully!',
                        )}
                    />,
                )
            } else {
                await apiCreateAgencyExpense(payload)
                toast.push(
                    <Notification
                        type="success"
                        title={t(
                            'agencyExpenses.toast.created',
                            'Agency expense added successfully!',
                        )}
                    />,
                )
            }
            onSaved()
            onClose()
        } catch {
            toast.push(
                <Notification
                    type="danger"
                    title={t('agencyExpenses.toast.error', 'Something went wrong')}
                />,
            )
        } finally {
            setSubmitting(false)
        }
    })

    return (
        <Dialog
            isOpen={open}
            onClose={onClose}
            width={680}
            className="max-h-[90vh] overflow-y-auto"
        >
            <h5 className="mb-6 text-base font-bold dark:text-gray-100">
                {expense
                    ? t('agencyExpenses.form.editTitle', 'Edit agency expense')
                    : t('agencyExpenses.form.addTitle', 'Add agency expense')}
            </h5>
            <Form onSubmit={onSubmit}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <FormItem
                        label={t('agencyExpenses.form.type', 'Type')}
                        invalid={Boolean(errors.type)}
                        errorMessage={errors.type?.message}
                    >
                        <Controller
                            name="type"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    placeholder={t(
                                        'agencyExpenses.form.placeholderType',
                                        'Select type',
                                    )}
                                    options={typeOptions}
                                    value={typeOptions.find(
                                        (option) => option.value === field.value,
                                    )}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem
                        label={t('agencyExpenses.form.recurrence', 'Recurrence')}
                    >
                        <Controller
                            name="recurrence"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    options={recurrenceOptions}
                                    value={recurrenceOptions.find(
                                        (option) => option.value === field.value,
                                    )}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem
                        label={t('agencyExpenses.form.title', 'Title')}
                        invalid={Boolean(errors.title)}
                        errorMessage={errors.title?.message}
                    >
                        <Controller
                            name="title"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    placeholder={t(
                                        'agencyExpenses.form.placeholderTitle',
                                        'e.g. Office rent',
                                    )}
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem
                        label={`${t('agencyExpenses.form.amount', 'Amount')} (${currencyCode()})`}
                        invalid={Boolean(errors.amount)}
                        errorMessage={errors.amount?.message}
                    >
                        <Controller
                            name="amount"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    type="number"
                                    step="0.01"
                                    placeholder="500"
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem label={t('agencyExpenses.form.vendor', 'Vendor')}>
                        <Controller
                            name="vendor"
                            control={control}
                            render={({ field }) => (
                                <Input
                                    placeholder={t(
                                        'agencyExpenses.form.placeholderVendor',
                                        'Provider name',
                                    )}
                                    {...field}
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem label={t('agencyExpenses.form.status', 'Status')}>
                        <Controller
                            name="status"
                            control={control}
                            render={({ field }) => (
                                <Select
                                    options={statusOptions}
                                    value={statusOptions.find(
                                        (option) => option.value === field.value,
                                    )}
                                    onChange={(option) =>
                                        field.onChange(option?.value)
                                    }
                                />
                            )}
                        />
                    </FormItem>
                    <FormItem label={t('agencyExpenses.form.startDate', 'Start date')}>
                        <Controller
                            name="start_date"
                            control={control}
                            render={({ field }) => (
                                <Input type="date" {...field} />
                            )}
                        />
                    </FormItem>
                    <FormItem label={t('agencyExpenses.form.dueDate', 'Due date')}>
                        <Controller
                            name="due_date"
                            control={control}
                            render={({ field }) => (
                                <Input type="date" {...field} />
                            )}
                        />
                    </FormItem>
                    {selectedRecurrence && selectedRecurrence !== 'none' ? (
                        <FormItem
                            label={t(
                                'agencyExpenses.form.nextDueDate',
                                'Next due date',
                            )}
                            invalid={Boolean(errors.next_due_date)}
                            errorMessage={errors.next_due_date?.message}
                        >
                            <Controller
                                name="next_due_date"
                                control={control}
                                render={({ field }) => (
                                    <Input type="date" {...field} />
                                )}
                            />
                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                {t(
                                    'agencyExpenses.form.recurrenceHint',
                                    'Reminder only — record each payment as a separate expense.',
                                )}
                            </p>
                        </FormItem>
                    ) : null}
                    <FormItem label={t('agencyExpenses.form.paidDate', 'Paid date')}>
                        <Controller
                            name="paid_date"
                            control={control}
                            render={({ field }) => (
                                <Input type="date" {...field} />
                            )}
                        />
                    </FormItem>
                </div>
                <FormItem
                    label={t('agencyExpenses.form.description', 'Description')}
                    className="mt-4"
                >
                    <Controller
                        name="description"
                        control={control}
                        render={({ field }) => (
                            <Input
                                textArea
                                placeholder={t(
                                    'agencyExpenses.form.placeholderDescription',
                                    'Description',
                                )}
                                {...field}
                            />
                        )}
                    />
                </FormItem>
                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>
                        {t('common.cancel', 'Cancel')}
                    </Button>
                    <Button type="submit" variant="solid" loading={submitting}>
                        {expense
                            ? t('agencyExpenses.form.saveChanges', 'Save changes')
                            : t('agencyExpenses.form.addExpense', 'Add expense')}
                    </Button>
                </div>
            </Form>
        </Dialog>
    )
}

export default AgencyExpenseFormDialog
