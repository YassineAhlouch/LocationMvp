import useSWR from 'swr'
import { AGENCY_SWR_KEY } from '@/constants/agency.constant'
import { apiGetAgency } from '@/services/LocationService'
import {
    landingReservationRowClass,
    reservationRowClass,
} from './shared'
import type {
    LandingReservationStatus,
    ReservationStatus,
} from '@/@types/location'

/**
 * Agency-wide reservation row tinting. The agency payload is already cached by
 * CurrencyHydrator, so every reservation table can share the same preference
 * without issuing an extra request.
 */
export const useReservationRowColoring = () => {
    const { data: agency } = useSWR(AGENCY_SWR_KEY, apiGetAgency, {
        revalidateOnFocus: false,
        shouldRetryOnError: false,
    })

    const enabled = agency?.color_reservation_rows ?? false

    return {
        getReservationRowClassName: (
            status?: ReservationStatus | null,
        ) => (enabled && status ? reservationRowClass[status] : undefined),
        getLandingReservationRowClassName: (
            status?: LandingReservationStatus | null,
        ) =>
            enabled && status ? landingReservationRowClass[status] : undefined,
    }
}
