import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import dayjs from 'dayjs'
import Button from '@/components/ui/Button'
import Checkbox from '@/components/ui/Checkbox'
import Input from '@/components/ui/Input'
import Spinner from '@/components/ui/Spinner'
import {
    apiGetPublicSignature,
    apiSubmitPublicSignature,
} from '@/services/LocationService'
import { formatDate, formatDateTime } from '@/views/location/shared'
import { CONDITIONS } from '@/views/location/contractConditions'
import SignaturePad from '@/components/shared/SignaturePad'
import type { SignaturePadHandle } from '@/components/shared/SignaturePad'
import type { PublicSignatureDocument } from '@/@types/location'
import './ContractSignature.css'

/**
 * Public signing page opened from the one-time link the agency sends. The
 * token in the URL is the credential: it shows the reservation summary and
 * general conditions, captures the client's signature, and posts it back to
 * be printed on the invoice.
 */

const money = (value: number | null | undefined, currency: string): string =>
    value === null || value === undefined
        ? '—'
        : `${Number(value).toLocaleString('fr-FR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
          })} ${currency}`

const apiError = (
    error: unknown,
): { status?: number; message?: string } => {
    const response = (
        error as {
            response?: { status?: number; data?: { message?: string } }
        }
    )?.response

    return {
        status: response?.status,
        message: response?.data?.message,
    }
}

const SummaryRow = ({
    label,
    value,
}: {
    label: string
    value: string
}) => (
    <div className="flex items-start justify-between gap-4 border-b border-dashed border-gray-200 py-2 last:border-b-0 dark:border-gray-700">
        <span className="text-sm text-gray-500 dark:text-gray-400">
            {label}
        </span>
        <span className="text-right text-sm font-medium text-gray-900 dark:text-gray-100">
            {value}
        </span>
    </div>
)

