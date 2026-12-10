import ApiService from './ApiService'
import { SUBSCRIPTION_SWR_KEY } from '@/constants/billing.constant'
import type {
    ActivityLog,
    Agency,
    AgencyExpense,
    AgencyExpensePayload,
    AppNotification,
    AppNotificationPayload,
    Brand,
    Car,
    CarAvailability,
    CarCategory,
    CarFinancing,
    CarFinancingPayload,
    CarHistoryEntry,
    CarInstallment,
    CarModel,
    CarOverview,
    CarPayload,
    CarReport,
    CarStatistics,
    Client,
    ClientAvailability,
    ClientPayload,
    ClientReport,
    Currency,
    DashboardSummary,
    DashboardTimeline,
    KpiDetail,
    KpiMetricKey,
    Expense,
    ExpensePayload,
    Extra,
    InvoiceTemplate,
    LandingReservation,
    LandingReservationStatus,
    MarkInstallmentPaidPayload,
    Paginated,
    Payment,
    PaymentOverview,
    PaymentRecordPayload,
    PermissionModule,
    PeriodPreset,
    PricingQuote,
    QrCode,
    QrCodePayload,
    Reservation,
    ReservationCalendarItem,
    ReservationChange,
    ReservationContract,
    PublicSignatureDocument,
    SignatureLink,
    SignatureSubmission,
    ReservationPayload,
    Role,
    RolePayload,
    StaffUser,
    StaffUserPayload,
    Subscription,
} from '@/@types/location'

/**
 * Car-rental module API bindings. Every call maps 1:1 to a Laravel
 * api/v1 route; responses are unwrapped by ApiService (response.data),
 * so a list endpoint resolves to { data: [], meta: {...} }.
 */

// ---- Dashboard -----------------------------------------------------------

export const apiGetDashboardSummary = (params?: {
    from?: string
    to?: string
}) =>
    ApiService.fetchDataWithAxios<DashboardSummary>({
        url: '/v1/dashboard/summary',
        method: 'get',
        params,
    })

export const apiGetDashboardTimeline = (params?: { months?: number }) =>
    ApiService.fetchDataWithAxios<DashboardTimeline>({
        url: '/v1/reports/timeline',
        method: 'get',
        params,
    })

/** Drill-down behind one dashboard card: headline, segments, series, records. */
export const apiGetKpiDetail = (
    metric: KpiMetricKey,
    params?: { from?: string; to?: string },
) =>
    ApiService.fetchDataWithAxios<KpiDetail>({
        url: `/v1/dashboard/kpi/${metric}`,
        method: 'get',
        params,
    })

export const apiGetCarReports = (params?: { from?: string; to?: string }) =>
    ApiService.fetchDataWithAxios<CarReport[]>({
        url: '/v1/reports/cars',
        method: 'get',
        params,
    })

export const apiGetClientReports = (params?: { from?: string; to?: string }) =>
    ApiService.fetchDataWithAxios<ClientReport[]>({
        url: '/v1/reports/clients',
        method: 'get',
        params,
    })

// ---- Cars ----------------------------------------------------------------

export const apiGetCars = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Car>>({
        url: '/v1/cars',
        method: 'get',
        params,
    })

export const apiGetCar = (id: number) =>
    ApiService.fetchDataWithAxios<Car>({
        url: `/v1/cars/${id}`,
        method: 'get',
    })

export const apiGetCarOverview = (id: number, params?: { from: string; to: string }) =>
    ApiService.fetchDataWithAxios<CarOverview>({
        url: `/v1/cars/${id}/overview`,
        method: 'get',
        params,
    })

export const apiGetCarHistory = (
    id: number,
    params?: { from: string; to: string },
) =>
    ApiService.fetchDataWithAxios<CarHistoryEntry[]>({
        url: `/v1/cars/${id}/history`,
        method: 'get',
        params,
    })

export const apiCreateCar = (data: CarPayload) =>
    ApiService.fetchDataWithAxios<Car>({
        url: '/v1/cars',
        method: 'post',
        data,
    })

