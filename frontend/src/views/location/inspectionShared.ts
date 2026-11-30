import type {
    InspectionArea,
    InspectionCondition,
} from '@/@types/location'

/** Labels and tones shared by the inspection capture form and the read-only sheet. */
export const inspectionAreaLabels: Record<InspectionArea, string> = {
    front: 'Front',
    rear: 'Rear',
    left: 'Left side',
    right: 'Right side',
    interior: 'Interior',
    dashboard: 'Dashboard',
}

export const inspectionConditionLabels: Record<InspectionCondition, string> = {
    ok: 'OK',
    minor: 'Minor wear',
    damage: 'Damage',
}

export const inspectionConditionOptions: {
    value: InspectionCondition
    label: string
}[] = [
    { value: 'ok', label: inspectionConditionLabels.ok },
    { value: 'minor', label: inspectionConditionLabels.minor },
    { value: 'damage', label: inspectionConditionLabels.damage },
]

/** Layout mirrors the car seen from above: sides flank the interior. */
export const inspectionAreaLayout: {
    area: InspectionArea
    className: string
}[] = [
    { area: 'front', className: 'col-span-2 sm:col-span-3' },
    { area: 'left', className: '' },
    { area: 'interior', className: '' },
    { area: 'right', className: '' },
    { area: 'rear', className: 'col-span-2 sm:col-span-3' },
    { area: 'dashboard', className: 'col-span-2 sm:col-span-3' },
]

export const inspectionConditionTone: Record<InspectionCondition, string> = {
    ok: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    minor: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    damage: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
}

export const inspectionConditionBorderTone: Record<
    InspectionCondition,
    string
> = {
    ok: 'border-emerald-300 dark:border-emerald-700',
    minor: 'border-amber-300 dark:border-amber-700',
    damage: 'border-rose-300 dark:border-rose-700',
}