const ContractSignature = () => {
    const { token } = useParams<{ token: string }>()

    const padRef = useRef<SignaturePadHandle>(null)

    const [document, setDocument] = useState<PublicSignatureDocument | null>(
        null,
    )
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [signerName, setSignerName] = useState('')
    const [consent, setConsent] = useState(false)
    const [padEmpty, setPadEmpty] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState('')

    useEffect(() => {
        if (!token) {
            setLoadError('Lien de signature invalide.')
            setLoading(false)
            return
        }

        let active = true
        setLoading(true)
        setLoadError('')

        apiGetPublicSignature(token)
            .then((response) => {
                if (active) {
                    setDocument(response)
                    setSignerName(response.signature.signer_name ?? '')
                }
            })
            .catch((error: unknown) => {
                if (!active) {
                    return
                }

                const { status } = apiError(error)
                setLoadError(
                    status === 410
                        ? 'Ce lien a expiré. Demandez un nouveau lien à l’agence.'
                        : status === 404
                          ? 'Ce lien de signature n’est pas valide.'
                          : 'Impossible de charger le contrat. Réessayez plus tard.',
                )
            })
            .finally(() => {
                if (active) {
                    setLoading(false)
                }
            })

        return () => {
            active = false
        }
    }, [token])

    const handleSubmit = async () => {
        if (!token || !document || document.signature.signed) {
            return
        }

        setSubmitError('')

        if (!signerName.trim()) {
            setSubmitError('Indiquez votre nom complet avant de signer.')
            return
        }

        if (padEmpty) {
            setSubmitError('Tracez votre signature dans le cadre prévu.')
            return
        }

        if (!consent) {
            setSubmitError(
                'Vous devez accepter les conditions générales de location.',
            )
            return
        }

        const signature = padRef.current?.toDataURL()

        if (!signature) {
            setSubmitError('Tracez votre signature dans le cadre prévu.')
            return
        }

        setSubmitting(true)

        try {
            const response = await apiSubmitPublicSignature(token, {
                signer_name: signerName.trim(),
                signature,
                consent,
            })

            setDocument(response)
        } catch (error: unknown) {
            const { status } = apiError(error)
            setSubmitError(
                status === 409
                    ? 'Ce contrat a déjà été signé.'
                    : status === 410 || status === 404
                      ? 'Ce lien a expiré. Demandez un nouveau lien à l’agence.'
                      : 'La signature n’a pas pu être enregistrée. Réessayez.',
            )
        } finally {
            setSubmitting(false)
        }
    }

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-100 dark:bg-gray-900">
                <Spinner />
            </div>
        )
    }

    if (loadError || !document) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4 dark:bg-gray-900">
                <div className="max-w-md rounded-xl bg-white p-8 text-center shadow dark:bg-gray-800">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                        Lien indisponible
                    </h2>
                    <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                        {loadError || 'Ce lien de signature n’est pas valide.'}
                    </p>
                </div>
            </div>
        )
    }

    const { reservation, agency, car, signature } = document
    const currency = agency?.currency?.symbol || 'DH'
    const clientName =
        reservation.primary_client?.full_name ||
        reservation.primary_driver.name ||
        '—'
    const vehicle = [car?.brand, car?.model]
        .filter(Boolean)
        .join(' ')
        .trim()
    const registration = car?.registration_number || '—'
    const signed = signature.signed

    return (
        <div className="contract-signature-page min-h-screen bg-gray-100 px-4 py-8 dark:bg-gray-900">
            <div className="mx-auto max-w-3xl space-y-4">
                {/* Letterhead */}
                <header className="contract-signature-card rounded-xl bg-white p-6 shadow-sm dark:bg-gray-800">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                                {agency?.name ?? 'Contrat de location'}
                            </h1>
                            {agency?.address ? (
                                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                    {agency.address}
                                </p>
                            ) : null}
                            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                                {[agency?.phone, agency?.email]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </p>
                        </div>
                        <div className="rounded-lg bg-gray-900 px-3 py-2 text-right text-xs font-semibold uppercase tracking-widest text-white">
                            Contrat de location
                            <span className="mt-0.5 block text-[10px] font-normal normal-case tracking-normal text-gray-300">
                                Signature en ligne
                            </span>
                        </div>
                    </div>
                </header>

                {/* Reservation summary */}
                <section className="contract-signature-card rounded-xl bg-white p-6 shadow-sm dark:bg-gray-800">
                    <div className="mb-3 flex items-center justify-between gap-3">
                        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                            Réservation {reservation.reservation_number}
                        </h2>
                        {signed ? (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                Signé
                            </span>
                        ) : null}
                    </div>

                    <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
                        <SummaryRow label="Client" value={clientName} />
                        <SummaryRow
                            label="Véhicule"
                            value={`${vehicle || '—'} · ${registration}`}
                        />
                        <SummaryRow
                            label="Départ"
                            value={formatDateTime(reservation.pickup_datetime)}
                        />
                        <SummaryRow
                            label="Retour prévu"
                            value={formatDateTime(
                                reservation.expected_return_datetime,
                            )}
                        />
                        <SummaryRow
                            label="Durée"
                            value={`${reservation.rental_days} jour(s)`}
                        />
                        <SummaryRow
                            label="Montant total"
                            value={money(reservation.total_amount, currency)}
                        />
                    </div>
                </section>

                {signed ? (
                    <section className="contract-signature-card rounded-xl bg-white p-6 shadow-sm dark:bg-gray-800">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                            Ce contrat a bien été signé en ligne. Merci.
                        </div>

                        <div className="mt-5 rounded-lg border border-gray-200 bg-white p-3">
                            {signature.image ? (
                                <img
                                    src={signature.image}
                                    alt="Signature du locataire"
                                    className="mx-auto max-h-40 object-contain"
                                />
                            ) : null}
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                            <div>
                                <span className="text-gray-500 dark:text-gray-400">
                                    Signé par
                                </span>
                                <p className="font-medium text-gray-900 dark:text-gray-100">
                                    {signature.signer_name || clientName}
                                </p>
                            </div>
                            <div>
                                <span className="text-gray-500 dark:text-gray-400">
                                    Date de signature
                                </span>
                                <p className="font-medium text-gray-900 dark:text-gray-100">
                                    {signature.signed_at
                                        ? formatDateTime(signature.signed_at)
                                        : formatDate(
                                              dayjs().toISOString(),
                                          )}
                                </p>
                            </div>
                        </div>
                    </section>
                ) : (
                    <section className="contract-signature-card rounded-xl bg-white p-6 shadow-sm dark:bg-gray-800">
                        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                            Signature du locataire
                        </h2>
                        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            Lisez les conditions générales ci-dessous, puis
                            signez dans le cadre. Votre signature sera ajoutée
                            au contrat.
                        </p>

                        <details className="mt-4 rounded-lg border border-gray-200 p-4 dark:border-gray-700">
                            <summary className="cursor-pointer text-sm font-medium text-gray-900 dark:text-gray-100">
                                Conditions générales de location
                            </summary>
                            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-2">
                                {CONDITIONS.map((condition) => (
                                    <p
                                        key={condition.num}
                                        className="text-xs leading-relaxed text-gray-600 dark:text-gray-400"
                                    >
                                        <span className="font-semibold text-gray-800 dark:text-gray-200">
                                            {condition.num}
                                        </span>{' '}
                                        {condition.body}
                                    </p>
                                ))}
                            </div>
                        </details>

                        <div className="mt-5">
                            <label
                                htmlFor="signer-name"
                                className="mb-1 block text-sm font-medium text-gray-900 dark:text-gray-100"
                            >
                                Nom complet du signataire
                            </label>
                            <Input
                                id="signer-name"
                                value={signerName}
                                placeholder="Prénom et nom"
                                onChange={(event) =>
                                    setSignerName(event.target.value)
                                }
                            />
                        </div>

                        <div className="mt-5">
                            <div className="mb-1 flex items-center justify-between">
                                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                                    Signature
                                </span>
                                <button
                                    type="button"
                                    className="text-xs font-medium text-primary hover:underline"
                                    onClick={() => padRef.current?.clear()}
                                >
                                    Effacer
                                </button>
                            </div>
                            <SignaturePad
                                ref={padRef}
                                onChange={(isEmpty) => setPadEmpty(isEmpty)}
                            />
                        </div>

                        <div className="mt-4 flex items-start gap-3">
                            <Checkbox
                                checked={consent}
                                onChange={(checked) => setConsent(checked)}
                            />
                            <span className="text-sm text-gray-600 dark:text-gray-400">
                                J’ai lu, compris et j’accepte les conditions
                                générales de location.
                            </span>
                        </div>

                        {submitError ? (
                            <p className="mt-3 text-sm text-red-600">
                                {submitError}
                            </p>
                        ) : null}

                        <div className="mt-5 flex justify-end">
                            <Button
                                variant="solid"
                                loading={submitting}
                                disabled={submitting}
                                onClick={handleSubmit}
                            >
                                Signer le contrat
                            </Button>
                        </div>
                    </section>
                )}

                <p className="text-center text-xs text-gray-400 print:hidden">
                    Lien valable jusqu’au{' '}
                    {document.expires_at
                        ? formatDateTime(document.expires_at)
                        : '—'}
                    .
                </p>
            </div>
        </div>
    )
}

export default ContractSignature