export const apiUpdateCar = (id: number, data: Partial<CarPayload>) =>
    ApiService.fetchDataWithAxios<Car>({
        url: `/v1/cars/${id}`,
        method: 'patch',
        data,
    })

export const apiDeleteCar = (id: number) =>
    ApiService.fetchDataWithAxios<{ message: string }>({
        url: `/v1/cars/${id}`,
        method: 'delete',
    })

/** Upload a gallery photo; the API returns the public URL to persist. */
export const apiUploadCarImage = (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return ApiService.fetchDataWithAxios<{ url: string }, FormData>({
        url: '/v1/uploads',
        method: 'post',
        data: formData,
    })
}

// ---- QR codes (printed posters for the public landing) --------------------

export const apiGetQrCodes = () =>
    ApiService.fetchDataWithAxios<QrCode[]>({
        url: '/v1/qr-codes',
        method: 'get',
    })

export const apiGetQrCode = (id: number) =>
    ApiService.fetchDataWithAxios<QrCode>({
        url: `/v1/qr-codes/${id}`,
        method: 'get',
    })

export const apiCreateQrCode = (data: QrCodePayload) =>
    ApiService.fetchDataWithAxios<QrCode>({
        url: '/v1/qr-codes',
        method: 'post',
        data,
    })

export const apiUpdateQrCode = (id: number, data: Partial<QrCodePayload>) =>
    ApiService.fetchDataWithAxios<QrCode>({
        url: `/v1/qr-codes/${id}`,
        method: 'patch',
        data,
    })

export const apiDeleteQrCode = (id: number) =>
    ApiService.fetchDataWithAxios<{ message: string }>({
        url: `/v1/qr-codes/${id}`,
        method: 'delete',
    })

// ---- Car financing & profitability ---------------------------------------

export const apiGetCarStatistics = (
    id: number,
    params?: { from: string; to: string },
) =>
    ApiService.fetchDataWithAxios<CarStatistics>({
        url: `/v1/cars/${id}/statistics`,
        method: 'get',
        params,
    })

export const apiCreateCarFinancing = (id: number, data: CarFinancingPayload) =>
    ApiService.fetchDataWithAxios<CarFinancing>({
        url: `/v1/cars/${id}/financing`,
        method: 'post',
        data,
    })

export const apiUpdateCarFinancing = (
    id: number,
    data: Partial<CarFinancingPayload>,
) =>
    ApiService.fetchDataWithAxios<CarFinancing>({
        url: `/v1/cars/${id}/financing`,
        method: 'patch',
        data,
    })

export const apiDeleteCarFinancing = (id: number) =>
    ApiService.fetchDataWithAxios<{ message: string }>({
        url: `/v1/cars/${id}/financing`,
        method: 'delete',
    })

export const apiPayCarInstallment = (
    carId: number,
    installmentId: number,
    data: MarkInstallmentPaidPayload,
) =>
    ApiService.fetchDataWithAxios<CarInstallment>({
        url: `/v1/cars/${carId}/installments/${installmentId}/pay`,
        method: 'post',
        data,
    })

// ---- Clients -------------------------------------------------------------

export const apiGetClients = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Client>>({
        url: '/v1/clients',
        method: 'get',
        params,
    })

export const apiGetClient = (id: number) =>
    ApiService.fetchDataWithAxios<Client>({
        url: `/v1/clients/${id}`,
        method: 'get',
    })

export const apiCreateClient = (data: ClientPayload) =>
    ApiService.fetchDataWithAxios<Client>({
        url: '/v1/clients',
        method: 'post',
        data,
    })

export const apiUpdateClient = (id: number, data: Partial<ClientPayload>) =>
    ApiService.fetchDataWithAxios<Client>({
        url: `/v1/clients/${id}`,
        method: 'patch',
        data,
    })

export const apiDeleteClient = (id: number) =>
    ApiService.fetchDataWithAxios<{ message: string }>({
        url: `/v1/clients/${id}`,
        method: 'delete',
    })

// ---- Reservations --------------------------------------------------------

export const apiGetReservations = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Reservation>>({
        url: '/v1/reservations',
        method: 'get',
        params,
    })

