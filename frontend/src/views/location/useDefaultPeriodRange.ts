import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import { apiGetAgency } from '@/services/LocationService'
import { presetRange } from '@/components/shared/PeriodPicker'
import { activePreset } from '@/components/shared/PeriodPicker'
import type { DateRange } from '@/components/shared/PeriodPicker'
import type { PeriodPreset } from '@/@types/location'

/**
 * Reads the agency's default period from the payload CurrencyHydrator already
 * fetched, so this never issues an extra request.
 */
const useAgencyDefaultPeriod = (): PeriodPreset | undefined => {
    const { data } = useSWR(AGENCY_SWR_KEY, apiGetAgency, {
        revalidateOnFocus: false,
        shouldRetryOnError: false,
    })

    return data?.default_period
}

/**
 * Date-range state that starts on the agency's configured default period
 * (Settings → Rental settings) instead of always on the current month. The
 * picker stays editable: once the user chooses a range, the default never
 * overrides that choice for this mount.
 */
export const useDefaultPeriodRange = (): [
    DateRange,
    (range: DateRange) => void,
] => {
    const defaultPeriod = useAgencyDefaultPeriod()

    const [range, setRange] = useState<DateRange>(() =>
        presetRange(defaultPeriod ?? 'month'),
    )
    const touched = useRef(false)
    const applied = useRef(false)

    useEffect(() => {
        if (applied.current || touched.current || !defaultPeriod) {
            return
        }

        applied.current = true

        if (activePreset(range) !== defaultPeriod) {
            setRange(presetRange(defaultPeriod))
        }
    }, [defaultPeriod, range])

    const update = (next: DateRange) => {
        touched.current = true
        setRange(next)
    }

    return [range, update]
}

/**
 * Applies the agency default to an external state container (for example a
 * zustand store). The caller passes its own `touched` flag so the default is
 * applied exactly once and never overwrites a range the user picked, even if
 * the header remounts later.
 */
export const useApplyDefaultPeriod = (
    current: DateRange,
    touched: boolean,
    apply: (range: DateRange) => void,
): void => {
    const defaultPeriod = useAgencyDefaultPeriod()

    useEffect(() => {
        if (touched || !defaultPeriod || activePreset(current) === defaultPeriod) {
            return
        }

        apply(presetRange(defaultPeriod))
    }, [apply, current, defaultPeriod, touched])
}