/** Reservation requests captured on the public QR landing (staff pipeline). */
export const apiGetLandingReservations = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<LandingReservation>>({
        url: '/v1/landing-reservations',
        method: 'get',
        params,
    })

/** Move a landing lead one step along its pipeline (new → contacted → …). */
export const apiUpdateLandingReservationStatus = (
    id: number,
    status: LandingReservationStatus,
) =>
    ApiService.fetchDataWithAxios<LandingReservation>({
        url: `/v1/landing-reservations/${id}/status`,
        method: 'put',
        data: { status },
    })

export const apiGetReservation = (id: number) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: `/v1/reservations/${id}`,
        method: 'get',
    })

export const apiGetReservationCalendar = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<ReservationCalendarItem[]>({
        url: '/v1/reservations/calendar',
        method: 'get',
        params,
    })

/**
 * Which cars the agency is already holding for a window. One call for the
 * whole fleet, so the booking form never probes car-by-car.
 */
export const apiGetCarAvailability = (params: {
    pickup_datetime: string
    expected_return_datetime: string
    except_reservation_id?: number
}) =>
    ApiService.fetchDataWithAxios<CarAvailability>({
        url: '/v1/reservations/car-availability',
        method: 'get',
        params,
    })

export const apiGetClientAvailability = (params: {
    client_id: number
    secondary_client_id?: number
    pickup_datetime: string
    expected_return_datetime: string
    except_reservation_id?: number
}) =>
    ApiService.fetchDataWithAxios<ClientAvailability>({
        url: '/v1/reservations/client-availability',
        method: 'get',
        params,
    })

export const apiGetReservationChanges = (id: number) =>
    ApiService.fetchDataWithAxios<ReservationChange[]>({
        url: `/v1/reservations/${id}/changes`,
        method: 'get',
    })

export const apiGetReservationContract = (id: number) =>
    ApiService.fetchDataWithAxios<ReservationContract>({
        url: `/v1/reservations/${id}/contract`,
        method: 'get',
    })

/**
 * Issue (or rotate) the one-time link the client uses to sign the contract
 * online. Only available when the agency enabled digital signatures.
 */
export const apiCreateSignatureLink = (id: number, expiresInDays = 7) =>
    ApiService.fetchDataWithAxios<SignatureLink>({
        url: `/v1/reservations/${id}/signature-link`,
        method: 'post',
        data: { expires_in_days: expiresInDays },
    })

export const apiRevokeSignatureLink = (id: number) =>
    ApiService.fetchDataWithAxios<void>({
        url: `/v1/reservations/${id}/signature-link`,
        method: 'delete',
    })

// ---- Public online signing ----------------------------------------------

export const apiGetPublicSignature = (token: string) =>
    ApiService.fetchDataWithAxios<PublicSignatureDocument>({
        url: `/v1/signature/${token}`,
        method: 'get',
    })

export const apiSubmitPublicSignature = (
    token: string,
    payload: SignatureSubmission,
) =>
    ApiService.fetchDataWithAxios<PublicSignatureDocument>({
        url: `/v1/signature/${token}`,
        method: 'post',
        data: payload,
    })

// ---- Agency --------------------------------------------------------------

export const apiGetAgency = () =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/agency',
        method: 'get',
    })

/**
 * The agency signature is uploaded on its own (multipart) rather than with the
 * rental defaults form so it saves immediately, like the profile photo.
 */
export const apiUploadAgencySignature = (file: File) => {
    const formData = new FormData()
    formData.append('file', file)

    return ApiService.fetchDataWithAxios<Agency, FormData>({
        url: '/v1/settings/signature',
        method: 'post',
        data: formData,
    })
}

export const apiDeleteAgencySignature = () =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/signature',
        method: 'delete',
    })

/**
 * The agency stamp is separate from the signature and saved immediately, so
 * the printed document always reflects the artwork the administrator just set.
 */
export const apiUploadAgencyStamp = (file: File) => {
    const formData = new FormData()
    formData.append('file', file)

    return ApiService.fetchDataWithAxios<Agency, FormData>({
        url: '/v1/settings/stamp',
        method: 'post',
        data: formData,
    })
}

export const apiDeleteAgencyStamp = () =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/stamp',
        method: 'delete',
    })

/**
 * Switches that decide whether the uploaded signature/stamp is applied to
 * reservations. Already-issued contracts keep their frozen artwork.
 */
export const apiUpdateAgencyArtworkSettings = (settings: {
    apply_signature?: boolean
    apply_stamp?: boolean
}) =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/artwork',
        method: 'patch',
        data: settings,
    })

// ---- Subscription --------------------------------------------------------

/**
 * The agency's platform billing standing (what it owes the platform and its
 * recent invoices). Read-only; backs the workspace "please pay" banner.
 */
export const apiGetSubscription = () =>
    ApiService.fetchDataWithAxios<Subscription>({
        url: SUBSCRIPTION_SWR_KEY,
        method: 'get',
    })

// ---- Settings: invoice templates (admin only) ----------------------------

export const apiGetInvoiceTemplates = () =>
    ApiService.fetchDataWithAxios<InvoiceTemplate[]>({
        url: '/v1/invoice-templates',
        method: 'get',
    })

export const apiGetAgencies = () =>
    ApiService.fetchDataWithAxios<Agency[]>({
        url: '/v1/agencies',
        method: 'get',
    })

export const apiUpdateAgencyTemplate = (
    agencyId: number,
    invoiceTemplateId: number,
) =>
    ApiService.fetchDataWithAxios<Agency>({
        url: `/v1/agencies/${agencyId}`,
        method: 'patch',
        data: { invoice_template_id: invoiceTemplateId },
    })

// ---- Settings: agency currency (admin only) ------------------------------

export const apiGetCurrencies = () =>
    ApiService.fetchDataWithAxios<Currency[]>({
        url: '/v1/currencies',
        method: 'get',
    })

export const apiUpdateAgencyCurrency = (currencyId: number) =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/currency',
        method: 'patch',
        data: { currency_id: currencyId },
    })

// ---- Settings: rental defaults (admin only) ------------------------------

export const apiUpdateAgencyRentalSettings = (
    settings: Pick<
        Agency,
        | 'default_tax_rate'
        | 'default_deposit_amount'
        | 'default_franchise_amount'
        | 'default_max_mileage'
        | 'default_price_per_additional_km'
        | 'show_tax_rate'
        | 'show_deposit_amount'
        | 'show_franchise_amount'
        | 'show_max_mileage'
        | 'show_price_per_additional_km'
        | 'color_reservation_rows'
        | 'digital_signature_enabled'
    >,
) =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/rental',
        method: 'patch',
        data: settings,
    })

// ---- Settings: workspace-wide preferences (admin only) -------------------

export const apiUpdateAgencyDefaultPeriod = (defaultPeriod: PeriodPreset) =>
    ApiService.fetchDataWithAxios<Agency>({
        url: '/v1/settings/system',
        method: 'patch',
        data: { default_period: defaultPeriod },
    })

export const apiCreateReservation = (data: ReservationPayload) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: '/v1/reservations',
        method: 'post',
        data,
    })

export const apiUpdateReservation = (
    id: number,
    data: Partial<ReservationPayload>,
) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: `/v1/reservations/${id}`,
        method: 'patch',
        data,
    })

export const apiConfirmReservation = (id: number) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: `/v1/reservations/${id}/confirm`,
        method: 'post',
    })

export const apiCancelReservation = (id: number, data?: { reason: string }) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: `/v1/reservations/${id}/cancel`,
        method: 'post',
        data,
    })

export const apiMarkReservationNoShow = (
    id: number,
    data: { reason: string },
) =>
    ApiService.fetchDataWithAxios<Reservation>({
        url: `/v1/reservations/${id}/no-show`,
        method: 'post',
        data,
    })

export const apiActivateReservation = (
    id: number,
    data: FormData | Record<string, unknown>,
) =>
    ApiService.fetchDataWithAxios<Reservation, FormData | Record<string, unknown>>({
        url: `/v1/reservations/${id}/activate`,
        method: 'post',
        data,
    })

export const apiCompleteReservation = (
    id: number,
    data: FormData | Record<string, unknown>,
) =>
    ApiService.fetchDataWithAxios<Reservation, FormData | Record<string, unknown>>({
        url: `/v1/reservations/${id}/complete`,
        method: 'post',
        data,
    })

// ---- Expenses ------------------------------------------------------------

export const apiGetExpenses = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Expense>>({
        url: '/v1/expenses',
        method: 'get',
        params,
    })

export const apiGetExpense = (id: number) =>
    ApiService.fetchDataWithAxios<Expense>({
        url: `/v1/expenses/${id}`,
        method: 'get',
    })

export const apiCreateExpense = (data: ExpensePayload) =>
    ApiService.fetchDataWithAxios<Expense>({
        url: '/v1/expenses',
        method: 'post',
        data,
    })

export const apiUpdateExpense = (id: number, data: Partial<ExpensePayload>) =>
    ApiService.fetchDataWithAxios<Expense>({
        url: `/v1/expenses/${id}`,
        method: 'patch',
        data,
    })

// ---- Agency expenses (overhead, no car attached) -------------------------

export const apiGetAgencyExpenses = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<AgencyExpense>>({
        url: '/v1/agency-expenses',
        method: 'get',
        params,
    })

export const apiGetAgencyExpense = (id: number) =>
    ApiService.fetchDataWithAxios<AgencyExpense>({
        url: `/v1/agency-expenses/${id}`,
        method: 'get',
    })

export const apiCreateAgencyExpense = (data: AgencyExpensePayload) =>
    ApiService.fetchDataWithAxios<AgencyExpense>({
        url: '/v1/agency-expenses',
        method: 'post',
        data,
    })

export const apiUpdateAgencyExpense = (
    id: number,
    data: Partial<AgencyExpensePayload>,
) =>
    ApiService.fetchDataWithAxios<AgencyExpense>({
        url: `/v1/agency-expenses/${id}`,
        method: 'patch',
        data,
    })

// ---- Fleet catalog (drives form selects) ---------------------------------

export const apiGetBrands = () =>
    ApiService.fetchDataWithAxios<Paginated<Brand>>({
        url: '/v1/fleet/brands',
        method: 'get',
    })

export const apiGetModels = (params?: { brand_id?: number }) =>
    ApiService.fetchDataWithAxios<Paginated<CarModel>>({
        url: '/v1/fleet/models',
        method: 'get',
        params,
    })

export const apiGetCategories = () =>
    ApiService.fetchDataWithAxios<Paginated<CarCategory>>({
        url: '/v1/fleet/categories',
        method: 'get',
    })

// ---- Extras catalog (drives reservation form extra pickers) --------------

export const apiGetExtras = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Extra>>({
        url: '/v1/extras',
        method: 'get',
        params,
    })

// ---- Payments ledger (per reservation) -------------------------------------

/** Payments index returns a bare array (no pagination wrapper). */
export const apiGetPayments = (reservationId: number) =>
    ApiService.fetchDataWithAxios<Payment[]>({
        url: `/v1/reservations/${reservationId}/payments`,
        method: 'get',
    })

export const apiCreatePayment = (
    reservationId: number,
    payload: PaymentRecordPayload,
) =>
    ApiService.fetchDataWithAxios<Payment>({
        url: `/v1/reservations/${reservationId}/payments`,
        method: 'post',
        data: payload,
    })

// ---- Payments ledger (agency-wide) -----------------------------------------

/** Every payment across reservations, paginated and filterable. */
export const apiGetPaymentsLedger = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Payment>>({
        url: '/v1/payments',
        method: 'get',
        params,
    })

/** Period totals, counts and daily trend for the payments page. */
export const apiGetPaymentsOverview = (params?: { from?: string; to?: string }) =>
    ApiService.fetchDataWithAxios<PaymentOverview>({
        url: '/v1/payments/overview',
        method: 'get',
        params,
    })

/** pending → paid: the transfer landed. */
export const apiConfirmPayment = (paymentId: number) =>
    ApiService.fetchDataWithAxios<Payment>({
        url: `/v1/payments/${paymentId}/confirm`,
        method: 'post',
    })

/** paid → refunded: money returned, reason mandatory (audit trail). */
export const apiRefundPayment = (paymentId: number, reason: string) =>
    ApiService.fetchDataWithAxios<Payment>({
        url: `/v1/payments/${paymentId}/refund`,
        method: 'post',
        data: { reason },
    })

/** Only pending rows are deletable — committed money is immutable. */
export const apiDeletePayment = (reservationId: number, paymentId: number) =>
    ApiService.fetchDataWithAxios<null>({
        url: `/v1/reservations/${reservationId}/payments/${paymentId}`,
        method: 'delete',
    })

// ---- Pricing quote (drives the live reservation total) ---------------------

export const apiQuoteReservation = (payload: {
    car_id: number
    pickup_datetime: string
    expected_return_datetime: string
    daily_rate?: number
    discount_amount?: number
    tax_rate?: number
}) =>
    ApiService.fetchDataWithAxios<PricingQuote>({
        url: '/v1/pricing/quote',
        method: 'post',
        data: payload,
    })

// ---- Users & Roles (team) -------------------------------------------------

export const apiGetUsers = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<StaffUser>>({
        url: '/v1/users',
        method: 'get',
        params,
    })

export const apiGetUser = (id: number) =>
    ApiService.fetchDataWithAxios<StaffUser>({
        url: `/v1/users/${id}`,
        method: 'get',
    })

export const apiCreateUser = (data: StaffUserPayload) =>
    ApiService.fetchDataWithAxios<StaffUser>({
        url: '/v1/users',
        method: 'post',
        data,
    })

export const apiUpdateUser = (id: number, data: Partial<StaffUserPayload>) =>
    ApiService.fetchDataWithAxios<StaffUser>({
        url: `/v1/users/${id}`,
        method: 'patch',
        data,
    })

export const apiGetRoles = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<Role>>({
        url: '/v1/roles',
        method: 'get',
        params,
    })

/** The config/permissions.php catalog: [{ module, actions }]. */
export const apiGetPermissionCatalog = () =>
    ApiService.fetchDataWithAxios<PermissionModule[]>({
        url: '/v1/roles/permissions',
        method: 'get',
    })

export const apiCreateRole = (data: RolePayload) =>
    ApiService.fetchDataWithAxios<Role>({
        url: '/v1/roles',
        method: 'post',
        data,
    })

export const apiUpdateRole = (id: number, data: Partial<RolePayload>) =>
    ApiService.fetchDataWithAxios<Role>({
        url: `/v1/roles/${id}`,
        method: 'patch',
        data,
    })

// ---- Activity log (audit trail) -------------------------------------------

/** The agency's append-only audit feed, newest first, with exact filters. */
export const apiGetActivityLogs = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<ActivityLog>>({
        url: '/v1/activity-logs',
        method: 'get',
        params,
    })

export const apiGetActivityLog = (id: number) =>
    ApiService.fetchDataWithAxios<ActivityLog>({
        url: `/v1/activity-logs/${id}`,
        method: 'get',
    })

// ---- In-app notifications (my inbox) --------------------------------------

/** The authenticated user's inbox, unread first, newest first. */
export const apiGetNotifications = (params?: Record<string, unknown>) =>
    ApiService.fetchDataWithAxios<Paginated<AppNotification>>({
        url: '/v1/notifications',
        method: 'get',
        params,
    })

export const apiGetNotificationUnreadCount = () =>
    ApiService.fetchDataWithAxios<{ unread_count: number }>({
        url: '/v1/notifications/unread-count',
        method: 'get',
    })

export const apiMarkNotificationRead = (id: string) =>
    ApiService.fetchDataWithAxios<AppNotification>({
        url: `/v1/notifications/read/${id}`,
        method: 'post',
    })

export const apiMarkAllNotificationsRead = () =>
    ApiService.fetchDataWithAxios<{
        marked_count: number
        unread_count: number
    }>({
        url: '/v1/notifications/read-all',
        method: 'post',
    })

/** Compose an announcement (permission notifications.send). */
export const apiSendNotification = (data: AppNotificationPayload) =>
    ApiService.fetchDataWithAxios<{ sent: number }>({
        url: '/v1/notifications',
        method: 'post',
        data,
    })
